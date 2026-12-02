"""Exercise a durable approval pause on the exact serving Connected worker."""

import argparse
import hashlib
import json
import os
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Literal
from uuid import UUID

from aurora.connected.acceptance import RestartTarget

from connected.activation import APPLICATIONS, same_origin_json, verify_candidate
from connected.azure import require_workflow
from connected.bootstrap import GROUP, command
from connected.preserve_simulation import check_public
from connected.publish_release import load_candidate, run_evidence_job


@dataclass(frozen=True)
class WorkerProcess:
    replica: str
    process: str
    restarts: int


def ready_worker(replicas: list[dict]) -> WorkerProcess | None:
    if len(replicas) != 1 or replicas[0]["properties"]["runningState"] != "Running":
        return None
    replica = replicas[0]
    containers = replica["properties"]["containers"]
    if len(containers) != 1:
        raise RuntimeError("The isolated worker revision must have exactly one container.")
    worker = containers[0]
    if (
        worker["name"] != "worker"
        or worker["ready"] is not True
        or worker["runningState"] != "Running"
        or not worker["containerId"]
    ):
        return None
    process = hashlib.sha256(worker["containerId"].encode()).hexdigest()
    return WorkerProcess(replica["name"], process, worker["restartCount"])


def replaced(before: WorkerProcess, after: WorkerProcess) -> bool:
    return (
        before.replica != after.replica
        or before.process != after.process
        or before.restarts < after.restarts
    )


def exercise(
    run: str,
    kind: Literal["candidate", "rollback"],
    incident_id: UUID,
    approval_id: UUID,
    output: Path,
) -> None:
    source = require_workflow()
    check_public()
    output.mkdir(parents=True, exist_ok=True)
    candidate = load_candidate(run, output / "activation", kind)
    serving = verify_candidate(candidate)
    origin = serving["origin"]
    backend_image = serving["images"]["api"]
    worker_revision = serving["serving_revisions"]["worker"]
    target = RestartTarget(
        incident_id=incident_id, approval_id=approval_id, commit=serving["commit"]
    )
    operation = f"rs{os.environ['GITHUB_RUN_ID']}-{os.environ['GITHUB_RUN_ATTEMPT']}"
    if same_origin_json(origin, "/api/connected/admission") != {
        "schema_version": 1,
        "admission": "open",
    }:
        raise RuntimeError("Connected admission is not open; reconcile existing maintenance first.")
    args = [
        "--resource-group",
        GROUP,
        "--name",
        APPLICATIONS["worker"],
        "--revision",
        worker_revision,
        "--output",
        "json",
    ]
    before = ready_worker(command("az", "containerapp", "replica", "list", *args))
    if before is None:
        raise RuntimeError("The exact serving worker is not ready before the restart exercise.")

    pending = {
        "operation": operation,
        "commit": serving["commit"],
        "scheduled_worker_revision": worker_revision,
        "target": target.model_dump(mode="json"),
        "previous_process": asdict(before),
    }
    (output / "restart-request.json").write_text(json.dumps(pending, indent=2))
    print(f"Controlled release operation {operation}: {worker_revision}", flush=True)
    pause_job = run_evidence_job(
        backend_image,
        ["--pause-for-restart", operation, "--restart-target", target.model_dump_json()],
        output,
    )
    paused = same_origin_json(origin, "/api/connected/admission")
    if paused != {"schema_version": 1, "admission": "paused"}:
        raise RuntimeError("The live Connected API did not observe the paused write gate.")
    command("az", "containerapp", "revision", "restart", *args)
    deadline = time.monotonic() + 180
    after = None
    while time.monotonic() < deadline:
        observed = ready_worker(command("az", "containerapp", "replica", "list", *args))
        if observed is not None and replaced(before, observed):
            after = observed
            break
        time.sleep(8)
    if after is None:
        raise TimeoutError(
            f"No replacement was observed on {worker_revision}. Reconcile paused {operation}."
        )
    if verify_candidate(candidate) != serving:
        raise RuntimeError(f"The serving activation changed; leave {operation} paused for review.")
    reopen_job = run_evidence_job(
        backend_image,
        ["--reopen-after-restart", operation, "--restart-target", target.model_dump_json()],
        output,
    )
    if same_origin_json(origin, "/api/connected/admission") != {
        "schema_version": 1,
        "admission": "open",
    }:
        raise RuntimeError(f"Connected admission did not reopen after {operation}.")
    check_public()
    receipt = {
        **pending,
        "workflow_source": source,
        "activation_run": run,
        "replacement_process": asdict(after),
        "pause_job": pause_job,
        "checkpoint_revalidation_job": reopen_job,
        "observed": "new worker process and the same pending approval before/after restart",
        "purchase_or_receipt_proven": False,
    }
    (output / "restart-verified.json").write_text(json.dumps(receipt, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--current-run", required=True)
    parser.add_argument("--current-kind", choices=("candidate", "rollback"), default="candidate")
    parser.add_argument("--incident-id", required=True, type=UUID)
    parser.add_argument("--approval-id", required=True, type=UUID)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    exercise(
        args.current_run, args.current_kind, args.incident_id, args.approval_id, args.output_dir
    )


if __name__ == "__main__":
    main()

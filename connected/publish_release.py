"""Publish proven Connected activations through the isolated SQL release job."""

import argparse
import json
import re
import subprocess
import time
from pathlib import Path
from typing import Literal
from urllib.parse import urlencode
from uuid import UUID

from aurora.connected.releases import ReleaseActivation, ReleaseRecord

from connected.activation import same_origin_json, verify_candidate
from connected.azure import require_workflow
from connected.bootstrap import GROUP, REPO, SCOPE, TAGS, command, gh
from connected.preserve_simulation import check_public


def successful_run(run_id: str, name: str, required_jobs: set[str]) -> dict:
    if not re.fullmatch(r"[1-9][0-9]{0,20}", run_id):
        raise ValueError("A successful Connected candidate run ID is required.")
    run = gh(f"repos/{REPO}/actions/runs/{run_id}")
    workflow = gh(f"repos/{REPO}/actions/workflows/{name}")
    if (
        run["workflow_id"] != workflow["id"]
        or run["head_branch"] != "main"
        or run["event"] != "workflow_dispatch"
        or run["status"] != "completed"
        or run["conclusion"] != "success"
    ):
        raise RuntimeError("Only a successful protected main-branch candidate can be published.")
    attempt = run["run_attempt"]
    jobs = gh(f"repos/{REPO}/actions/runs/{run_id}/attempts/{attempt}/jobs")
    successful = {
        job["name"].split(" / ", 1)[0] for job in jobs["jobs"] if job["conclusion"] == "success"
    }
    if not required_jobs.issubset(successful):
        raise RuntimeError("Live browser and Simulation preservation evidence is missing.")
    return run


def load_candidate(
    run_id: str, output: Path, kind: Literal["candidate", "rollback"] = "candidate"
) -> dict:
    if kind == "rollback":
        run = successful_run(
            run_id,
            "connected-rollback.yml",
            {"simulation-before", "rollback", "smoke-rollback", "simulation-after"},
        )
    else:
        run = successful_run(
            run_id,
            "connected-candidate.yml",
            {"simulation-before", "candidate", "smoke-candidate", "simulation-after"},
        )
    sha = run["head_sha"]
    attempt = run["run_attempt"]
    output.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "gh",
            "run",
            "download",
            run_id,
            "--repo",
            REPO,
            "--name",
            f"connected-{kind}-{sha}",
            "--dir",
            str(output),
        ],
        check=True,
        timeout=120,
    )
    candidate = json.loads((output / "candidate.json").read_text())
    exact_candidate = (
        candidate["commit"] == sha and candidate["build_id"] == f"gha-{run_id}-{attempt}"
    )
    exact_rollback = candidate.get("activation_run") == f"{run_id}-{attempt}" and (
        candidate.get("rollback_workflow_commit") == sha
        and candidate["revision_suffix"] == f"rb{run_id}-{attempt}"
    )
    if candidate["source_ref"] != "refs/heads/main" or not (
        exact_rollback if kind == "rollback" else exact_candidate
    ):
        raise RuntimeError("Candidate artifact provenance does not match the successful run.")
    return candidate


def run_evidence_job(backend_image: str, parameters: list[str], output: Path) -> str:
    job = "job-aurora-connected-verify"
    args = ["--resource-group", GROUP, "--name", job, "--output", "json"]
    config = command("az", "containerapp", "job", "show", *args)
    props = config["properties"]
    job_config = props["configuration"]
    containers = props["template"]["containers"]
    expected_identities = {
        f"{SCOPE}/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-aurora-connected-{role}".lower()
        for role in ("pull", "release")
    }
    if (
        config["id"].lower() != f"{SCOPE}/providers/Microsoft.App/jobs/{job}".lower()
        or not all(config["tags"].get(key) == value for key, value in TAGS.items())
        or job_config["triggerType"] != "Manual"
        or job_config["manualTriggerConfig"]["parallelism"] != 1
        or {key.lower() for key in config["identity"]["userAssignedIdentities"]}
        != expected_identities
        or len(containers) != 1
        or containers[0]["image"] != backend_image
        or containers[0]["command"] != ["python", "-m", "aurora.connected.acceptance"]
    ):
        raise RuntimeError("The release job does not match the isolated verified application.")
    executions = command("az", "containerapp", "job", "execution", "list", *args)
    if any(
        item["properties"]["status"] in {"Pending", "Running", "Processing"} for item in executions
    ):
        raise RuntimeError(
            "The release job still has an active execution; reconcile before retrying."
        )
    template = output / "release-job.yaml"
    template.write_text(json.dumps({"containers": [{**containers[0], "args": parameters}]}))
    result = command("az", "containerapp", "job", "start", *args, "--yaml", str(template))
    execution = result["name"]
    deadline = time.monotonic() + 240
    while time.monotonic() < deadline:
        response = command(
            "az",
            "containerapp",
            "job",
            "execution",
            "show",
            *args,
            "--job-execution-name",
            execution,
        )
        state = response["properties"]["status"]
        print(f"Connected release verification job {execution}: {state}", flush=True)
        if state == "Succeeded":
            return execution
        if state in {"Failed", "Stopped", "Degraded"}:
            raise RuntimeError(
                "Cloud business acceptance failed; do not treat the candidate as verified."
            )
        time.sleep(10)
    raise TimeoutError(f"Reconcile release job {execution} before retrying.")


def publish(
    run_id: str,
    approved: UUID,
    rejected: UUID,
    output: Path,
    kind: Literal["candidate", "rollback"],
) -> None:
    require_workflow()
    if approved == rejected:
        raise ValueError("A human-approved run and a separate denied run are required.")
    check_public()
    candidate = load_candidate(run_id, output, kind)
    serving = verify_candidate(candidate)
    activation = ReleaseActivation.model_validate(
        {
            "id": (
                candidate["activation_run"]
                if kind == "rollback"
                else candidate["build_id"].removeprefix("gha-")
            ),
            "version": candidate["version"],
            "source_ref": candidate["source_ref"],
            "commit": serving["commit"],
            "build_id": serving["build_id"],
            "frontend_revision": serving["serving_revisions"]["frontend"],
            "images": serving["images"],
            "deployed_at": serving["arm_deployed_at"],
            "run_id": run_id,
            "summary": (
                "Rollback activation: " + candidate["summary"]
                if kind == "rollback"
                else candidate["summary"]
            ),
        }
    )
    execution = run_evidence_job(
        activation.images["api"],
        [
            "--approved-incident",
            str(approved),
            "--rejected-incident",
            str(rejected),
            "--commit",
            activation.commit,
            "--release-activation",
            activation.model_dump_json(),
        ],
        output,
    )
    query = urlencode({"build_id": activation.build_id, "revision": activation.frontend_revision})
    result = same_origin_json(serving["origin"], f"/api/connected/releases?{query}")
    recorded = ReleaseRecord.model_validate(result.get("current"))
    if recorded.model_dump(exclude={"verified_at"}) != activation.model_dump():
        raise RuntimeError("The publicly served release record does not match the SQL publication.")
    check_public()
    receipt = {
        "release": recorded.model_dump(mode="json"),
        "origin": serving["origin"],
        "release_sql_job": execution,
        "approved_incident": str(approved),
        "rejected_incident": str(rejected),
        "activation_kind": kind,
        "hosted_role_versions": json.loads(
            (output / "foundry-candidate-versions.json").read_text()
        ),
        "scope": "verified release activation and Retail L3 approval/denial SQL evidence",
        "full_connected_readiness": False,
    }
    (output / "verified-connected-release.json").write_text(json.dumps(receipt, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate-run", required=True)
    parser.add_argument("--activation-kind", choices=("candidate", "rollback"), default="candidate")
    parser.add_argument("--approved-incident", required=True, type=UUID)
    parser.add_argument("--rejected-incident", required=True, type=UUID)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    publish(
        args.candidate_run,
        args.approved_incident,
        args.rejected_incident,
        args.output_dir,
        args.activation_kind,
    )


if __name__ == "__main__":
    main()

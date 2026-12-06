"""First isolated Connected runtime activation, never a verified release."""

import argparse
import json
import os
import re
import subprocess
import time
from pathlib import Path
from uuid import UUID

from connected.activation import APPLICATIONS, same_origin_json, verify_candidate
from connected.azure import compile_templates, require_reviewed_source, require_workflow
from connected.bootstrap import GROUP, LOCATION, REPO, SCOPE, TAGS, TENANT, command, gh
from connected.preserve_simulation import ROOT, check_public
from connected.publish_roles import publish, verify_adopted_project

MIGRATION_JOB = "job-aurora-connected-migrate"
ACCEPTANCE_JOB = "job-aurora-connected-verify"
OPERATIONS_JOBS = {MIGRATION_JOB, ACCEPTANCE_JOB}
PREVIOUS_CPU_RUN = "46912601606"
SQL_FAILURES = (
    ("46917935701", "job-aurora-connected-migrate-1hsuha3"),
    ("47639914703", "job-aurora-connected-migrate-bdskl3q"),
)


def deploy_template(
    output: Path,
    template: str,
    suffix: str,
    parameters: dict,
    targets: set[str],
    *,
    allow_owned_update: bool = False,
) -> str:
    name = f"aurora-connected-{template}-{suffix}"
    args = [
        "--resource-group",
        GROUP,
        "--name",
        name,
        "--template-file",
        str(output / f"{template}.json"),
        "--parameters",
        *[f"{key}={value}" for key, value in parameters.items()],
        "--output",
        "json",
    ]
    command("az", "deployment", "group", "validate", *args)
    plan = command("az", "deployment", "group", "what-if", *args, "--no-pretty-print")
    allowed = {f"{SCOPE}/providers/Microsoft.App/{target}".lower() for target in targets}
    for item in plan["changes"]:
        if item["changeType"] in {"Ignore", "NoChange"}:
            continue
        resource_id = item["resourceId"]
        allowed_change = "Modify" if allow_owned_update else "Create"
        if resource_id.lower() not in allowed or item["changeType"] != allowed_change:
            raise RuntimeError(
                "Deployment would make an unexpected change outside its reviewed scope."
            )
        if allow_owned_update:
            existing = command("az", "resource", "show", "--ids", resource_id, "--output", "json")
            if any((existing.get("tags") or {}).get(key) != value for key, value in TAGS.items()):
                raise RuntimeError("Cannot modify resources not owned by Connected.")
    (output / f"{template}-what-if.json").write_text(json.dumps(plan, indent=2))
    command("az", "deployment", "group", "create", *args, "--mode", "Incremental", "--no-wait")
    deadline = time.monotonic() + 1200
    while time.monotonic() < deadline:
        result = command(
            "az",
            "deployment",
            "group",
            "show",
            "--resource-group",
            GROUP,
            "--name",
            name,
            "--output",
            "json",
        )
        state = result["properties"]["provisioningState"]
        print(f"Connected ARM {name}: {state}", flush=True)
        if state == "Succeeded":
            return name
        if state in {"Failed", "Canceled"}:
            raise RuntimeError(f"{name}: {state}; inspect ARM operations before retrying.")
        time.sleep(20)
    raise TimeoutError(
        f"{name} is still running; reconcile the same ARM operation before retrying."
    )


def validate_owned_foundation(commit: str) -> dict:
    if re.fullmatch(r"[a-f0-9]{40}", commit) is None:
        raise ValueError("Provide the full previously approved foundation commit SHA.")
    result = command(
        "az",
        "deployment",
        "group",
        "show",
        "--resource-group",
        GROUP,
        "--name",
        f"aurora-connected-foundation-{commit[:12]}",
        "--output",
        "json",
    )["properties"]
    if result["provisioningState"] != "Succeeded":
        raise RuntimeError("The isolated foundation has not completed.")
    outputs = {key: item["value"] for key, item in result["outputs"].items()}
    for key in ("registryId", "environmentId", "sqlServerId", "serviceBusId", "taskhubId"):
        if not outputs[key].lower().startswith(SCOPE.lower() + "/providers/"):
            raise RuntimeError(f"Foundation output {key} escapes the isolated group.")
    registry = command(
        "az",
        "acr",
        "show",
        "--resource-group",
        GROUP,
        "--name",
        outputs["registryName"],
        "--output",
        "json",
    )
    if (
        not registry["name"].startswith("acrauroraconnected")
        or registry["id"].lower() != outputs["registryId"].lower()
        or registry["loginServer"] != outputs["registryLoginServer"]
        or registry["location"] != LOCATION
        or registry["sku"]["name"] != "Basic"
        or registry.get("adminUserEnabled") is not False
        or any(registry["tags"].get(key) != value for key, value in TAGS.items())
    ):
        raise RuntimeError("The registry is not the approved owned Connected Basic registry.")
    return outputs


def ensure_registry_pull_policy(registry: str, *, repair: bool = False) -> None:
    if re.fullmatch(r"acrauroraconnected[a-z0-9]{13}", registry) is None:
        raise RuntimeError("Only the owned Connected registry may be checked or repaired.")
    args = ("--resource-group", GROUP, "--registry", registry, "--output", "json")
    prefix = ("az", "acr", "config", "authentication-as-arm")
    status = command(*prefix, "show", *args)["status"]
    if status == "enabled":
        return
    if status != "disabled" or not repair:
        raise RuntimeError("The Connected registry must allow ARM tokens for managed image pulls.")
    command(*prefix, "update", *args, "--status", "enabled")
    if command(*prefix, "show", *args)["status"] != "enabled":
        raise RuntimeError("Azure did not confirm ARM token authentication on Connected ACR.")
    print("Enabled ARM token authentication on the owned Connected registry.", flush=True)


def run_checked(*args: str, cwd: Path = ROOT, timeout: int = 480) -> None:
    subprocess.run(args, cwd=cwd, check=True, timeout=timeout)


def build_images(foundation: dict, sha: str) -> tuple[dict, dict[str, str]]:
    web = ROOT / "connected/web"
    run_checked("npm", "run", "metadata", cwd=web)
    metadata = json.loads((web / ".build-input.json").read_text())
    if (
        metadata["commit"] != sha
        or metadata["verification"] != "github-actions"
        or metadata["source_ref"] != "refs/heads/main"
        or metadata["source_dirty"]
    ):
        raise RuntimeError(
            "The frontend build does not bind to the exact reviewed Actions checkout."
        )
    registry = foundation["registryName"]
    server = foundation["registryLoginServer"]
    run_checked("az", "acr", "login", "--name", registry)
    refs: dict[str, str] = {}
    for component in ("web", "api", "role"):
        name = f"aurora-connected-{component}"
        tag = f"{sha[:12]}-{metadata['build_id']}"
        ref = f"{server}/{name}:{tag}"
        dockerfile = "connected/web/Dockerfile" if component == "web" else "connected/Dockerfile"
        options = (
            []
            if component == "web"
            else [
                "--target",
                "backend" if component == "api" else "hosted-role",
                "--build-arg",
                f"SOURCE_COMMIT={sha}",
                "--build-arg",
                f"APP_VERSION={metadata['version']}",
            ]
        )
        run_checked(
            "docker",
            "build",
            "--platform",
            "linux/amd64",
            "--file",
            dockerfile,
            *options,
            "--tag",
            ref,
            ".",
        )
        run_checked("docker", "push", ref)
        digest = command(
            "az",
            "acr",
            "repository",
            "show",
            "--name",
            registry,
            "--image",
            f"{name}:{tag}",
            "--query",
            "digest",
            "--output",
            "json",
        )
        if re.fullmatch(r"sha256:[a-f0-9]{64}", digest or "") is None:
            raise RuntimeError(f"Registry did not confirm the push digest for {name}.")
        refs[component] = f"{server}/{name}@{digest}"
    return metadata, refs


def job_scope(job: str) -> tuple[str, ...]:
    return ("--resource-group", GROUP, "--name", job, "--output", "json")


def job_executions(job: str) -> list[dict]:
    return command("az", "containerapp", "job", "execution", "list", *job_scope(job))


def migration_history(expected: dict[str, str]) -> None:
    executions = job_executions(MIGRATION_JOB)
    matched = {
        execution["name"]
        for execution in executions
        if execution["name"] in expected
        and execution["properties"]["status"] == "Failed"
        and [container["image"] for container in execution["properties"]["template"]["containers"]]
        == [expected[execution["name"]]]
    }
    if len(executions) != len(expected) or matched != expected.keys():
        raise RuntimeError(
            "Unexpected migration history; reconcile the exact execution before retrying."
        )


def run_migration(expected_image: str, prior_executions: dict[str, str]) -> str:
    scope = job_scope(MIGRATION_JOB)
    migration_history(prior_executions)
    job_info = command("az", "containerapp", "job", "show", *scope)
    containers = job_info["properties"]["template"]["containers"]
    if len(containers) != 1 or (
        containers[0]["image"] != expected_image
        or containers[0].get("command") != ["python", "-m", "aurora.connected.initialize"]
        or containers[0].get("args") != ["--seed-empty"]
    ):
        raise RuntimeError(
            "The migration job must use this candidate's image and empty-seed guard."
        )
    execution = command("az", "containerapp", "job", "start", *scope)["name"]
    deadline = time.monotonic() + 960
    while time.monotonic() < deadline:
        observed = command(
            "az",
            "containerapp",
            "job",
            "execution",
            "show",
            *scope,
            "--job-execution-name",
            execution,
        )
        status = observed["properties"]["status"]
        print(f"Connected SQL initialization {execution}: {status}", flush=True)
        if status == "Succeeded":
            return execution
        if status in {"Failed", "Stopped", "Degraded"}:
            raise RuntimeError(
                f"SQL initialization {execution} ended as {status}; "
                "do not activate the application."
            )
        time.sleep(15)
    raise TimeoutError(f"Inspect migration execution {execution}; do not start a duplicate.")


def failed_candidate_operations(run_id: str) -> tuple[tuple[str, str], dict]:
    if not re.fullmatch(r"[1-9][0-9]{0,20}", run_id):
        raise ValueError("Provide the original failed Connected candidate run ID.")
    run_path = f"repos/{REPO}/actions/runs/{run_id}"
    run = gh(run_path)
    workflow = gh(f"repos/{REPO}/actions/workflows/connected-candidate.yml")
    if (
        run["workflow_id"] != workflow["id"]
        or run["head_branch"] != "main"
        or run["event"] != "workflow_dispatch"
        or run["status"] != "completed"
        or run["conclusion"] != "failure"
    ):
        raise RuntimeError("Recovery requires a completed, failed protected candidate run.")
    approvals = gh(f"{run_path}/approvals")
    if not any(
        entry["state"] == "approved"
        and entry["user"]["login"] == "bikrade"
        and any(env["name"] == "connected" for env in entry["environments"])
        for entry in approvals
    ):
        raise RuntimeError("The failed candidate has no verified owner deployment approval.")
    attempt = run["run_attempt"]
    jobs = {
        item["name"]: item["conclusion"]
        for item in gh(f"{run_path}/attempts/{attempt}/jobs")["jobs"]
    }
    if (
        jobs.get("simulation-before") != "success"
        or jobs.get("simulation-after") != "success"
        or jobs.get("candidate") != "failure"
    ):
        raise RuntimeError("The failed candidate has incomplete preservation evidence.")
    require_reviewed_source(run["head_sha"])
    deployment = command(
        "az",
        "deployment",
        "group",
        "show",
        "--resource-group",
        GROUP,
        "--name",
        f"aurora-connected-operations-r{run_id}-{attempt}",
        "--output",
        "json",
    )["properties"]
    return (f"gha-{run_id}-{attempt}", run["head_sha"]), deployment


def failed_operations_build(run_id: str) -> tuple[str, str]:
    build, deployment = failed_candidate_operations(run_id)
    errors = (deployment.get("error") or {}).get("details") or []
    if (
        deployment["provisioningState"] != "Failed"
        or len(errors) != 2
        or not all(
            error["code"] == "InvalidTemplate"
            and "'containers[0].resources.cpu'" in error["message"]
            and "Float" in error["message"]
            for error in errors
        )
    ):
        raise RuntimeError("Recovery is limited to the known pre-migration CPU validation failure.")
    return build


def recover_failed_migration(
    prior_run: str, jobs: dict[str, dict], foundation: dict
) -> tuple[tuple[tuple[str, str], ...], dict[str, str]]:
    if set(jobs) != OPERATIONS_JOBS:
        raise RuntimeError("The failed candidate's exact pair of owned jobs is required.")
    image_prefix = f"{foundation['registryLoginServer']}/aurora-connected-api@sha256:"
    retained = [failed_operations_build(PREVIOUS_CPU_RUN)]
    prior_executions = {}
    for run_id, execution in SQL_FAILURES:
        build, deployment = failed_candidate_operations(run_id)
        params = deployment.get("parameters") or {}
        image = params.get("backendImage", {}).get("value", "")
        if (
            build[0] != f"gha-{run_id}-1"
            or deployment["provisioningState"] != "Succeeded"
            or params.get("seedEmpty", {}).get("value") is not True
            or re.fullmatch(re.escape(image_prefix) + r"[a-f0-9]{64}", image) is None
        ):
            raise RuntimeError(
                "The known failed migration is not backed by its exact operations rollout."
            )
        prior_executions[execution] = image
        # Starting with the first SQL recovery, role publication waited for a successful seed.
        if run_id == SQL_FAILURES[0][0]:
            retained.append(build)
        if run_id == prior_run:
            break
    else:
        raise RuntimeError("Unknown migration recovery run.")
    for name, job in jobs.items():
        expected_id = f"{SCOPE}/providers/Microsoft.App/jobs/{name}"
        if (
            job["id"].lower() != expected_id.lower()
            or any((job.get("tags") or {}).get(key) != value for key, value in TAGS.items())
            or job["properties"]["environmentId"].lower() != foundation["environmentId"].lower()
            or [c["image"] for c in job["properties"]["template"]["containers"]] != [image]
        ):
            raise RuntimeError("The existing jobs no longer match the owned failed candidate.")
    migration_history(prior_executions)
    if job_executions(ACCEPTANCE_JOB):
        raise RuntimeError(
            "Unexpected Connected verification executions; do not retry initialization."
        )
    return tuple(retained), prior_executions


def first_candidate(output: Path, foundation_commit: str, prior_run: str | None = None) -> None:
    sha = require_workflow()
    check_public()
    foundation = validate_owned_foundation(foundation_commit)
    verify_adopted_project()
    apps = command("az", "containerapp", "list", "--resource-group", GROUP, "--output", "json")
    if any(item["name"] in APPLICATIONS.values() for item in apps):
        raise RuntimeError(
            "First candidate cannot replace a live revision. Inspect the prior release."
        )
    jobs = {
        item["name"]: item
        for item in command(
            "az", "containerapp", "job", "list", "--resource-group", GROUP, "--output", "json"
        )
        if item["name"] in OPERATIONS_JOBS
    }
    retained: tuple[tuple[str, str], ...] = ()
    prior_executions: dict[str, str] = {}
    if prior_run is not None and any(prior_run == run_id for run_id, _ in SQL_FAILURES):
        retained, prior_executions = recover_failed_migration(prior_run, jobs, foundation)
    elif jobs:
        raise RuntimeError(
            "A prior runtime operation exists; inspect/reconcile its exact jobs first."
        )
    elif prior_run:
        retained = (failed_operations_build(prior_run),)
    audience = str(UUID(os.environ["ENTRA_API_APP_ID"]))
    spa = str(UUID(os.environ["ENTRA_SPA_CLIENT_ID"]))
    compile_templates(output)
    ensure_registry_pull_policy(foundation["registryName"], repair=bool(prior_executions))
    build, images = build_images(foundation, sha)
    suffix = "r" + build["build_id"].removeprefix("gha-")
    deploy_template(
        output,
        "operations",
        suffix,
        {"apiApplicationId": audience, "backendImage": images["api"], "seedEmpty": "true"},
        {f"jobs/{name}" for name in OPERATIONS_JOBS},
        allow_owned_update=bool(prior_executions),
    )
    migration = run_migration(images["api"], prior_executions)
    versions = publish(images["role"], build, output, retained=retained)
    role_endpoints = {
        role: {field: info[field] for field in ("version", "commit", "endpoint")}
        for role, info in versions.items()
    }
    arm_deployment = deploy_template(
        output,
        "apps",
        suffix,
        {
            "commit": sha,
            "revisionSuffix": suffix,
            "apiApplicationId": audience,
            "spaApplicationId": spa,
            "backendImage": images["api"],
            "frontendImage": images["web"],
            "publishedRolesJson": json.dumps(role_endpoints, separators=(",", ":")),
        },
        {f"containerApps/{name}" for name in APPLICATIONS.values()},
    )
    candidate = {
        "version": build["version"],
        "summary": build["summary"],
        "build_id": build["build_id"],
        "commit": sha,
        "source_ref": build["source_ref"],
        "tenant": TENANT,
        "spa": spa,
        "audience": audience,
        "registry": foundation["registryName"],
        "revision_suffix": suffix,
        "images": {"frontend": images["web"], "api": images["api"], "worker": images["api"]},
        "arm_deployment": arm_deployment,
        "migration_execution": migration,
    }
    (output / "candidate.json").write_text(json.dumps(candidate, indent=2))
    wait_ready_revisions(suffix)
    activation = verify_candidate(candidate)
    if same_origin_json(activation["origin"], "/api/connected/admission") != {
        "schema_version": 1,
        "admission": "open",
    }:
        raise RuntimeError("The live API cannot read the SQL admission state using its identity.")
    check_public()
    (output / "candidate-activation.json").write_text(json.dumps(activation, indent=2))
    print(json.dumps(activation, indent=2))


def wait_ready_revisions(suffix: str) -> None:
    for component, name in APPLICATIONS.items():
        expected = f"{name}--{suffix}"
        deadline = time.monotonic() + 240
        while time.monotonic() < deadline:
            observed = command(
                "az",
                "containerapp",
                "show",
                "--resource-group",
                GROUP,
                "--name",
                name,
                "--query",
                "properties.latestReadyRevisionName",
                "--output",
                "json",
            )
            if observed == expected:
                break
            time.sleep(10)
        else:
            raise TimeoutError(f"The {component} revision did not become ready: {expected}.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--foundation-commit", required=True)
    parser.add_argument("--recover-prior-run")
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    first_candidate(args.output_dir, args.foundation_commit, args.recover_prior_run or None)


if __name__ == "__main__":
    main()

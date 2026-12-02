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
            if any(existing["tags"].get(key) != value for key, value in TAGS.items()):
                raise RuntimeError("Rollback cannot modify resources not owned by Connected.")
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


def run_migration(expected_image: str) -> str:
    job = "job-aurora-connected-migrate"
    scope = ["--resource-group", GROUP, "--name", job, "--output", "json"]
    active = command("az", "containerapp", "job", "execution", "list", *scope)
    if active:
        raise RuntimeError("This job already ran; reconcile the exact execution before retrying.")
    job_info = command("az", "containerapp", "job", "show", *scope)
    if job_info["properties"]["template"]["containers"][0]["image"] != expected_image:
        raise RuntimeError("The migration job does not use this candidate's immutable image.")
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
            raise RuntimeError("SQL initialization did not pass; do not activate the application.")
        time.sleep(15)
    raise TimeoutError(f"Inspect migration execution {execution}; do not start a duplicate.")


def failed_operations_build(run_id: str) -> tuple[str, str]:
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
    return f"gha-{run_id}-{attempt}", run["head_sha"]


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
    jobs = command(
        "az", "containerapp", "job", "list", "--resource-group", GROUP, "--output", "json"
    )
    if any(
        item["name"] in {"job-aurora-connected-migrate", "job-aurora-connected-verify"}
        for item in jobs
    ):
        raise RuntimeError(
            "A prior runtime operation exists; inspect/reconcile its exact jobs first."
        )
    audience = str(UUID(os.environ["ENTRA_API_APP_ID"]))
    spa = str(UUID(os.environ["ENTRA_SPA_CLIENT_ID"]))
    recovered_from = failed_operations_build(prior_run) if prior_run else None
    compile_templates(output)
    build, images = build_images(foundation, sha)
    versions = publish(images["role"], build, output, recovered_from=recovered_from)
    suffix = "r" + build["build_id"].removeprefix("gha-")
    deploy_template(
        output,
        "operations",
        suffix,
        {"apiApplicationId": audience, "backendImage": images["api"], "seedEmpty": "true"},
        {"jobs/job-aurora-connected-migrate", "jobs/job-aurora-connected-verify"},
    )
    migration = run_migration(images["api"])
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

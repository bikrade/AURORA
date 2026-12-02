"""Re-activate an already verified Connected digest set after SQL and role checks."""

import argparse
import json
import os
import re
import subprocess
from pathlib import Path
from typing import Literal
from urllib.parse import urlencode

from aurora.agents.contracts import ROLES
from aurora.connected.releases import ReleaseRecord
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import (
    AgentEndpointConfig,
    FixedRatioVersionSelectionRule,
    VersionSelector,
)
from azure.identity import AzureCliCredential

from connected.activation import APPLICATIONS, same_origin_json, verify_candidate
from connected.azure import compile_templates, require_workflow
from connected.bootstrap import REPO, TENANT, command
from connected.candidate import deploy_template, wait_ready_revisions
from connected.preserve_simulation import check_public
from connected.publish_release import load_candidate, run_evidence_job, successful_run
from connected.publish_roles import PROJECT_ENDPOINT, verify_adopted_project


def load_previous(publication_run: str, output: Path, origin: str) -> tuple[ReleaseRecord, dict]:
    successful_run(publication_run, "connected-publish.yml", {"publish"})
    artifacts = command(
        "gh",
        "api",
        f"repos/{REPO}/actions/runs/{publication_run}/artifacts",
    )["artifacts"]
    names = [
        item["name"]
        for item in artifacts
        if not item["expired"]
        and re.fullmatch(r"verified-connected-release-[1-9]\d*", item["name"])
    ]
    if len(names) != 1:
        raise RuntimeError(
            "The previous publication does not contain one verified release artifact."
        )
    folder = output / "previous"
    subprocess.run(
        [
            "gh",
            "run",
            "download",
            publication_run,
            "--repo",
            REPO,
            "--name",
            names[0],
            "--dir",
            str(folder),
        ],
        check=True,
        timeout=120,
    )
    receipt = json.loads((folder / "verified-connected-release.json").read_text())
    record = ReleaseRecord.model_validate(receipt["release"])
    if receipt["origin"] != origin or names[0] != f"verified-connected-release-{record.run_id}":
        raise RuntimeError("The previous release belongs to a different origin or activation.")
    query = urlencode({"build_id": record.build_id, "revision": record.frontend_revision})
    actual = same_origin_json(origin, f"/api/connected/releases?{query}")
    if record != ReleaseRecord.model_validate(actual.get("current")):
        raise RuntimeError(
            "The previous activation is no longer verifiable against SQL release history."
        )
    return record, receipt["hosted_role_versions"]


def role_configuration(versions: dict, commit: str, *, pin: bool = False) -> dict:
    if set(versions) != set(ROLES):
        raise RuntimeError(
            "The verified release does not have all four separately published roles."
        )
    result = {}
    with (
        AzureCliCredential() as credential,
        AIProjectClient(endpoint=PROJECT_ENDPOINT, credential=credential) as project,
    ):
        for role in ROLES:
            previous = versions[role]
            name = f"aurora-{role}"
            endpoint = f"{PROJECT_ENDPOINT}/agents/{name}/endpoint/protocols/invocations"
            if previous["commit"] != commit or previous["endpoint"] != endpoint:
                raise RuntimeError(
                    "The verified hosted workload does not match the rollback commit."
                )
            version = project.agents.get_version(
                agent_name=name, agent_version=previous["platform_version"]
            )
            definition = version.definition.as_dict()
            detail = project.agents.get(agent_name=name)
            identity = detail.instance_identity
            env = definition["environment_variables"]
            if (
                version.get("status") != "active"
                or definition["container_configuration"]["image"] != previous["image"]
                or env.get("AURORA_CONNECTED_ROLE_VERSION") != previous["version"]
                or env.get("AURORA_CONNECTED_RELEASE_COMMIT") != commit
                or identity is None
                or identity["principal_id"] != previous["agent_identity"]
            ):
                raise RuntimeError(
                    f"{name} no longer matches the previously verified role and identity."
                )
            if pin:
                previous_endpoint = detail.agent_endpoint
                if previous_endpoint is None or previous_endpoint.protocol_configuration is None:
                    raise RuntimeError("Refusing to replace missing or unknown endpoint settings.")
                if previous_endpoint.protocol_configuration.invocations is None:
                    raise RuntimeError(
                        "Rollback role endpoint has no verified Invocations protocol."
                    )
                routing = VersionSelector(
                    version_selection_rules=[
                        FixedRatioVersionSelectionRule(
                            agent_version=previous["platform_version"], traffic_percentage=100
                        )
                    ]
                )
                restored = AgentEndpointConfig(
                    version_selector=routing,
                    protocol_configuration=previous_endpoint.protocol_configuration,
                    authorization_schemes=previous_endpoint.authorization_schemes,
                )
                project.agents.update_details(agent_name=name, agent_endpoint=restored)
                active = project.agents.get(agent_name=name).agent_endpoint
                if (
                    active is None
                    or active.version_selector is None
                    or active.version_selector.as_dict() != routing.as_dict()
                    or active.protocol_configuration != previous_endpoint.protocol_configuration
                    or active.authorization_schemes != previous_endpoint.authorization_schemes
                ):
                    raise RuntimeError(
                        f"The verified rollback routing was not observed for {name}."
                    )
            result[role] = {"endpoint": endpoint, "version": previous["version"], "commit": commit}
    return result


def verify_registry(current: str, record: ReleaseRecord) -> None:
    for image in set(record.images.values()):
        host, path = image.split("/", 1)
        if host != f"{current}.azurecr.io":
            raise RuntimeError("A rollback image belongs to a different registry.")
        expected = path.split("@", 1)[1]
        observed = command(
            "az",
            "acr",
            "repository",
            "show",
            "--name",
            current,
            "--image",
            path,
            "--query",
            "digest",
            "--output",
            "json",
        )
        if observed != expected:
            raise RuntimeError("The exact previously verified image digest was not retained.")


def rollback(
    current_run: str,
    current_kind: Literal["candidate", "rollback"],
    publication_run: str,
    output: Path,
) -> None:
    source_commit = require_workflow()
    check_public()
    output.mkdir(parents=True, exist_ok=True)
    if current_kind not in {"candidate", "rollback"}:
        raise ValueError("Current deployment must be a successful Connected activation.")
    current = load_candidate(current_run, output / "current", current_kind)
    serving = verify_candidate(current)
    previous, versions = load_previous(publication_run, output, serving["origin"])
    if serving["build_id"] == previous.build_id:
        raise RuntimeError("The selected immutable build already serves; no rollback is needed.")
    audience = current["audience"]
    spa = current["spa"]
    if (
        audience != os.environ["ENTRA_API_APP_ID"]
        or spa != os.environ["ENTRA_SPA_CLIENT_ID"]
        or current["tenant"] != TENANT
    ):
        raise RuntimeError("The verified tenant and registrations do not match this environment.")
    verify_adopted_project()
    role_configuration(versions, previous.commit)
    verify_registry(current["registry"], previous)
    if previous.images["api"] != previous.images["worker"]:
        raise RuntimeError("Rollback only supports a shared immutable backend image.")
    if same_origin_json(serving["origin"], "/api/connected/admission") != {
        "schema_version": 1,
        "admission": "open",
    }:
        raise RuntimeError(
            "Current runtime does not expose and enforce the SQL admission contract."
        )
    compile_templates(output)
    run_attempt = f"{os.environ['GITHUB_RUN_ID']}-{os.environ['GITHUB_RUN_ATTEMPT']}"
    suffix = "rb" + run_attempt
    run_evidence_job(current["images"]["api"], ["--pause-for-rollback", suffix], output)
    roles = role_configuration(versions, previous.commit, pin=True)
    operations = {"jobs/job-aurora-connected-migrate", "jobs/job-aurora-connected-verify"}
    deploy_template(
        output,
        "operations",
        suffix,
        {
            "apiApplicationId": audience,
            "backendImage": previous.images["api"],
            "seedEmpty": "false",
        },
        operations,
        allow_owned_update=True,
    )
    arm = deploy_template(
        output,
        "apps",
        suffix,
        {
            "commit": previous.commit,
            "revisionSuffix": suffix,
            "apiApplicationId": audience,
            "spaApplicationId": spa,
            "backendImage": previous.images["api"],
            "frontendImage": previous.images["frontend"],
            "publishedRolesJson": json.dumps(roles, separators=(",", ":")),
        },
        {f"containerApps/{name}" for name in APPLICATIONS.values()},
        allow_owned_update=True,
    )
    candidate = {
        "version": previous.version,
        "commit": previous.commit,
        "build_id": previous.build_id,
        "source_ref": previous.source_ref,
        "summary": previous.summary,
        "tenant": TENANT,
        "spa": spa,
        "audience": audience,
        "registry": current["registry"],
        "revision_suffix": suffix,
        "images": previous.images,
        "arm_deployment": arm,
        "activation_run": run_attempt,
        "rollback_workflow_commit": source_commit,
    }
    (output / "candidate.json").write_text(json.dumps(candidate, indent=2))
    (output / "foundry-candidate-versions.json").write_text(json.dumps(versions, indent=2))
    wait_ready_revisions(suffix)
    actual = verify_candidate(candidate)
    if same_origin_json(actual["origin"], "/api/connected/admission") != {
        "schema_version": 1,
        "admission": "paused",
    }:
        raise RuntimeError("The rollback target does not report the paused SQL admission gate.")
    run_evidence_job(previous.images["api"], ["--reopen-after-rollback", suffix], output)
    if same_origin_json(actual["origin"], "/api/connected/admission") != {
        "schema_version": 1,
        "admission": "open",
    }:
        raise RuntimeError("Admission did not reopen on the verified rollback revision.")
    check_public()
    (output / "candidate-activation.json").write_text(json.dumps(actual, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--current-run", required=True)
    parser.add_argument("--current-kind", choices=("candidate", "rollback"), default="candidate")
    parser.add_argument("--previous-publication-run", required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    rollback(args.current_run, args.current_kind, args.previous_publication_run, args.output_dir)


if __name__ == "__main__":
    main()

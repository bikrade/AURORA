"""Create only the two reviewed Connected children of the adopted Foundry account."""

import argparse
import json
import re
import subprocess
import time
from pathlib import Path

from connected.azure import require_workflow
from connected.bootstrap import LOCATION, TAGS, CommandError, az
from connected.grants import MODEL, PROJECT
from connected.preserve_simulation import ROOT, check_public
from connected.publish_roles import ACCOUNT, verify_adopted_project

FOUNDRY_GROUP = "rg-aurora-dev"
PROJECT_API = "2026-09-01"
MODEL_API = "2025-06-01"


def expected_payloads(template: dict) -> dict[str, tuple[str, dict]]:
    resources = template["resources"]
    allowed = {
        "Microsoft.CognitiveServices/accounts/projects": (PROJECT, PROJECT_API),
        "Microsoft.CognitiveServices/accounts/deployments": (MODEL, MODEL_API),
    }
    if len(resources) != len(allowed) or {item["type"] for item in resources} != set(allowed):
        raise RuntimeError("The Foundry template contains more than the two approved children.")
    project_body = {
        "location": LOCATION,
        "identity": {"type": "SystemAssigned"},
        "tags": TAGS,
        "properties": {
            "displayName": "AURORA Connected",
            "description": "Isolated synthetic Retail workloads; no authority over Simulation.",
        },
    }
    model_body = {
        "sku": {"name": "Standard", "capacity": 50},
        "properties": {
            "model": {"format": "OpenAI", "name": "gpt-4.1-mini", "version": "2025-04-14"},
            "versionUpgradeOption": "NoAutoUpgrade",
        },
    }
    bodies = {PROJECT: project_body, MODEL: model_body}
    for item in resources:
        resource_id, version = allowed[item["type"]]
        if item["apiVersion"] != version:
            raise RuntimeError("The Foundry resource provider API differs from the reviewed scope.")
        expected = bodies[resource_id].copy()
        observed = {
            key: value for key, value in item.items() if key not in {"type", "apiVersion", "name"}
        }
        if observed.get("location") == "[parameters('location')]":
            observed["location"] = template["parameters"]["location"]["defaultValue"]
        if observed != expected:
            raise RuntimeError("The compiled Foundry payload differs from the reviewed resources.")
    return {MODEL: (MODEL_API, model_body), PROJECT: (PROJECT_API, project_body)}


def checked_preview(changes: list[dict]) -> None:
    allowed = {PROJECT.lower(), MODEL.lower()}
    for item in changes:
        change = item["changeType"]
        if change in {"NoChange", "Ignore"}:
            continue
        if change != "Create" or item["resourceId"].lower() not in allowed:
            raise RuntimeError("Foundry What-If would modify an existing or unrelated resource.")


def read_child(resource_id: str, api: str) -> dict | None:
    try:
        result = az("resource", "show", "--ids", resource_id, "--api-version", api)
    except CommandError as error:
        if not re.search(r"\((ResourceNotFound|NotFound)\)", str(error)):
            raise
        return None
    if result["id"].lower() != resource_id.lower():
        raise RuntimeError("Azure returned a different Foundry child resource.")
    return result


def matches_scope(resource: dict, body: dict) -> bool:
    properties = resource["properties"]
    expected = body["properties"]
    if "identity" in body:
        return (
            resource["location"] == LOCATION
            and resource.get("identity", {}).get("type") == "SystemAssigned"
            and resource.get("tags", {}) == TAGS
            and properties.get("displayName") == expected["displayName"]
            and properties.get("description") == expected["description"]
        )
    return (
        resource["sku"]["name"] == body["sku"]["name"]
        and resource["sku"]["capacity"] == body["sku"]["capacity"]
        and all(properties["model"].get(key) == value for key, value in expected["model"].items())
        and properties["versionUpgradeOption"] == expected["versionUpgradeOption"]
    )


def create(output: Path) -> None:
    sha = require_workflow()
    check_public()
    parent = az("resource", "show", "--ids", ACCOUNT, "--api-version", "2025-06-01")
    if (
        parent["id"].lower() != ACCOUNT.lower()
        or parent["location"] != LOCATION
        or parent["kind"] != "AIServices"
        or parent["properties"]["provisioningState"] != "Succeeded"
    ):
        raise RuntimeError("The previously adopted Sweden Central Foundry account is unavailable.")
    output.mkdir(parents=True, exist_ok=True)
    template = output / "foundry.json"
    subprocess.run(
        [
            "az",
            "bicep",
            "build",
            "--file",
            str(ROOT / "infra/connected/foundry.bicep"),
            "--outfile",
            str(template),
        ],
        check=True,
        timeout=120,
    )
    payloads = expected_payloads(json.loads(template.read_text()))
    preview_args = (
        "--resource-group",
        FOUNDRY_GROUP,
        "--template-file",
        str(template),
        "--parameters",
        f"location={LOCATION}",
        "--validation-level",
        "ProviderNoRbac",
    )
    az("deployment", "group", "validate", *preview_args)
    changes = az("deployment", "group", "what-if", *preview_args, "--no-pretty-print")["changes"]
    checked_preview(changes)
    expected_creates = {
        item["resourceId"].lower() for item in changes if item["changeType"] == "Create"
    }
    for resource_id, (api, body) in payloads.items():
        found = read_child(resource_id, api)
        if found is None:
            if resource_id.lower() not in expected_creates:
                raise RuntimeError("The approved What-If does not include this missing child.")
            # Use two exact resource APIs instead of granting deployment writes in the Static group.
            az(
                "rest",
                "--method",
                "put",
                "--url",
                f"https://management.azure.com{resource_id}?api-version={api}",
                "--headers",
                "If-None-Match=*",
                "--body",
                json.dumps(body),
            )
        elif not matches_scope(found, body):
            raise RuntimeError("An existing Foundry child is not owned by this reviewed scope.")
        deadline = time.monotonic() + 780
        while time.monotonic() < deadline:
            observed = read_child(resource_id, api)
            if observed is not None:
                state = observed["properties"]["provisioningState"]
                if state == "Succeeded":
                    if not matches_scope(observed, body):
                        raise RuntimeError(
                            "The Foundry child differs from the reviewed SKU or project."
                        )
                    break
                if state in {"Failed", "Canceled"}:
                    raise RuntimeError(f"Foundry child provisioning failed: {resource_id}.")
            time.sleep(20)
        else:
            raise TimeoutError(
                f"Inspect the same Foundry child; do not duplicate it: {resource_id}."
            )
    verify_adopted_project()
    check_public()
    (output / "foundry-children.json").write_text(
        json.dumps(
            {
                "source_commit": sha,
                "adopted_account": ACCOUNT,
                "project": PROJECT,
                "model": MODEL,
                "location": LOCATION,
                "what_if": [
                    {"type": item["changeType"], "id": item["resourceId"]} for item in changes
                ],
                "inference_verified": False,
            },
            indent=2,
        )
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    create(args.output_dir)


if __name__ == "__main__":
    main()

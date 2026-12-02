"""Reconcile reviewed post-provisioning grants without broadening the deployer."""

import argparse
import json
import re
from dataclasses import asdict, dataclass
from uuid import NAMESPACE_URL, UUID, uuid5

from connected.bootstrap import (
    GROUP,
    LOCATION,
    SCOPE,
    SUBSCRIPTION,
    TAGS,
    TENANT,
    az,
    ensure_role,
    normalized_role_permissions,
)
from connected.candidate import validate_owned_foundation
from connected.preserve_simulation import check_live, check_source
from connected.publish_roles import ACCOUNT, MODEL_DEPLOYMENT, PROJECT_ID, verify_adopted_project

PROJECT = PROJECT_ID
MODEL = f"{ACCOUNT}/deployments/{MODEL_DEPLOYMENT}"
PUBLISHER_ROLE = str(uuid5(NAMESPACE_URL, PROJECT.lower() + "/version-publisher"))
FOUNDRY_SETUP_ROLE = str(uuid5(NAMESPACE_URL, ACCOUNT.lower() + "/connected-child-setup"))
FOUNDRY_PREVIEW_ROLE = str(uuid5(NAMESPACE_URL, ACCOUNT.lower() + "/connected-arm-preview"))
BUDGET_ROLE = str(uuid5(NAMESPACE_URL, SCOPE.lower() + "/budget-alert-operator"))
FOUNDRY_GROUP_SCOPE = f"/subscriptions/{SUBSCRIPTION}/resourceGroups/rg-aurora-dev"
READER = "acdd72a7-3385-48ef-bd42-f606fba81ae7"
ACR_PUSH = "8311e382-0749-4cb8-b61a-304f252e45ec"
ACR_PULL = "7f951dda-4ed3-4680-a7ca-43fe172d538d"
BUS_SEND = "69a216fc-b8fb-44d8-bc22-1f3c2cd27a39"
BUS_RECEIVE = "4f6d3b9b-027b-4f4c-9142-0e5a2a2247e0"
DURABLE_CONTRIBUTOR = "0ad04412-c4d5-4796-b79c-f76d14c8d402"
METRICS_PUBLISHER = "3913510d-42f4-4e42-8a64-420c390055eb"
AGENT_CONSUMER = "eed3b665-ab3a-47b6-8f48-c9382fb1dad6"
TOPICS = ("business-events", "workflow-events", "enterprise-actions")


@dataclass(frozen=True)
class Grant:
    principal: str
    role: str
    scope: str


def plan(outputs: dict, principals: dict[str, str], project_principal: str | None) -> list[Grant]:
    registry = outputs["registryId"]
    bus = outputs["serviceBusId"]
    taskhub = outputs["taskhubId"]
    insights = outputs["applicationInsightsId"]
    for resource, path in (
        (registry, r"Microsoft\.ContainerRegistry/registries/acrauroraconnected[a-z0-9]{13}"),
        (bus, r"Microsoft\.ServiceBus/namespaces/sb-aurora-connected-[a-z0-9]{13}"),
        (
            taskhub,
            r"Microsoft\.DurableTask/schedulers/dts-aurora-connected-[a-z0-9]{13}"
            r"/taskhubs/aurora-connected",
        ),
        (insights, r"Microsoft\.Insights/components/appi-aurora-connected"),
    ):
        if not re.fullmatch(re.escape(SCOPE) + r"/providers/" + path, resource, re.IGNORECASE):
            raise RuntimeError("The requested resource escapes the owned Connected foundation.")
    result = [
        Grant(principals["github"], ACR_PUSH, registry),
        Grant(principals["pull"], ACR_PULL, registry),
        Grant(principals["worker"], DURABLE_CONTRIBUTOR, taskhub),
        Grant(principals["api"], METRICS_PUBLISHER, insights),
        Grant(principals["worker"], METRICS_PUBLISHER, insights),
    ]
    for topic in TOPICS:
        scope = f"{bus}/topics/{topic}"
        result.extend(
            [
                Grant(principals["worker"], BUS_SEND, scope),
                Grant(
                    principals["worker"],
                    BUS_RECEIVE,
                    f"{scope}/subscriptions/aurora-connected-worker",
                ),
            ]
        )
    if project_principal:
        result.extend(
            [
                Grant(project_principal, ACR_PULL, registry),
                Grant(project_principal, METRICS_PUBLISHER, insights),
                Grant(principals["github"], READER, MODEL),
                Grant(principals["github"], PUBLISHER_ROLE, PROJECT),
                Grant(principals["worker"], AGENT_CONSUMER, PROJECT),
            ]
        )
    return result


def ensure_custom_role(
    role_id: str,
    name: str,
    description: str,
    actions: list[str],
    data_actions: list[str],
    *,
    scope: str = FOUNDRY_GROUP_SCOPE,
) -> None:
    role = {
        "roleName": name,
        "description": description,
        "type": "CustomRole",
        "assignableScopes": [scope],
        "permissions": [
            {
                "actions": actions,
                "notActions": [],
                "dataActions": data_actions,
                "notDataActions": [],
            }
        ],
    }
    found = az("role", "definition", "list", "--name", role_id)
    if found:
        if (
            len(found) != 1
            or any(found[0][key] != role[key] for key in ("roleName", "assignableScopes"))
            or normalized_role_permissions(found[0]["permissions"]) != role["permissions"]
        ):
            raise RuntimeError("The existing Foundry role differs from the reviewed scope.")
        return
    az(
        "rest",
        "--method",
        "put",
        "--url",
        f"https://management.azure.com/subscriptions/{SUBSCRIPTION}"
        f"/providers/Microsoft.Authorization/roleDefinitions/{role_id}"
        "?api-version=2022-04-01",
        "--body",
        json.dumps({"properties": role}),
    )


def make_publisher_role() -> None:
    ensure_custom_role(
        PUBLISHER_ROLE,
        "AURORA Connected hosted version publisher",
        "Publish hosted role versions and configure traces only in the Connected child project.",
        [
            "Microsoft.CognitiveServices/accounts/projects/read",
            "Microsoft.CognitiveServices/accounts/projects/connections/read",
            "Microsoft.CognitiveServices/accounts/projects/connections/write",
        ],
        [
            "Microsoft.CognitiveServices/accounts/AIServices/agents/read",
            "Microsoft.CognitiveServices/accounts/AIServices/agents/write",
        ],
    )


def make_temporary_setup_roles() -> None:
    ensure_custom_role(
        FOUNDRY_SETUP_ROLE,
        "AURORA Connected Foundry child setup",
        "Temporary child project and model creation on the adopted Foundry account only.",
        [
            "Microsoft.CognitiveServices/accounts/read",
            "Microsoft.CognitiveServices/accounts/projects/read",
            "Microsoft.CognitiveServices/accounts/projects/write",
            "Microsoft.CognitiveServices/accounts/deployments/read",
            "Microsoft.CognitiveServices/accounts/deployments/write",
        ],
        [],
    )
    ensure_custom_role(
        FOUNDRY_PREVIEW_ROLE,
        "AURORA Connected Foundry ARM preview",
        "Temporary ARM validation/What-If only. No shared group deployment write or resource read.",
        [
            "Microsoft.Resources/subscriptions/resourceGroups/read",
            "Microsoft.Resources/deployments/validate/action",
            "Microsoft.Resources/deployments/whatIf/action",
        ],
        [],
    )


def retire_temporary_setup(principal: str) -> None:
    for role, scope in (
        (FOUNDRY_SETUP_ROLE, ACCOUNT),
        (FOUNDRY_PREVIEW_ROLE, FOUNDRY_GROUP_SCOPE),
    ):
        assignments = az(
            "role",
            "assignment",
            "list",
            "--scope",
            scope,
            "--assignee",
            principal,
            "--fill-principal-name",
            "false",
        )
        for item in assignments:
            if (
                item["principalId"] == principal
                and item["scope"].lower() == scope.lower()
                and item["roleDefinitionId"].lower().endswith("/" + role)
            ):
                prefix = f"{scope}/providers/Microsoft.Authorization/roleAssignments/".lower()
                if not item["id"].lower().startswith(prefix):
                    raise RuntimeError(
                        "The temporary role assignment is not at its reviewed scope."
                    )
                UUID(item["id"].rsplit("/", 1)[-1])
                az("role", "assignment", "delete", "--ids", item["id"])


def make_budget_role() -> None:
    ensure_custom_role(
        BUDGET_ROLE,
        "AURORA Connected budget alert operator",
        "Read currency and configure email thresholds only within the isolated Connected group.",
        [
            "Microsoft.CostManagement/query/action",
            "Microsoft.CostManagement/budgets/read",
            "Microsoft.Consumption/budgets/read",
            "Microsoft.Consumption/budgets/write",
        ],
        [],
        scope=SCOPE,
    )


def reconcile(
    foundation_commit: str,
    include_foundry: bool,
    prepare_foundry: bool,
    apply: bool,
    *,
    enable_budget: bool = False,
) -> dict:
    check_source()
    before = check_live()
    account = az("account", "show")
    if account["id"] != SUBSCRIPTION or account["tenantId"] != TENANT:
        raise RuntimeError("Bootstrap requires the approved AURORA Azure subscription and tenant.")
    outputs = validate_owned_foundation(foundation_commit)
    principals: dict[str, str] = {}
    for role in ("github", "pull", "api", "worker"):
        name = f"id-aurora-connected-{role}"
        resource = az("identity", "show", "--resource-group", GROUP, "--name", name)
        if (
            resource["id"].lower()
            != f"{SCOPE}/providers/Microsoft.ManagedIdentity/userAssignedIdentities/{name}".lower()
            or resource["location"] != LOCATION
            or any(resource["tags"].get(key) != value for key, value in TAGS.items())
        ):
            raise RuntimeError(f"Unowned Connected identity: {name}.")
        principals[role] = str(UUID(resource["principalId"]))
    project_principal = None
    if include_foundry:
        verify_adopted_project()
        resource = az("resource", "show", "--ids", PROJECT, "--api-version", "2026-09-01")
        if resource.get("identity", {}).get("type") != "SystemAssigned":
            raise RuntimeError("Foundry image pull requires the isolated child project identity.")
        project_principal = str(UUID(resource["identity"]["principalId"]))
        if project_principal in principals.values():
            raise RuntimeError("Foundry must not reuse a Connected application identity.")
    grants = plan(outputs, principals, project_principal)
    if enable_budget:
        grants.append(Grant(principals["github"], BUDGET_ROLE, SCOPE))
    if prepare_foundry:
        parent = az("resource", "show", "--ids", ACCOUNT, "--api-version", "2025-06-01")
        if (
            parent["id"].lower() != ACCOUNT.lower()
            or parent["location"] != LOCATION
            or parent["kind"] != "AIServices"
        ):
            raise RuntimeError("The adopted Foundry account is not the expected Azure resource.")
        grants.extend(
            [
                Grant(principals["github"], FOUNDRY_SETUP_ROLE, ACCOUNT),
                Grant(principals["github"], FOUNDRY_PREVIEW_ROLE, FOUNDRY_GROUP_SCOPE),
            ]
        )
    if apply:
        try:
            if enable_budget:
                make_budget_role()
            if prepare_foundry:
                make_temporary_setup_roles()
            if project_principal:
                make_publisher_role()
            for entry in grants:
                ensure_role(entry.principal, entry.role, entry.scope)
            if project_principal:
                retire_temporary_setup(principals["github"])
        finally:
            if check_live() != before:
                raise RuntimeError(
                    "The Simulation baseline changed during Connected authorization."
                )
    return {"applied": apply, "grants": [asdict(item) for item in grants]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--foundation-commit", required=True)
    foundry = parser.add_mutually_exclusive_group()
    foundry.add_argument("--include-foundry", action="store_true")
    foundry.add_argument("--prepare-foundry", action="store_true")
    parser.add_argument("--enable-budget", action="store_true")
    parser.add_argument("--apply-approved-bootstrap", action="store_true")
    args = parser.parse_args()
    result = reconcile(
        args.foundation_commit,
        args.include_foundry,
        args.prepare_foundry,
        args.apply_approved_bootstrap,
        enable_budget=args.enable_budget,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

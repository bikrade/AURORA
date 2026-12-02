"""Explicit, non-billable bootstrap; workload provisioning stays in GitHub Actions."""

import argparse
import json
import os
import subprocess
import sys
import time
from typing import Any
from uuid import NAMESPACE_URL, uuid5

from connected.preserve_simulation import check_live, check_source

SUBSCRIPTION = "f4174c61-23f2-4e12-b3dd-b449020a99e3"
TENANT = "16b3c013-d300-468d-ac64-7eda0820b6d3"
GROUP = "rg-aurora-connected"
REPO = "bikrade/AURORA"
ENVIRONMENT = "connected"
LOCATION = "swedencentral"
TAGS = {"Project": "AURORA", "Mode": "Connected", "Owner": "bikrade", "ManagedBy": "GitHubActions"}
ROLE_NAME = "AURORA isolated Connected deployer"
SCOPE = f"/subscriptions/{SUBSCRIPTION}/resourceGroups/{GROUP}"
ROLE_ID = str(uuid5(NAMESPACE_URL, SCOPE.lower() + "/connected-deployer-v1"))
SQL_POLL_READS = (
    "Microsoft.Sql/locations/connectionPoliciesAzureAsyncOperation/read",
    "Microsoft.Sql/locations/connectionPoliciesOperationResults/read",
)
IDENTITIES = ("github", "pull", "api", "worker", "migration", "release")
NAMESPACES = (
    "Microsoft.App",
    "Microsoft.ContainerRegistry",
    "Microsoft.Sql",
    "Microsoft.ServiceBus",
    "Microsoft.DurableTask",
    "Microsoft.Network",
    "Microsoft.OperationalInsights",
    "Microsoft.Insights",
    "Microsoft.AlertsManagement",
)


class CommandError(RuntimeError):
    pass


def command(*args: str, data: object | None = None) -> Any:
    result = subprocess.run(
        list(args),
        input=json.dumps(data) if data is not None else None,
        capture_output=True,
        text=True,
        timeout=120,
    )
    if result.returncode:
        raise CommandError(f"{args[0]} {args[1]} failed: {result.stderr.strip()}")
    return json.loads(result.stdout) if result.stdout.strip() else None


def gh(path: str, *, data: object | None = None, method: str = "GET") -> Any:
    args = ["gh", "api", "--method", method, path]
    if data is not None:
        args += ["--input", "-"]
    return command(*args, data=data)


def az(*args: str) -> Any:
    return command("az", *args, "--subscription", SUBSCRIPTION, "--output", "json")


def ensure_role(principal: str, definition: str, scope: str) -> None:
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
    if any(
        item["scope"].lower() == scope.lower()
        and item["roleDefinitionId"].lower().endswith("/" + definition.lower())
        for item in assignments
    ):
        return
    for attempt in range(5):
        try:
            az(
                "role",
                "assignment",
                "create",
                "--scope",
                scope,
                "--assignee-object-id",
                principal,
                "--assignee-principal-type",
                "ServicePrincipal",
                "--role",
                definition,
            )
            return
        except CommandError as error:
            if "RoleDefinitionDoesNotExist" not in str(error) or attempt == 4:
                raise
            print("Waiting for the new role definition to propagate.", file=sys.stderr)
            time.sleep(2 ** (attempt + 1))


def deployer_role_definition() -> dict[str, Any]:
    return {
        "roleName": ROLE_NAME,
        "description": "Owned Connected group only; no deletion, RBAC writes or standing Owner.",
        "assignableScopes": [SCOPE],
        "permissions": [
            {
                "actions": [
                    "Microsoft.Resources/subscriptions/resourceGroups/read",
                    "Microsoft.Authorization/roleAssignments/read",
                    "Microsoft.Authorization/roleDefinitions/read",
                    "Microsoft.Resources/deployments/*",
                    "Microsoft.App/*",
                    "Microsoft.ContainerRegistry/registries/*",
                    "Microsoft.Sql/servers/*",
                    *SQL_POLL_READS,
                    "Microsoft.ServiceBus/namespaces/*",
                    "Microsoft.DurableTask/schedulers/*",
                    "Microsoft.Network/*",
                    "Microsoft.OperationalInsights/workspaces/*",
                    "Microsoft.Insights/components/*",
                    "Microsoft.ManagedIdentity/userAssignedIdentities/read",
                ],
                "notActions": ["*/delete", "Microsoft.Authorization/*/write"],
                "dataActions": [],
                "notDataActions": [],
            }
        ],
    }


def normalized_role_permissions(permissions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            key: value
            for key, value in permission.items()
            if value is not None or key not in {"condition", "conditionVersion"}
        }
        for permission in permissions
    ]


def reconcile_sql_poll_read(apply: bool) -> dict[str, Any]:
    check_source()
    account = az("account", "show")
    group = az("group", "show", "--name", GROUP)
    if (
        account["id"] != SUBSCRIPTION
        or account["tenantId"] != TENANT
        or group["id"].lower() != SCOPE.lower()
        or group["location"] != LOCATION
        or any((group.get("tags") or {}).get(key) != value for key, value in TAGS.items())
    ):
        raise RuntimeError("The SQL status grant requires the approved tenant and owned group.")
    roles = az("role", "definition", "list", "--name", ROLE_NAME, "--scope", SCOPE)
    if len(roles) != 1 or roles[0]["name"] != ROLE_ID or roles[0]["roleType"] != "CustomRole":
        raise RuntimeError("The exact Connected deployment role is not present.")
    expected = deployer_role_definition()
    current = {key: roles[0][key] for key in expected}
    current["permissions"] = normalized_role_permissions(current["permissions"])
    if len(current["permissions"]) != 1:
        raise RuntimeError("The Connected deployment role has drifted; do not reconcile it.")
    missing = [
        action for action in SQL_POLL_READS if action not in current["permissions"][0]["actions"]
    ]
    previous = deployer_role_definition()
    for action in missing:
        previous["permissions"][0]["actions"].remove(action)
    if current != previous:
        raise RuntimeError("The Connected deployment role has drifted; do not reconcile it.")

    updated = bool(missing and apply)
    if updated:
        before = check_live()
        try:
            response = az(
                "rest",
                "--method",
                "put",
                "--url",
                f"https://management.azure.com/subscriptions/{SUBSCRIPTION}"
                f"/providers/Microsoft.Authorization/roleDefinitions/{ROLE_ID}?api-version=2022-04-01",
                "--body",
                json.dumps({"properties": {**expected, "type": "CustomRole"}}),
            )
            actual = response["properties"]
            actual["permissions"] = normalized_role_permissions(actual["permissions"])
            if any(actual.get(key) != value for key, value in expected.items()):
                raise RuntimeError("Azure did not confirm the exact SQL polling permission change.")
        finally:
            if check_live() != before:
                raise RuntimeError("The Simulation baseline changed during the SQL role update.")
    return {
        "scope": SCOPE,
        "role_id": ROLE_ID,
        "actions": SQL_POLL_READS,
        "missing": [] if updated else missing,
        "updated": updated,
    }


def bootstrap() -> dict[str, Any]:
    if not os.environ.get("GH_TOKEN"):
        raise RuntimeError("Supply the already-authorized owner gh credential through GH_TOKEN.")
    check_source()
    before = check_live()
    account = command("az", "account", "show", "--output", "json")
    if account["id"] != SUBSCRIPTION or account["tenantId"] != TENANT:
        raise RuntimeError("The signed-in Azure target does not match the approved subscription.")
    repo = gh(f"repos/{REPO}")
    if not repo["permissions"].get("admin"):
        raise RuntimeError("The GitHub credential cannot establish the required approval gate.")
    oidc = gh(f"repos/{REPO}/actions/oidc/customization/sub")
    if not oidc.get("use_immutable_subject") or not oidc.get("sub_claim_prefix"):
        raise RuntimeError(
            "Do not change shared OIDC configuration; immutable repository trust is required."
        )
    environments = gh(f"repos/{REPO}/environments")["environments"]
    existing = next((item for item in environments if item["name"] == ENVIRONMENT), None)
    if existing is None:
        gh(
            f"repos/{REPO}/environments/{ENVIRONMENT}",
            method="PUT",
            data={
                "wait_timer": 0,
                "prevent_self_review": False,
                "can_admins_bypass": False,
                "reviewers": [{"type": "User", "id": repo["owner"]["id"]}],
                "deployment_branch_policy": {
                    "protected_branches": False,
                    "custom_branch_policies": True,
                },
            },
        )
        gh(
            f"repos/{REPO}/environments/{ENVIRONMENT}/deployment-branch-policies",
            method="POST",
            data={"name": "main", "type": "branch"},
        )
    gate = gh(f"repos/{REPO}/environments/{ENVIRONMENT}")
    branches = gh(f"repos/{REPO}/environments/{ENVIRONMENT}/deployment-branch-policies")[
        "branch_policies"
    ]
    reviewers = [
        reviewer["reviewer"]["login"]
        for rule in gate["protection_rules"]
        if rule["type"] == "required_reviewers"
        for reviewer in rule["reviewers"]
    ]
    if (
        gate.get("can_admins_bypass") is not False
        or reviewers != ["bikrade"]
        or [(branch["name"], branch["type"]) for branch in branches] != [("main", "branch")]
    ):
        raise RuntimeError("Connected environment protection differs from the approved human gate.")
    groups = az("group", "list")
    group = next((item for item in groups if item["name"] == GROUP), None)
    if group is None:
        az(
            "group",
            "create",
            "--name",
            GROUP,
            "--location",
            LOCATION,
            "--tags",
            *[f"{key}={value}" for key, value in TAGS.items()],
        )
    elif group["location"] != LOCATION or any(
        group.get("tags", {}).get(key) != value for key, value in TAGS.items()
    ):
        raise RuntimeError(
            "The proposed Connected group exists but is not an owned isolated target."
        )
    for namespace in NAMESPACES:
        provider = az("provider", "show", "--namespace", namespace)
        if provider["registrationState"] != "Registered":
            az("provider", "register", "--namespace", namespace)
    identities: dict[str, Any] = {}
    existing_identities = az("identity", "list", "--resource-group", GROUP)
    for suffix in IDENTITIES:
        name = f"id-aurora-connected-{suffix}"
        identity = next((item for item in existing_identities if item["name"] == name), None)
        if identity is None:
            identity = az(
                "identity",
                "create",
                "--resource-group",
                GROUP,
                "--name",
                name,
                "--location",
                LOCATION,
                "--tags",
                *[f"{key}={value}" for key, value in TAGS.items()],
            )
        elif any(identity.get("tags", {}).get(key) != value for key, value in TAGS.items()):
            raise RuntimeError(f"Existing identity {name} has not passed ownership checks.")
        identities[suffix] = identity
    definition = deployer_role_definition()
    definitions = az("role", "definition", "list", "--custom-role-only", "true", "--scope", SCOPE)
    role = next((item for item in definitions if item["roleName"] in {ROLE_NAME, ROLE_ID}), None)
    if role is None:
        role = az(
            "rest",
            "--method",
            "put",
            "--url",
            f"https://management.azure.com/subscriptions/{SUBSCRIPTION}"
            f"/providers/Microsoft.Authorization/roleDefinitions/{ROLE_ID}?api-version=2022-04-01",
            "--body",
            json.dumps({"properties": {**definition, "type": "CustomRole"}}),
        )
        definition_id = role["name"]
    elif (
        role["assignableScopes"] != definition["assignableScopes"]
        or normalized_role_permissions(role["permissions"]) != definition["permissions"]
    ):
        raise RuntimeError(
            "Existing Connected deployment role differs; review before changing grants."
        )
    else:
        definition_id = role["name"]
        if role["roleName"] != ROLE_NAME:
            az(
                "rest",
                "--method",
                "put",
                "--url",
                f"https://management.azure.com{role['id']}?api-version=2022-04-01",
                "--body",
                json.dumps({"properties": {**definition, "type": "CustomRole"}}),
            )
    github = identities["github"]
    credentials = az(
        "identity",
        "federated-credential",
        "list",
        "--resource-group",
        GROUP,
        "--identity-name",
        github["name"],
    )
    subject = oidc["sub_claim_prefix"] + ":environment:connected"
    expected = {
        "issuer": "https://token.actions.githubusercontent.com",
        "subject": subject,
        "audiences": ["api://AzureADTokenExchange"],
    }
    if not credentials:
        az(
            "identity",
            "federated-credential",
            "create",
            "--resource-group",
            GROUP,
            "--identity-name",
            github["name"],
            "--name",
            "github-connected",
            "--issuer",
            expected["issuer"],
            "--subject",
            subject,
            "--audiences",
            "api://AzureADTokenExchange",
        )
    elif len(credentials) != 1 or any(
        credentials[0].get(key) != value for key, value in expected.items()
    ):
        raise RuntimeError("Existing federation differs; do not broaden trust.")
    ensure_role(github["principalId"], definition_id, SCOPE)
    for suffix in IDENTITIES:
        if suffix != "github":
            ensure_role(
                github["principalId"],
                "f1a07417-d97a-45cb-824c-7a7467783830",
                identities[suffix]["id"],
            )
    variables = {
        "AZURE_CLIENT_ID": github["clientId"],
        "AZURE_TENANT_ID": TENANT,
        "AZURE_SUBSCRIPTION_ID": SUBSCRIPTION,
        "AZURE_RESOURCE_GROUP": GROUP,
        "AZURE_LOCATION": LOCATION,
        "AZURE_ENV_NAME": "aurora-connected",
        "AURORA_OWNER": "bikrade",
        "AURORA_MONTHLY_BUDGET_USD": "500",
        "AURORA_DEPLOYMENT_PROFILE": "connected-core",
    }
    for name, value in variables.items():
        command(
            "gh", "variable", "set", name, "--repo", REPO, "--env", ENVIRONMENT, "--body", value
        )
    after = check_live()
    if before != after:
        raise RuntimeError("STOP: Simulation changed during Connected bootstrap.")
    return {
        "group": SCOPE,
        "region": LOCATION,
        "environment": ENVIRONMENT,
        "federation_subject": subject,
        "identities": {
            key: {name: item[name] for name in ("id", "clientId", "principalId")}
            for key, item in identities.items()
        },
        "simulation": after,
        "workload_provisioned": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply-approved-bootstrap", action="store_true")
    parser.add_argument(
        "--sql-poll-read",
        action="store_true",
        help="Plan only the isolated SQL status read grants.",
    )
    args = parser.parse_args()
    if args.sql_poll_read:
        print(json.dumps(reconcile_sql_poll_read(args.apply_approved_bootstrap), indent=2))
        return
    if not args.apply_approved_bootstrap:
        parser.error("Explicit --apply-approved-bootstrap is required. No changes were made.")
    try:
        result = bootstrap()
    finally:
        check_source()
        check_live()
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

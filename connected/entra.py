"""Bootstrap only AURORA's single-tenant SPA/API; never alter tenant policy."""

import argparse
import json
import os
from uuid import NAMESPACE_URL, uuid5

from connected.bootstrap import REPO, TENANT, command

ROLE_VALUES = {
    "Viewer": "Viewer",
    "Operator": "Operator",
    "Manager Approver": "Manager.Approver",
    "Executive Approver": "Executive.Approver",
    "Administrator": "Administrator",
}
SCOPE_ID = str(uuid5(NAMESPACE_URL, "aurora-connected/access_as_user/v1"))


def graph(method: str, path: str, data: object | None = None) -> object:
    args = [
        "az",
        "rest",
        "--method",
        method,
        "--url",
        f"https://graph.microsoft.com/v1.0/{path}",
        "--output",
        "json",
    ]
    if data is not None:
        args += ["--headers", "Content-Type=application/json", "--body", json.dumps(data)]
    return command(*args)


def app(name: str) -> dict[str, str]:
    existing = command("az", "ad", "app", "list", "--display-name", name, "--output", "json")
    matches = [item for item in existing if item["displayName"] == name]
    if len(matches) > 1:
        raise RuntimeError(f"Multiple registrations named {name}; do not guess an identity.")
    if matches:
        if "AURORA-Connected" not in matches[0].get("tags", []):
            raise RuntimeError(f"Registration {name} has not passed ownership checks.")
        return matches[0]
    created = command(
        "az",
        "ad",
        "app",
        "create",
        "--display-name",
        name,
        "--sign-in-audience",
        "AzureADMyOrg",
        "--output",
        "json",
    )
    graph("PATCH", f"applications/{created['id']}", {"tags": ["AURORA-Connected"]})
    return created


def service_principal(app_id: str) -> dict[str, str]:
    records = command(
        "az", "ad", "sp", "list", "--filter", f"appId eq '{app_id}'", "--output", "json"
    )
    if len(records) > 1:
        raise RuntimeError("The application's service principal is ambiguous.")
    principal = (
        records[0]
        if records
        else command("az", "ad", "sp", "create", "--id", app_id, "--output", "json")
    )
    graph("PATCH", f"servicePrincipals/{principal['id']}", {"appRoleAssignmentRequired": True})
    return principal


def bootstrap() -> dict[str, object]:
    account = command("az", "account", "show", "--output", "json")
    if account["tenantId"] != TENANT:
        raise RuntimeError("The signed-in tenant is not the approved AURORA tenant.")
    if not os.environ.get("GH_TOKEN"):
        raise RuntimeError(
            "An authorized GitHub owner credential is required for environment variables."
        )
    api = app("AURORA Connected API")
    spa = app("AURORA Connected SPA")
    roles = [
        {
            "id": str(uuid5(NAMESPACE_URL, f"aurora-connected/role/{value}/v1")),
            "allowedMemberTypes": ["User"],
            "description": f"AURORA synthetic Retail {name} role.",
            "displayName": name,
            "isEnabled": True,
            "value": value,
        }
        for name, value in ROLE_VALUES.items()
    ]
    graph(
        "PATCH",
        f"applications/{api['id']}",
        {
            "identifierUris": [f"api://{api['appId']}"],
            "api": {
                "requestedAccessTokenVersion": 2,
                "oauth2PermissionScopes": [
                    {
                        "id": SCOPE_ID,
                        "value": "access_as_user",
                        "type": "User",
                        "isEnabled": True,
                        "adminConsentDisplayName": "Access AURORA Connected",
                        "adminConsentDescription": "Access synthetic Retail as the signed-in user.",
                        "userConsentDisplayName": "Access AURORA Connected",
                        "userConsentDescription": "Use assigned roles to access synthetic Retail.",
                    }
                ],
            },
            "appRoles": roles,
        },
    )
    graph(
        "PATCH",
        f"applications/{api['id']}",
        {
            "api": {
                "preAuthorizedApplications": [
                    {"appId": spa["appId"], "delegatedPermissionIds": [SCOPE_ID]}
                ]
            }
        },
    )
    graph(
        "PATCH",
        f"applications/{spa['id']}",
        {
            "requiredResourceAccess": [
                {
                    "resourceAppId": api["appId"],
                    "resourceAccess": [{"id": SCOPE_ID, "type": "Scope"}],
                }
            ],
            "isFallbackPublicClient": False,
        },
    )
    api_sp, spa_sp = service_principal(api["appId"]), service_principal(spa["appId"])
    for name, value in {
        "ENTRA_API_APP_ID": api["appId"],
        "ENTRA_SPA_CLIENT_ID": spa["appId"],
    }.items():
        command(
            "gh", "variable", "set", name, "--repo", REPO, "--env", "connected", "--body", value
        )
    return {
        "tenant": TENANT,
        "api": {"object_id": api["id"], "client_id": api["appId"], "principal_id": api_sp["id"]},
        "spa": {"object_id": spa["id"], "client_id": spa["appId"], "principal_id": spa_sp["id"]},
        "scope": f"api://{api['appId']}/access_as_user",
        "redirect_origin": "Not configured until the actual Connected HTTPS origin is verified.",
        "access": "Assignment required; this bootstrap does not assign users or customers.",
        "credentials_created": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply-approved-bootstrap", action="store_true")
    args = parser.parse_args()
    if not args.apply_approved_bootstrap:
        parser.error("Explicit --apply-approved-bootstrap is required.")
    print(json.dumps(bootstrap(), indent=2))


if __name__ == "__main__":
    main()

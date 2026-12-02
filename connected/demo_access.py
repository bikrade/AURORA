"""Enable the verified Connected redirect and two explicitly approved internal test users."""

import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlencode
from uuid import NAMESPACE_URL, UUID, uuid5

from connected.activation import verify_candidate
from connected.bootstrap import SUBSCRIPTION, TENANT, az, command
from connected.entra import SCOPE_ID, graph
from connected.preserve_simulation import check_live, check_source

DEFAULT_ROLE = str(UUID(int=0))


def redirect_uri(origin: str) -> str:
    if not re.fullmatch(
        r"https://ca-aurora-connected-web\.[a-z0-9-]+\.swedencentral\.azurecontainerapps\.io",
        origin,
    ):
        raise ValueError("Only the separately verified Connected HTTPS origin can sign in.")
    return f"{origin}/redirect.html"


def check_test_pair(operator: UUID, approver: UUID) -> None:
    if not operator.int or not approver.int or operator == approver:
        raise ValueError("Use distinct nonzero Entra Member identities for operator and approver.")


def owned_application(app_id: str, display_name: str) -> dict:
    url = str(UUID(app_id))
    registration = command("az", "ad", "app", "show", "--id", url, "--output", "json")
    if (
        registration["appId"] != url
        or registration["displayName"] != display_name
        or registration["signInAudience"] != "AzureADMyOrg"
        or "AURORA-Connected" not in registration.get("tags", [])
    ):
        raise RuntimeError("Refusing to alter an application outside Connected ownership.")
    return registration


def owned_service_principal(registration: dict) -> dict:
    app_id = registration["appId"]
    result = command("az", "ad", "sp", "show", "--id", app_id, "--output", "json")
    if (
        result["appId"] != app_id
        or result["appOwnerOrganizationId"] != TENANT
        or result["appRoleAssignmentRequired"] is not True
        or result["accountEnabled"] is not True
    ):
        raise RuntimeError("The application does not enforce internal assignment in this tenant.")
    return result


def assignments(principal: str, user: UUID) -> set[str]:
    path = f"servicePrincipals/{UUID(principal)}/appRoleAssignedTo?"
    query = urlencode(
        {
            "$select": "principalId,appRoleId,principalType",
            "$filter": f"principalId eq {user}",
        }
    )
    result = graph("GET", path + query)
    if not isinstance(result, dict) or result.get("@odata.nextLink"):
        raise RuntimeError("Unexpected application role assignment result.")
    if any(
        item["principalId"] != str(user) or item["principalType"] != "User"
        for item in result["value"]
    ):
        raise RuntimeError("Expected direct assignments to the exact approved human test user.")
    return {item["appRoleId"] for item in result["value"]}


def configure(candidate: dict, operator: UUID, approver: UUID, apply: bool) -> dict:
    check_test_pair(operator, approver)
    check_source()
    before = check_live()
    account = az("account", "show")
    if account["id"] != SUBSCRIPTION or account["tenantId"] != TENANT:
        raise RuntimeError("Use the approved Azure subscription and tenant administrator session.")
    serving = verify_candidate(candidate)
    uri = redirect_uri(serving["origin"])
    api = owned_application(candidate["audience"], "AURORA Connected API")
    spa = owned_application(candidate["spa"], "AURORA Connected SPA")
    api_sp = owned_service_principal(api)
    spa_sp = owned_service_principal(spa)
    if {
        (item["appId"], tuple(item["delegatedPermissionIds"]))
        for item in api["api"]["preAuthorizedApplications"]
    } != {(spa["appId"], (SCOPE_ID,))}:
        raise RuntimeError("The API must preauthorize only the Connected SPA and delegated scope.")
    old = (spa.get("spa") or {}).get("redirectUris") or []
    if old not in ([], [uri]):
        raise RuntimeError("Existing SPA redirects differ. No redirect or role changes were made.")
    additions: list[dict[str, str]] = []
    for user, value in ((operator, "Operator"), (approver, "Executive.Approver")):
        profile = graph("GET", f"users/{user}?$select=id,userType,accountEnabled")
        if (
            not isinstance(profile, dict)
            or profile.get("id") != str(user)
            or profile.get("userType") != "Member"
            or profile.get("accountEnabled") is not True
        ):
            raise RuntimeError("Only approved enabled internal Member test accounts are allowed.")
        expected = str(uuid5(NAMESPACE_URL, f"aurora-connected/role/{value}/v1"))
        if not any(
            item["id"] == expected
            and item["value"] == value
            and item["allowedMemberTypes"] == ["User"]
            and item["isEnabled"] is True
            for item in api_sp["appRoles"]
        ):
            raise RuntimeError("The expected Connected Entra app role is unavailable.")
        for resource, role in ((api_sp["id"], expected), (spa_sp["id"], DEFAULT_ROLE)):
            active = assignments(resource, user)
            if active - {role}:
                raise RuntimeError(
                    "The approved test account has unexpected direct role assignments."
                )
            if not active:
                additions.append(
                    {
                        "principalId": str(user),
                        "resourceId": resource,
                        "appRoleId": role,
                    }
                )
    if apply:
        try:
            if not old:
                graph("PATCH", f"applications/{UUID(spa['id'])}", {"spa": {"redirectUris": [uri]}})
            for entry in additions:
                entity = UUID(entry["resourceId"])
                graph("POST", f"servicePrincipals/{entity}/appRoleAssignedTo", entry)
        finally:
            if check_live() != before:
                raise RuntimeError(
                    "The public Simulation baseline changed during Connected authorization."
                )
    return {
        "applied": apply,
        "redirect": uri,
        "proposed_direct_assignments": len(additions),
        "customer_access": False,
        "credential_created": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate-receipt", type=Path, required=True)
    parser.add_argument("--operator-object-id", type=UUID, required=True)
    parser.add_argument("--approver-object-id", type=UUID, required=True)
    parser.add_argument("--apply-approved-test-access", action="store_true")
    args = parser.parse_args()
    print(
        json.dumps(
            configure(
                json.loads(args.candidate_receipt.read_text()),
                args.operator_object_id,
                args.approver_object_id,
                args.apply_approved_test_access,
            ),
            indent=2,
        )
    )


if __name__ == "__main__":
    main()

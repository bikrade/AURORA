"""Connected-only GitHub Actions provisioning; no Static Demo write commands."""

import argparse
import json
import os
import re
import subprocess
import time
from pathlib import Path

from connected.bootstrap import GROUP, LOCATION, REPO, SCOPE, SUBSCRIPTION, TAGS, command, gh
from connected.preserve_simulation import ROOT, check_source

FOUNDATION_CHILD_PATHS = (
    r"(Microsoft\.Network/privateDnsZones/privatelink\.database\.windows\.net)"
    r"/virtualNetworkLinks/vnet-aurora-connected-vnetlink",
    r"(Microsoft\.Network/privateEndpoints/pe-aurora-connected-sql)/privateDnsZoneGroups/default",
    r"(Microsoft\.Network/virtualNetworks/vnet-aurora-connected)/subnets/"
    r"(?:container-apps|private-endpoints)",
    r"(Microsoft\.ServiceBus/namespaces/sb-aurora-connected-[a-z0-9]{13})"
    r"/topics/(?:business-events|enterprise-actions|workflow-events)"
    r"(?:/subscriptions/aurora-connected-worker)?",
    r"(Microsoft\.Sql/servers/sql-aurora-connected-[a-z0-9]{13})/auditingSettings/default",
)


def has_owner_review(pr: dict, reviews: list[dict]) -> bool:
    head = pr["head"]["sha"]
    own_pr = pr["user"]["login"] == "bikrade" and pr["merged_by"]["login"] == "bikrade"
    for review in reversed(reviews):
        if review["user"]["login"] != "bikrade":
            continue
        state = review["state"]
        if state in {"CHANGES_REQUESTED", "DISMISSED"}:
            return False
        if state == "APPROVED":
            return review["commit_id"] == head
        if (
            own_pr
            and state == "COMMENTED"
            and review["body"].strip() == (f"Reviewed Connected release source: {head}")
        ):
            return review["commit_id"] == head
    return False


def require_reviewed_source(sha: str) -> None:
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        raise ValueError("A full Connected merge commit SHA is required.")
    prs = gh(f"repos/{REPO}/commits/{sha}/pulls")
    for related in prs:
        pr = gh(f"repos/{REPO}/pulls/{related['number']}")
        if pr.get("merged_at") and pr["base"]["ref"] == "main" and pr["merge_commit_sha"] == sha:
            reviews = gh(f"repos/{REPO}/pulls/{pr['number']}/reviews")
            if has_owner_review(pr, reviews):
                break
    else:
        raise RuntimeError("This exact source needs an actual owner-reviewed, merged PR.")
    runs = gh(f"repos/{REPO}/actions/workflows/connected-ci.yml/runs?head_sha={sha}&status=success")
    if not any(
        run["head_sha"] == sha and run["conclusion"] == "success" for run in runs["workflow_runs"]
    ):
        raise RuntimeError("Connected CI has not passed for the exact deployment commit.")


def require_workflow() -> str:
    if (
        os.environ.get("GITHUB_ACTIONS") != "true"
        or os.environ.get("GITHUB_REPOSITORY") != REPO
        or os.environ.get("GITHUB_REF") != "refs/heads/main"
        or os.environ.get("AZURE_RESOURCE_GROUP") != GROUP
        or os.environ.get("AZURE_LOCATION") != LOCATION
        or os.environ.get("AURORA_DEPLOYMENT_PROFILE") != "connected-core"
        or not os.environ.get("APPROVAL_REFERENCE", "").strip()
    ):
        raise RuntimeError("Provisioning requires the reviewed main-branch Connected workflow.")
    account = command("az", "account", "show", "--output", "json")
    if (
        account["id"] != SUBSCRIPTION
        or account["user"]["type"] != "servicePrincipal"
        or account["user"]["name"].lower() != os.environ["AZURE_CLIENT_ID"].lower()
    ):
        raise RuntimeError("Only the dedicated Connected OIDC identity may deploy workloads.")
    gate = gh(f"repos/{REPO}/environments/connected")
    reviewers = [
        reviewer["reviewer"]["login"]
        for rule in gate["protection_rules"]
        if rule["type"] == "required_reviewers"
        for reviewer in rule["reviewers"]
    ]
    branches = gh(f"repos/{REPO}/environments/connected/deployment-branch-policies")
    if (
        gate.get("can_admins_bypass") is not False
        or reviewers != ["bikrade"]
        or [(item["name"], item["type"]) for item in branches["branch_policies"]]
        != [("main", "branch")]
    ):
        raise RuntimeError("The Connected environment no longer enforces the approved human gate.")
    group = command("az", "group", "show", "--name", GROUP, "--output", "json")
    if group["location"] != LOCATION or any(
        group.get("tags", {}).get(key) != value for key, value in TAGS.items()
    ):
        raise RuntimeError("The deployment target has not passed ownership/isolation checks.")
    check_source()
    sha = os.environ["GITHUB_SHA"]
    require_reviewed_source(sha)
    return sha


def compile_templates(output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    check_source()
    for name in ("foundation", "foundry", "apps", "operations", "budget"):
        subprocess.run(
            [
                "az",
                "bicep",
                "build",
                "--file",
                str(ROOT / f"infra/connected/{name}.bicep"),
                "--outfile",
                str(output / f"{name}.json"),
            ],
            check=True,
            timeout=180,
        )


def owns_foundation_resource(resource_id: str) -> bool:
    resource = command("az", "resource", "show", "--ids", resource_id, "--output", "json")
    if resource["type"].lower() == "microsoft.resources/deployments":
        return True
    tags = resource.get("tags")
    if tags:
        return all(tags.get(key) == value for key, value in TAGS.items())
    provider_scope = SCOPE + "/providers/"
    if not resource_id.lower().startswith(provider_scope.lower()):
        return False
    relative_id = resource_id[len(provider_scope) :]
    for path in FOUNDATION_CHILD_PATHS:
        match = re.fullmatch(path, relative_id, re.IGNORECASE)
        if match:
            parent = command(
                "az", "resource", "show", "--ids", provider_scope + match[1], "--output", "json"
            )
            parent_tags = parent.get("tags") or {}
            return all(parent_tags.get(key) == value for key, value in TAGS.items())
    return False


def check_foundation_changes(changes: list[dict[str, object]]) -> None:
    for change in changes:
        if change["changeType"] == "Delete":
            raise RuntimeError("Connected What-If proposed a deletion; stop for review.")
        if change["changeType"] in {"Ignore", "NoChange"}:
            continue
        resource_id = change["resourceId"]
        if not isinstance(resource_id, str) or not resource_id.lower().startswith(
            SCOPE.lower() + "/"
        ):
            raise RuntimeError(
                "Connected What-If would change a resource outside its isolated group."
            )
        if "/microsoft.authorization/" in resource_id.lower():
            raise RuntimeError(
                "RBAC changes belong to explicit bootstrap, not workload deployment."
            )
        if change["changeType"] == "Modify" and not owns_foundation_resource(resource_id):
            raise RuntimeError(f"Connected What-If would modify an unowned resource: {resource_id}")


def preview(output: Path) -> list[dict[str, object]]:
    require_workflow()
    subprocess.run(
        [
            os.sys.executable,
            str(ROOT / "connected/costs.py"),
            "--assert-ceiling",
            "--require-fresh",
        ],
        check=True,
        timeout=30,
    )
    template = str(output / "foundation.json")
    command(
        "az",
        "deployment",
        "group",
        "validate",
        "--resource-group",
        GROUP,
        "--template-file",
        template,
        "--parameters",
        f"location={LOCATION}",
        "--output",
        "json",
    )
    result = command(
        "az",
        "deployment",
        "group",
        "what-if",
        "--resource-group",
        GROUP,
        "--template-file",
        template,
        "--parameters",
        f"location={LOCATION}",
        "--no-pretty-print",
        "--output",
        "json",
    )
    changes = result["changes"]
    check_foundation_changes(changes)
    (output / "what-if.json").write_text(json.dumps(result, indent=2))
    print(
        json.dumps(
            [{"type": item["changeType"], "resource": item["resourceId"]} for item in changes],
            indent=2,
        )
    )
    return changes


def provision(output: Path) -> None:
    sha = require_workflow()
    name = f"aurora-connected-foundation-{sha[:12]}"
    deployments = command(
        "az", "deployment", "group", "list", "--resource-group", GROUP, "--output", "json"
    )
    running = [
        item
        for item in deployments
        if item["properties"]["provisioningState"] in {"Running", "Accepted", "Creating"}
    ]
    matching = next((item for item in running if item["name"] == name), None)
    if matching is None and running:
        raise RuntimeError("Another deployment is active; do not overlap provisioning.")
    if matching is None:
        preview(output)
        command(
            "az",
            "deployment",
            "group",
            "create",
            "--resource-group",
            GROUP,
            "--name",
            name,
            "--template-file",
            str(output / "foundation.json"),
            "--parameters",
            f"location={LOCATION}",
            "--mode",
            "Incremental",
            "--no-wait",
            "--output",
            "json",
        )
    deadline = time.monotonic() + 2700
    previous_operations: list[dict[str, object]] = []
    while time.monotonic() < deadline:
        deployment = command(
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
        state = deployment["properties"]["provisioningState"]
        print(f"Connected foundation: {state}", flush=True)
        if state == "Succeeded":
            (output / "foundation-receipt.json").write_text(
                json.dumps(
                    {
                        "commit": sha,
                        "deployment_id": deployment["id"],
                        "timestamp": deployment["properties"]["timestamp"],
                        "outputs": deployment["properties"]["outputs"],
                        "approval_reference": os.environ["APPROVAL_REFERENCE"],
                        "profile": "connected-foundation-only",
                        "runtime_verified": False,
                    },
                    indent=2,
                )
            )
            return
        if state in {"Failed", "Canceled"}:
            raise RuntimeError(json.dumps(deployment["properties"].get("error", {"state": state})))
        operations = command(
            "az",
            "deployment",
            "operation",
            "group",
            "list",
            "--resource-group",
            GROUP,
            "--name",
            name,
            "--query",
            "[].{resource:properties.targetResource.id,state:properties.provisioningState,"
            "code:properties.statusCode,message:properties.statusMessage.error.code}",
            "--output",
            "json",
        )
        if operations != previous_operations:
            print(json.dumps(operations), flush=True)
            previous_operations = operations
        if any(item.get("code") in {"Forbidden", "AuthorizationFailed"} for item in operations):
            raise RuntimeError("ARM reported an authorization error. Review the exact operation.")
        time.sleep(30)
    raise TimeoutError(
        "ARM is still active; inspect/resume this exact deployment, do not duplicate it."
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("source-check", "compile", "preflight", "provision"))
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--commit")
    args = parser.parse_args()
    if args.action == "source-check":
        if args.commit is None:
            parser.error("source-check requires --commit.")
        require_reviewed_source(args.commit)
        print(f"Connected merge {args.commit} has exact human review and successful CI.")
        return
    if args.output_dir is None:
        parser.error(f"{args.action} requires --output-dir.")
    if args.action == "compile":
        compile_templates(args.output_dir)
    elif args.action == "preflight":
        preview(args.output_dir)
    else:
        provision(args.output_dir)


if __name__ == "__main__":
    main()

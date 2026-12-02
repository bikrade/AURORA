import hashlib
import json
from io import BytesIO
from pathlib import Path

import pytest

from connected import azure, bootstrap, preserve_simulation
from connected.bootstrap import SCOPE, TAGS


@pytest.mark.parametrize(
    "downloads,expected_count,error",
    [
        ([b"fro", b"frozen"], 2, None),
        ([b"edited", b"frozen"], 1, "content differs"),
        ([b"fro"] * 3, 3, "Could not verify a complete Simulation response"),
    ],
)
def test_simulation_guard_retries_incomplete_downloads_but_not_changed_bytes(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    downloads: list[bytes],
    expected_count: int,
    error: str | None,
) -> None:
    origin = "https://simulation.example.invalid"
    asset = b"frozen"
    baseline = tmp_path / "baseline.json"
    baseline.write_text(
        json.dumps(
            {
                "browser_baseline": {"origin": origin},
                "public_sha256": {"/asset.js": hashlib.sha256(asset).hexdigest()},
            }
        )
    )
    attempts: list[str] = []
    bodies = iter(downloads)

    class Response(BytesIO):
        def __init__(self, url: str, body: bytes, length: int) -> None:
            super().__init__(body)
            self.url = url
            self.headers = {"Content-Length": str(length)}

        def geturl(self) -> str:
            return self.url

    def open_url(url: str, *, timeout: int) -> Response:
        if url == f"{origin}/healthz":
            body = b'{"status":"ok","component":"frontend"}'
            return Response(url, body, len(body))
        attempts.append(url)
        return Response(url, next(bodies), len(asset))

    monkeypatch.setattr(preserve_simulation, "BASELINE", baseline)
    monkeypatch.setattr(preserve_simulation, "urlopen", open_url)
    if error:
        with pytest.raises(RuntimeError, match=error):
            preserve_simulation.check_public()
    else:
        assert preserve_simulation.check_public() == {
            "origin": origin,
            "public_content": "matches",
        }
    assert attempts == [f"{origin}/asset.js"] * expected_count


def test_review_must_be_human_and_bound_to_the_exact_head() -> None:
    sha = "a" * 40
    pr = {"head": {"sha": sha}, "user": {"login": "bikrade"}, "merged_by": {"login": "bikrade"}}
    review = {
        "state": "COMMENTED",
        "user": {"login": "bikrade"},
        "commit_id": sha,
        "body": f"Reviewed Connected release source: {sha}",
    }
    assert azure.has_owner_review(pr, [review])
    assert not azure.has_owner_review(pr, [{**review, "commit_id": "b" * 40}])
    assert not azure.has_owner_review(pr, [{**review, "user": {"login": "github-actions[bot]"}}])
    assert not azure.has_owner_review(pr, [review, {**review, "state": "CHANGES_REQUESTED"}])
    assert not azure.has_owner_review({**pr, "merged_by": {"login": "another-user"}}, [review])
    assert not azure.has_owner_review(pr, [{**review, "body": "Looks good."}])


@pytest.mark.parametrize(
    "reviewed,ci_sha,expected_error",
    [
        (False, "b" * 40, "owner-reviewed"),
        (True, "c" * 40, "exact deployment commit"),
        (True, "b" * 40, None),
    ],
)
def test_source_check_runs_without_azure_before_requesting_human_approval(
    monkeypatch: pytest.MonkeyPatch,
    reviewed: bool,
    ci_sha: str,
    expected_error: str | None,
) -> None:
    head, merge = "a" * 40, "b" * 40
    requested: list[str] = []
    pr = {
        "number": 5,
        "merged_at": "2026-12-02T12:00:00Z",
        "merge_commit_sha": merge,
        "head": {"sha": head},
        "base": {"ref": "main"},
        "user": {"login": "bikrade"},
        "merged_by": {"login": "bikrade"},
    }

    def gh(path: str) -> object:
        requested.append(path)
        if path.endswith(f"commits/{merge}/pulls"):
            return [{"number": 5}]
        if path.endswith("/pulls/5"):
            return pr
        if path.endswith("/pulls/5/reviews"):
            return (
                [
                    {
                        "state": "COMMENTED",
                        "user": {"login": "bikrade"},
                        "commit_id": head,
                        "body": f"Reviewed Connected release source: {head}",
                    }
                ]
                if reviewed
                else []
            )
        assert path.endswith(f"head_sha={merge}&status=success")
        return {"workflow_runs": [{"head_sha": ci_sha, "conclusion": "success"}]}

    monkeypatch.setattr(azure, "gh", gh)
    monkeypatch.setattr(azure, "command", lambda *args: pytest.fail("Touched Azure"))
    if expected_error:
        with pytest.raises(RuntimeError, match=expected_error):
            azure.require_reviewed_source(merge)
    else:
        azure.require_reviewed_source(merge)
    assert any("actions/workflows" in path for path in requested) is reviewed


def test_workload_provisioning_refuses_local_execution_before_any_cloud_call(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)
    monkeypatch.setattr(azure, "command", lambda *args: pytest.fail("A local write reached Azure."))
    with pytest.raises(RuntimeError, match="reviewed main-branch Connected workflow"):
        azure.provision(tmp_path)


@pytest.mark.parametrize(
    "change",
    [
        {"changeType": "Delete", "resourceId": SCOPE + "/providers/Microsoft.Sql/servers/test"},
        {
            "changeType": "Modify",
            "resourceId": SCOPE.replace("rg-aurora-connected", "rg-aurora-dev")
            + "/providers/Microsoft.App/containerApps/ca-aurora-static",
        },
        {
            "changeType": "Create",
            "resourceId": SCOPE + "/providers/Microsoft.Authorization/roleAssignments/unsafe",
        },
    ],
)
def test_what_if_refuses_deletion_simulation_writes_or_rbac_changes(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, change: dict[str, str]
) -> None:
    monkeypatch.setattr(azure, "require_workflow", lambda: "a" * 40)
    monkeypatch.setattr(azure.subprocess, "run", lambda *args, **kwargs: None)
    calls: list[tuple[str, ...]] = []

    def command(*args: str) -> object:
        calls.append(args)
        if "validate" in args:
            return {}
        if "what-if" in args:
            return {"changes": [change]}
        pytest.fail("Rejected What-If reached an unexpected Azure operation.")

    monkeypatch.setattr(azure, "command", command)
    with pytest.raises(RuntimeError):
        azure.preview(tmp_path)
    assert not (tmp_path / "what-if.json").exists()
    assert all("create" not in args for args in calls)


@pytest.mark.parametrize(
    "topic,child_tags,parent_tags,allowed",
    [
        ("business-events", None, TAGS, True),
        ("business-events", None, None, False),
        ("business-events", {"Mode": "Simulation"}, TAGS, False),
        ("unrelated-topic", None, TAGS, False),
    ],
)
def test_partial_foundation_recovery_checks_exact_tagless_child_and_owned_parent(
    monkeypatch: pytest.MonkeyPatch,
    topic: str,
    child_tags: dict[str, str] | None,
    parent_tags: dict[str, str] | None,
    allowed: bool,
) -> None:
    parent = f"{SCOPE}/providers/Microsoft.ServiceBus/namespaces/sb-aurora-connected-rifj6xd53bvtc"
    child = f"{parent}/topics/{topic}/subscriptions/aurora-connected-worker"

    def command(*args: str) -> object:
        assert args[:4] == ("az", "resource", "show", "--ids")
        if args[4] == child:
            return {
                "type": "Microsoft.ServiceBus/namespaces/topics/subscriptions",
                "tags": child_tags,
            }
        assert args[4] == parent and topic == "business-events" and not child_tags
        return {"type": "Microsoft.ServiceBus/namespaces", "tags": parent_tags}

    monkeypatch.setattr(azure, "command", command)
    changes: list[dict[str, object]] = [{"changeType": "Modify", "resourceId": child}]
    if allowed:
        azure.check_foundation_changes(changes)
    else:
        with pytest.raises(RuntimeError, match="unowned"):
            azure.check_foundation_changes(changes)


@pytest.mark.parametrize(
    "apply,drift,already_present",
    [(False, False, 0), (True, False, 0), (True, False, 1), (True, False, 2), (True, True, 1)],
)
def test_sql_polling_migration_only_updates_the_exact_existing_role(
    monkeypatch: pytest.MonkeyPatch, apply: bool, drift: bool, already_present: int
) -> None:
    old_role = bootstrap.deployer_role_definition()
    missing = list(bootstrap.SQL_POLL_READS[already_present:])
    for action in missing:
        old_role["permissions"][0]["actions"].remove(action)
    old_permissions = old_role["permissions"]
    if drift:
        old_permissions[0]["actions"].append("Microsoft.Authorization/roleAssignments/write")
    writes: list[dict] = []

    def az(*args: str) -> object:
        if args == ("account", "show"):
            return {"id": bootstrap.SUBSCRIPTION, "tenantId": bootstrap.TENANT}
        if args == ("group", "show", "--name", bootstrap.GROUP):
            return {"id": SCOPE, "location": bootstrap.LOCATION, "tags": TAGS}
        if args[:3] == ("role", "definition", "list"):
            return [
                {
                    **old_role,
                    "name": bootstrap.ROLE_ID,
                    "roleType": "CustomRole",
                    "permissions": [
                        {**old_permissions[0], "condition": None, "conditionVersion": None}
                    ],
                }
            ]
        assert args[:3] == ("rest", "--method", "put") and apply and not drift
        assert args[4].endswith(f"/roleDefinitions/{bootstrap.ROLE_ID}?api-version=2022-04-01")
        properties = json.loads(args[6])["properties"]
        writes.append(properties)
        return {"properties": properties}

    monkeypatch.setattr(bootstrap, "az", az)
    monkeypatch.setattr(bootstrap, "check_source", lambda: None)
    monkeypatch.setattr(bootstrap, "check_live", lambda: {"revision": "unchanged"})
    if drift:
        with pytest.raises(RuntimeError, match="role has drifted"):
            bootstrap.reconcile_sql_poll_read(apply)
        assert writes == []
        return
    result = bootstrap.reconcile_sql_poll_read(apply)
    assert result["updated"] == bool(apply and missing)
    assert result["missing"] == ([] if apply else missing)
    if apply and missing:
        (actual,) = writes
        assert actual["assignableScopes"] == [SCOPE]
        added = set(actual["permissions"][0]["actions"]) - set(old_permissions[0]["actions"])
        assert added == set(missing)
        for action in missing:
            actual["permissions"][0]["actions"].remove(action)
        assert actual["permissions"] == old_permissions
    else:
        assert not writes

from pathlib import Path

import pytest

from connected import azure
from connected.bootstrap import SCOPE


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

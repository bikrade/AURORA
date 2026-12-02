import json
from pathlib import Path
from uuid import uuid4

import pytest

from connected import restart_check


def replica(process: str) -> list[dict]:
    return [
        {
            "name": "same-replica",
            "properties": {
                "runningState": "Running",
                "containers": [
                    {
                        "name": "worker",
                        "containerId": process,
                        "ready": True,
                        "runningState": "Running",
                        "restartCount": 0,
                    }
                ],
            },
        }
    ]


@pytest.mark.parametrize("sql_can_pause", [True, False])
def test_only_the_exact_connected_worker_restarts_after_the_sql_fence(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    sql_can_pause: bool,
) -> None:
    serving = {
        "commit": "a" * 40,
        "origin": "https://owned-connected.example",
        "images": {"api": "connected-image"},
        "serving_revisions": {"worker": "ca-aurora-connected-worker--verified"},
    }
    actions: list[str] = []
    gate = "open"
    monkeypatch.setenv("GITHUB_RUN_ID", "246")
    monkeypatch.setenv("GITHUB_RUN_ATTEMPT", "1")
    monkeypatch.setattr(restart_check, "require_workflow", lambda: "b" * 40)
    monkeypatch.setattr(restart_check, "check_public", lambda: None)
    monkeypatch.setattr(restart_check, "load_candidate", lambda *_: {})
    monkeypatch.setattr(restart_check, "verify_candidate", lambda _: serving)
    monkeypatch.setattr(
        restart_check, "same_origin_json", lambda *_: {"schema_version": 1, "admission": gate}
    )

    def job(_image, params, _output):
        nonlocal gate
        if params[0] == "--pause-for-restart":
            actions.append("pause")
            if not sql_can_pause:
                raise RuntimeError("The SQL fence refused the restart.")
            gate = "paused"
            return "pause-job"
        assert params[0] == "--reopen-after-restart"
        assert gate == "paused" and actions[-1] == "restart"
        actions.append("reopen")
        gate = "open"
        return "reopen-job"

    def azure(*args):
        assert args[args.index("--resource-group") + 1] == "rg-aurora-connected"
        assert args[args.index("--name") + 1] == "ca-aurora-connected-worker"
        assert args[args.index("--revision") + 1] == "ca-aurora-connected-worker--verified"
        if args[:4] == ("az", "containerapp", "replica", "list"):
            return replica("test-new-process" if "restart" in actions else "test-old-process")
        assert args[:4] == ("az", "containerapp", "revision", "restart")
        assert gate == "paused"
        actions.append("restart")
        return None

    monkeypatch.setattr(restart_check, "run_evidence_job", job)
    monkeypatch.setattr(restart_check, "command", azure)
    incident, approval = uuid4(), uuid4()
    expected_artifact = tmp_path / "restart-verified.json"
    if not sql_can_pause:
        with pytest.raises(RuntimeError, match="SQL fence refused"):
            restart_check.exercise("1234", "candidate", incident, approval, tmp_path)
        assert actions == ["pause"] and not expected_artifact.exists()
        return
    restart_check.exercise("1234", "candidate", incident, approval, tmp_path)
    assert actions == ["pause", "restart", "reopen"]
    receipt = json.loads(expected_artifact.read_text())
    assert receipt["target"]["incident_id"] == str(incident)
    assert receipt["target"]["approval_id"] == str(approval)
    assert receipt["previous_process"] != receipt["replacement_process"]
    assert receipt["purchase_or_receipt_proven"] is False

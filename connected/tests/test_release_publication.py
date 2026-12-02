import json
from pathlib import Path

import pytest

from connected import publish_release

SHA = "a" * 40
RUN_ID = "44555"


@pytest.mark.parametrize(
    "run_changes,missing_job,error",
    [
        ({"conclusion": "failure"}, None, "successful protected"),
        ({"head_branch": "feat/release"}, None, "successful protected"),
        ({}, "smoke-candidate", "browser and Simulation preservation"),
        ({}, "simulation-after", "browser and Simulation preservation"),
    ],
)
def test_unverified_runs_are_refused_before_download_or_sql(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    run_changes: dict,
    missing_job: str | None,
    error: str,
) -> None:
    def github(path: str) -> dict:
        if path.endswith(f"runs/{RUN_ID}"):
            return {
                "workflow_id": 88,
                "head_branch": "main",
                "event": "workflow_dispatch",
                "status": "completed",
                "conclusion": "success",
                "head_sha": SHA,
                "run_attempt": 1,
                **run_changes,
            }
        if path.endswith("connected-candidate.yml"):
            return {"id": 88}
        return {
            "jobs": [
                {"name": name, "conclusion": "success"}
                for name in (
                    "simulation-before",
                    "candidate",
                    "smoke-candidate",
                    "simulation-after",
                )
                if name != missing_job
            ]
        }

    monkeypatch.setattr(publish_release, "gh", github)
    monkeypatch.setattr(
        publish_release.subprocess, "run", lambda *args, **kwargs: pytest.fail("downloaded")
    )
    with pytest.raises(RuntimeError, match=error):
        publish_release.load_candidate(RUN_ID, tmp_path)


def test_artifact_must_match_the_successful_run_attempt(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    def github(path: str) -> dict:
        if path.endswith(f"runs/{RUN_ID}"):
            return {
                "workflow_id": 88,
                "head_branch": "main",
                "event": "workflow_dispatch",
                "status": "completed",
                "conclusion": "success",
                "head_sha": SHA,
                "run_attempt": 2,
            }
        if path.endswith("connected-candidate.yml"):
            return {"id": 88}
        return {
            "jobs": [
                {"name": name, "conclusion": "success"}
                for name in (
                    "simulation-before",
                    "candidate",
                    "smoke-candidate",
                    "simulation-after",
                )
            ]
        }

    monkeypatch.setattr(publish_release, "gh", github)
    monkeypatch.setattr(publish_release.subprocess, "run", lambda *args, **kwargs: None)
    artifact = tmp_path / "candidate.json"
    bad = {"commit": SHA, "build_id": f"gha-{RUN_ID}-1", "source_ref": "refs/heads/main"}
    artifact.write_text(json.dumps(bad))
    with pytest.raises(RuntimeError, match="artifact provenance"):
        publish_release.load_candidate(RUN_ID, tmp_path)
    good = {**bad, "build_id": f"gha-{RUN_ID}-2"}
    artifact.write_text(json.dumps(good))
    assert publish_release.load_candidate(RUN_ID, tmp_path) == good


def test_rollback_uses_the_old_build_but_its_own_run_id_and_revision(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setattr(
        publish_release,
        "successful_run",
        lambda *args: {"head_sha": SHA, "run_attempt": 2},
    )
    monkeypatch.setattr(publish_release.subprocess, "run", lambda *args, **kwargs: None)
    artifact = tmp_path / "candidate.json"
    prior = {
        "commit": "b" * 40,
        "build_id": "gha-20-1",
        "source_ref": "refs/heads/main",
        "rollback_workflow_commit": SHA,
        "activation_run": f"{RUN_ID}-2",
        "revision_suffix": f"rb{RUN_ID}-2",
    }
    artifact.write_text(json.dumps(prior))
    assert publish_release.load_candidate(RUN_ID, tmp_path, "rollback") == prior
    artifact.write_text(json.dumps({**prior, "revision_suffix": f"rb{RUN_ID}-1"}))
    with pytest.raises(RuntimeError, match="artifact provenance"):
        publish_release.load_candidate(RUN_ID, tmp_path, "rollback")

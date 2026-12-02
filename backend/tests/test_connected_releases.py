from datetime import UTC, datetime, timedelta

import pytest
from aurora.connected.releases import ReleaseRecord, history, record_verified_release
from pydantic import ValidationError
from sqlalchemy.orm import Session


def release(number: int, *, build: int | None = None) -> ReleaseRecord:
    return ReleaseRecord(
        id=f"{number}-1",
        version=f"2.1.{number}",
        source_ref="refs/heads/main",
        commit=f"{number:040x}",
        build_id=f"gha-{build or number}-1",
        frontend_revision=f"ca-aurora-connected-web--release-{number}",
        images={
            name: f"acrauroraconnected.azurecr.io/aurora-connected-{name}@sha256:{number:064x}"
            for name in ("frontend", "api", "worker")
        },
        deployed_at=datetime(2026, 12, 1, tzinfo=UTC) + timedelta(minutes=number),
        verified_at=datetime(2026, 12, 1, tzinfo=UTC) + timedelta(minutes=number, seconds=30),
        run_id=str(number),
        summary=f"Verified test-only release {number}.",
    )


def test_rollback_marks_the_serving_artifact_not_the_newest_release(db: Session) -> None:
    for number in range(1, 13):
        record_verified_release(db, release(number))
    result = history(db, "gha-1-1", "ca-aurora-connected-web--release-1")
    assert result.current is not None and result.current.version == "2.1.1"
    assert result.releases[0].version == "2.1.12"
    assert result.releases[-1].id == result.current.id
    assert (
        history(db, "gha-1-1", "ca-aurora-connected-web--not-the-serving-revision").current is None
    )


def test_release_records_are_idempotent_immutable_and_sanitized(db: Session) -> None:
    original = release(1)
    record_verified_release(db, original)
    record_verified_release(db, original)
    with pytest.raises(ValueError, match="immutable"):
        record_verified_release(db, original.model_copy(update={"summary": "Different payload."}))
    sanitized = ReleaseRecord.model_validate(
        {**original.model_dump(), "summary": "<b>Fixed approvals</b>\n and receipts.\x00"}
    )
    assert sanitized.summary == "Fixed approvals and receipts."


def test_history_rejects_nonimmutable_artifacts_or_unverified_timestamps() -> None:
    original = release(1)
    for values in (
        {"images": {"frontend": "example.azurecr.io/aurora-connected-frontend:main"}},
        {"verified_at": original.deployed_at - timedelta(seconds=1)},
        {"commit": "main"},
    ):
        with pytest.raises(ValidationError):
            ReleaseRecord.model_validate({**original.model_dump(), **values})

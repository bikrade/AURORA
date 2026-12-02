from datetime import timedelta

import pytest
from aurora import models as m
from aurora.config import settings
from aurora.connected.events import (
    CONSUMER,
    MAX_ATTEMPTS,
    PoisonDelivery,
    claim_outbox,
    consume,
    envelope_for,
    settle_outbox,
)
from aurora.connected.models import ConsumerReceipt, OutboxDelivery
from aurora.security import Principal
from aurora.services import activate, decide, execute, propose
from fastapi import HTTPException
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session, sessionmaker


def event(db: Session) -> m.OutboxEvent:
    incident = activate(db, m.new_id(), Principal("operator", "Operator"))
    record = db.scalar(select(m.OutboxEvent).where(m.OutboxEvent.incident_id == incident.id))
    assert record is not None
    record.source = "aurora.connected"
    db.commit()
    return record


def test_outbox_resumes_the_same_event_after_crash_and_excludes_a_live_claim(
    db: Session, db_engine: Engine
) -> None:
    record = event(db)
    sessions = sessionmaker(db_engine, expire_on_commit=False)
    first = claim_outbox(sessions)
    assert first is not None and str(first[0].id) == record.id
    assert claim_outbox(sessions) is None
    delivery = db.get(OutboxDelivery, record.id)
    assert delivery is not None
    delivery.lease_until = m.utcnow() - timedelta(seconds=1)
    db.commit()
    retry = claim_outbox(sessions)
    assert retry is not None and retry[0] == first[0] and retry[1] != first[1]
    settle_outbox(sessions, *retry)
    assert claim_outbox(sessions) is None
    db.expire_all()
    assert db.get(m.OutboxEvent, record.id).published_at is not None


def test_publication_failures_have_bounded_retries_and_observable_quarantine(
    db: Session, db_engine: Engine
) -> None:
    record = event(db)
    sessions = sessionmaker(db_engine, expire_on_commit=False)
    for _ in range(MAX_ATTEMPTS):
        claimed = claim_outbox(sessions)
        assert claimed is not None
        settle_outbox(sessions, *claimed, error_code="TestOnlyDependencyFailure")
        db.expire_all()
        db.get(OutboxDelivery, record.id).available_at = m.utcnow() - timedelta(seconds=1)
        db.commit()
    assert claim_outbox(sessions) is None
    db.expire_all()
    delivery = db.get(OutboxDelivery, record.id)
    assert delivery is not None and delivery.dead_lettered_at is not None
    assert delivery.attempts == MAX_ATTEMPTS
    assert db.get(m.OutboxEvent, record.id).published_at is None


def test_duplicate_broker_events_are_acknowledged_without_repeating_delivery(
    db: Session, db_engine: Engine
) -> None:
    envelope = envelope_for(event(db))
    calls: list[str] = []
    sessions = sessionmaker(db_engine, expire_on_commit=False)
    assert consume(sessions, envelope, lambda item: calls.append(str(item.id)))
    assert not consume(sessions, envelope, lambda item: calls.append(str(item.id)))
    assert calls == [str(envelope.id)]
    receipt = db.get(ConsumerReceipt, (CONSUMER, str(envelope.id)))
    assert receipt is not None and receipt.completed_at is not None
    changed = envelope.model_copy(update={"payload": {"incident_id": m.new_id()}})
    with pytest.raises(PoisonDelivery):
        consume(sessions, changed, lambda _: pytest.fail("Tampered event reached the scheduler."))


def test_crash_after_purchase_before_ack_still_reserves_budget_and_purchases_once(
    db: Session, db_engine: Engine
) -> None:
    record = event(db)
    operator = Principal("operator", "Operator")
    proposal = propose(db, record.incident_id, 1, 1, operator)
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval is not None
    decide(
        db, approval.id, "APPROVED", approval.digest, Principal("executive", "Executive Approver")
    )
    sessions = sessionmaker(db_engine, expire_on_commit=False)
    calls = 0

    def deliver(_: object) -> None:
        nonlocal calls
        with sessions() as session:
            execute(session, proposal.id, operator)
        calls += 1
        if calls == 1:
            raise OSError(
                "Test-only crash after committed purchase, before consumer acknowledgment."
            )

    with pytest.raises(OSError):
        consume(sessions, envelope_for(record), deliver)
    assert consume(sessions, envelope_for(record), deliver)
    db.expire_all()
    assert calls == 2
    assert (
        db.scalar(
            select(func.count())
            .select_from(m.PurchaseOrder)
            .where(m.PurchaseOrder.proposal_id == proposal.id)
        )
        == 1
    )
    assert db.get(m.Budget, 1).reserved_cents == proposal.total_cents


@pytest.mark.parametrize("change", ["policy", "autonomy"])
def test_connected_approval_cannot_survive_a_policy_or_autonomy_change(
    db: Session, change: str
) -> None:
    record = event(db)
    workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == record.incident_id))
    assert workflow is not None
    workflow.execution_mode = "connected"
    db.commit()
    proposal = propose(db, record.incident_id, 1, 1, Principal("operator", "Operator"))
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval is not None
    decide(
        db, approval.id, "APPROVED", approval.digest, Principal("executive", "Executive Approver")
    )
    if change == "policy":
        db.get(m.Policy, 1).description = "Changed policy requires a new bound approval."
    else:
        workflow.autonomy_level = 2
    db.commit()
    with pytest.raises(HTTPException, match="Policy or autonomy changed"):
        execute(db, proposal.id, Principal("operator", "Operator"))
    db.rollback()
    assert db.get(m.Budget, 1).reserved_cents == 0


def test_cloud_events_require_uuid_keys_and_reject_changed_idempotent_parameters(
    db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings(), "environment", "azure")
    operator = Principal("operator", "Operator")
    with pytest.raises(HTTPException) as invalid:
        activate(db, "not-a-uuid", operator)
    assert invalid.value.status_code == 422
    assert db.scalar(select(func.count()).select_from(m.BusinessEvent)) == 0
    key = m.new_id()
    original = activate(db, key, operator, autonomy_level=1)
    assert activate(db, key, operator, autonomy_level=1).id == original.id
    with pytest.raises(HTTPException) as changed:
        activate(db, key, operator, autonomy_level=4)
    assert changed.value.status_code == 409
    assert db.scalar(select(func.count()).select_from(m.Incident)) == 1


def test_cloud_api_timestamps_are_utc_without_changing_database_comparisons(
    db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    from aurora.services import record_dict

    record = event(db)
    before = record.created_at
    monkeypatch.setattr(settings(), "environment", "azure")
    serialized = record_dict(record)
    assert serialized["created_at"].utcoffset() == timedelta(0)
    assert record.created_at == before and record.created_at.tzinfo is None

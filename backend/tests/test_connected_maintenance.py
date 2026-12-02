from uuid import UUID

import pytest
from aurora import models as m
from aurora.agents.contracts import ROLES
from aurora.config import settings
from aurora.connected.acceptance import RestartTarget, set_maintenance
from aurora.connected.admission import require_admission
from aurora.connected.events import CONSUMER, envelope_for
from aurora.connected.models import ConsumerReceipt, RuntimeGate
from aurora.security import Principal
from aurora.services import activate, propose
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session


def test_rollback_gate_rejects_pending_work_and_does_not_leave_writes_paused(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings(), "environment", "azure")
    db.add(RuntimeGate(id=1))
    db.commit()
    activate(db, m.new_id(), Principal("test-operator", "Operator"), autonomy_level=3)
    with pytest.raises(RuntimeError, match="drain or reconcile"):
        set_maintenance(db, "rb98765-1", freeze=True)
    db.rollback()
    require_admission(db)
    assert db.get(RuntimeGate, 1).operation is None


def test_only_same_rollback_reopens_admission_and_local_rehearsal_is_unaffected(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db.add(RuntimeGate(id=1))
    db.commit()
    monkeypatch.setattr(settings(), "environment", "azure")
    assert set_maintenance(db, "rb111-1", freeze=True)["admission"] == "paused"
    with pytest.raises(HTTPException) as paused:
        require_admission(db)
    assert paused.value.status_code == 503
    with pytest.raises(RuntimeError, match="same observed rollback"):
        set_maintenance(db, "rb222-1", freeze=False)
    db.rollback()
    monkeypatch.setattr(settings(), "environment", "local")
    require_admission(db)
    monkeypatch.setattr(settings(), "environment", "azure")
    assert set_maintenance(db, "rb111-1", freeze=False)["admission"] == "open"
    require_admission(db)


@pytest.fixture
def ready_restart_target(db: Session, monkeypatch: pytest.MonkeyPatch) -> RestartTarget:
    monkeypatch.setattr(settings(), "environment", "azure")
    db.add(RuntimeGate(id=1))
    operator = Principal("test-operator", "Operator")
    incident = activate(db, m.new_id(), operator, autonomy_level=3)
    proposal = propose(db, incident.id, 1, 1, operator)
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval is not None
    commit = "b" * 40
    db.add_all(
        m.AgentExecution(
            incident_id=incident.id,
            agent_id=role,
            model="aurora-connected-reasoning",
            status="COMPLETED",
            result={
                "hosted_release": {"commit": commit},
                "telemetry": {"response_id": "test-only"},
            },
        )
        for role in ROLES
    )
    for event in db.scalars(select(m.OutboxEvent).where(m.OutboxEvent.incident_id == incident.id)):
        event.published_at = m.utcnow()
        db.add(
            ConsumerReceipt(
                consumer=CONSUMER,
                event_id=event.id,
                content_hash=envelope_for(event).content_hash,
                completed_at=m.utcnow(),
            )
        )
    db.commit()
    return RestartTarget(
        incident_id=UUID(incident.id), approval_id=UUID(approval.id), commit=commit
    )


def test_restart_reopens_only_for_the_same_unchanged_pending_approval(
    db: Session,
    ready_restart_target: RestartTarget,
) -> None:
    target = ready_restart_target
    assert set_maintenance(db, "rs246-1", freeze=True, restart=target)["admission"] == "paused"
    gate = db.get(RuntimeGate, 1)
    assert gate is not None and gate.operation is not None and gate.operation.startswith("rs246-1:")
    with pytest.raises(HTTPException, match="paused for a protected release operation"):
        require_admission(db)
    db.rollback()
    assert set_maintenance(db, "rs246-1", freeze=False, restart=target)["admission"] == "open"
    require_admission(db)


def test_changed_checkpoint_cannot_reopen_after_restart(
    db: Session,
    ready_restart_target: RestartTarget,
) -> None:
    target = ready_restart_target
    set_maintenance(db, "rs246-1", freeze=True, restart=target)
    workflow = db.scalar(
        select(m.Workflow).where(m.Workflow.incident_id == str(target.incident_id))
    )
    assert workflow is not None
    workflow.version += 1
    db.commit()
    with pytest.raises(RuntimeError, match="approval checkpoint changed"):
        set_maintenance(db, "rs246-1", freeze=False, restart=target)
    db.rollback()
    with pytest.raises(HTTPException, match="paused for a protected release operation"):
        require_admission(db)


def test_restart_refuses_to_interrupt_another_incident(
    db: Session,
    ready_restart_target: RestartTarget,
) -> None:
    activate(db, m.new_id(), Principal("other-operator", "Operator"), autonomy_level=3)
    with pytest.raises(RuntimeError, match="drain or reconcile all other"):
        set_maintenance(db, "rs246-1", freeze=True, restart=ready_restart_target)
    db.rollback()
    require_admission(db)

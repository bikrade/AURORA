from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from aurora import models as m
from aurora.agents.contracts import ROLES
from aurora.config import settings
from aurora.connected.acceptance import AcceptanceInput, incident_evidence, verify_and_record
from aurora.connected.events import CONSUMER, envelope_for
from aurora.connected.models import ConsumerReceipt, VerifiedRelease
from aurora.connected.releases import ReleaseActivation
from aurora.security import Principal
from aurora.services import activate, decide, execute, propose, receive
from sqlalchemy import select
from sqlalchemy.orm import Session


def test_release_cannot_publish_incidents_from_before_its_azure_activation(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings(), "environment", "azure")
    operator = Principal("test-operator", "Operator")
    approved = activate(db, m.new_id(), operator, autonomy_level=3)
    rejected = activate(db, m.new_id(), operator, autonomy_level=3)
    activation = ReleaseActivation(
        id="400-1",
        build_id="gha-400-1",
        commit="a" * 40,
        version="2.1.0",
        source_ref="refs/heads/main",
        frontend_revision="ca-aurora-connected-web--r400-1",
        images={
            name: f"acrauroraconnected.azurecr.io/aurora-connected-{name}@sha256:{'a' * 64}"
            for name in ("frontend", "api", "worker")
        },
        deployed_at=rejected.created_at.replace(tzinfo=UTC) + timedelta(seconds=1),
        run_id="400",
        summary="Test-only activation.",
    )
    with pytest.raises(RuntimeError, match="must occur after"):
        verify_and_record(
            db,
            AcceptanceInput(
                approved_incident=UUID(approved.id),
                rejected_incident=UUID(rejected.id),
                commit=activation.commit,
            ),
            activation,
            datetime.now(UTC),
        )
    assert db.get(VerifiedRelease, activation.id) is None


def test_acceptance_rejects_double_reservation_and_missing_delivery(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings(), "environment", "azure")
    operator = Principal("test-operator", "Operator")
    commit = "a" * 40
    incident = activate(db, m.new_id(), operator, autonomy_level=3)
    for role in ROLES:
        evidence = m.new_id()
        db.add(
            m.ToolExecution(
                id=evidence,
                incident_id=incident.id,
                agent_id=role,
                name="test-only",
                evidence={"operation": "read"},
            )
        )
        db.add(
            m.AgentExecution(
                incident_id=incident.id,
                agent_id=role,
                model="aurora-connected-reasoning",
                status="COMPLETED",
                result={
                    "incident_id": incident.id,
                    "agent_id": role,
                    "evidence": [evidence],
                    "telemetry": {"response_id": "test-only"},
                    "hosted_release": {"commit": commit},
                },
            )
        )
    db.commit()
    proposal = propose(db, incident.id, 1, 1, operator)
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval is not None
    decide(
        db,
        approval.id,
        "APPROVED",
        approval.digest,
        Principal("test-approver", "Executive Approver"),
    )
    order = execute(db, proposal.id, operator)
    assert execute(db, proposal.id, operator).id == order.id
    receive(db, incident.id, operator)
    with pytest.raises(RuntimeError, match="required events were consumed"):
        incident_evidence(db, incident.id, commit, approved=True)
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
    assert incident_evidence(db, incident.id, commit, approved=True)["orders"] == 1
    budget = db.get(m.Budget, 1)
    assert budget is not None
    budget.reserved_cents += proposal.total_cents
    db.commit()
    with pytest.raises(RuntimeError, match="committed reservation"):
        incident_evidence(db, incident.id, commit, approved=True)

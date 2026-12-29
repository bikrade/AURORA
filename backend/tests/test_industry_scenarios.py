"""Connected domain services must reach the frozen Simulation's recorded outcomes."""

import hashlib
from pathlib import Path
from uuid import uuid4

import pytest
from aurora import models as m
from aurora.config import settings
from aurora.connected.acceptance import check_quiescence
from aurora.connected.events import CONSUMER
from aurora.connected.models import ConsumerReceipt
from aurora.connected.workflow import (
    WORKER,
    check_failure_injection,
    mark_failure,
    open_scenario,
)
from aurora.industries import catalog, industry
from aurora.security import Principal
from aurora.services import (
    activate,
    analysis,
    decide,
    execute,
    open_runs,
    propose,
    receive,
    shortfalls,
)
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

CASES = [(i, s) for i, item in catalog.industries.items() for s in item.scenarios]
OPERATOR = Principal("demo-operator", "Operator")


@pytest.fixture(autouse=True)
def connected(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    if "db" in request.fixturenames:
        # The engine must be created before the runtime is switched to Azure semantics.
        request.getfixturevalue("db")
    monkeypatch.setattr(settings(), "environment", "azure")


def start(
    db: Session, industry_id: str, scenario_id: str, level: int, **options: bool
) -> m.Incident:
    incident = activate(
        db,
        str(uuid4()),
        OPERATOR,
        autonomy_level=level,
        industry_id=industry_id,
        scenario_id=scenario_id,
        **options,
    )
    open_scenario(incident.id, sessions=lambda: Session(db.get_bind()))
    db.expire_all()
    return incident


def test_catalog_matches_frozen_simulation_sources() -> None:
    root = Path(__file__).resolve().parents[2]
    for path, digest in catalog.sha256.items():
        assert hashlib.sha256((root / path).read_bytes()).hexdigest() == digest, path


@pytest.mark.parametrize("level", [1, 2, 3, 4])
@pytest.mark.parametrize(("industry_id", "scenario_id"), CASES)
def test_connected_outcome_matches_simulation(
    db: Session, industry_id: str, scenario_id: str, level: int
) -> None:
    expected = industry(industry_id).scenarios[scenario_id].expected
    incident = start(db, industry_id, scenario_id, level, reset_baseline=True)
    result = analysis(db, incident)
    assert result["at_risk_cents"] == expected["at_risk_cents"]
    budget_id = industry(industry_id).budget_id
    if level == 1:
        assert result["options"] == []
    else:
        assert [
            {key: option[key] for key in expected["options"][0]} for option in result["options"]
        ] == expected["options"]
    recommended = next(
        (o for o in result["options"] if o["quote_id"] == result["recommended_quote_id"]), None
    )
    if level >= 2:
        assert recommended and recommended["supplier_id"] == expected["recommended_supplier_id"]
        assert recommended["quantity"] == expected["quantity"]
    outcome = expected["outcomes"][f"L{level}"]
    if level < 3:
        quote_id = db.scalar(
            select(m.Quote.id).where(m.Quote.product_id == incident.product_id).limit(1)
        )
        assert quote_id
        with pytest.raises(HTTPException) as refused:
            propose(db, incident.id, quote_id, budget_id, OPERATOR)
        assert refused.value.status_code == 409
        return
    proposal = propose(db, incident.id, result["recommended_quote_id"], budget_id, WORKER)
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    if outcome["status"] == "AWAITING_APPROVAL":
        assert proposal.status == "AWAITING_APPROVAL"
        assert proposal.total_cents == outcome["total_cents"]
        assert approval and approval.required_role == outcome["required_role"]
        approver = Principal("demo-approver", "Executive Approver")
        decide(db, approval.id, "APPROVED", approval.digest, approver)
        execute(db, proposal.id, WORKER)
        receive(db, incident.id, OPERATOR)
        db.expire_all()
        assert incident.status == "RESOLVED"
        assert not any(units for _, units in shortfalls(db, incident))
    elif outcome["status"] == "MONITORING":
        assert proposal.status == "APPROVED" and approval is None
        assert execute(db, proposal.id, WORKER).total_cents == outcome["total_cents"]
        db.refresh(incident)
        assert incident.status == "MONITORING"
    else:
        assert outcome["status"] == "LIMIT_BLOCKED"
        assert proposal.status == "DENIED" and approval is None


def test_open_run_blocks_duplicates_and_baseline_restores_readings(db: Session) -> None:
    incident = start(db, "banking", "supplier-disruption", 3, reset_baseline=True)
    with pytest.raises(HTTPException) as duplicate:
        start(db, "banking", "supplier-disruption", 3, reset_baseline=True)
    assert duplicate.value.status_code == 409
    selected = industry("banking").scenarios["supplier-disruption"]
    proposal = propose(
        db,
        incident.id,
        analysis(db, incident)["recommended_quote_id"],
        industry("banking").budget_id,
        WORKER,
    )
    assert proposal.status == "AWAITING_APPROVAL"
    reading = db.scalars(
        select(m.Inventory).where(m.Inventory.product_id == selected.product.id)
    ).first()
    assert reading
    original, reading.quantity = reading.quantity, 0
    budget = db.get(m.Budget, industry("banking").budget_id)
    assert budget
    budget.reserved_cents = 100
    db.commit()
    incident.status = "REJECTED"
    db.commit()
    assert open_runs(db, "banking") == []
    start(db, "banking", "supplier-disruption", 3, reset_baseline=True)
    db.refresh(reading)
    db.refresh(budget)
    # Reservations that back recorded orders survive; the allocation is replenished.
    assert reading.quantity == original and budget.reserved_cents == 100
    assert budget.allocated_cents - budget.reserved_cents == 20000000


def test_receipt_covers_each_site_and_stale_quotes_cannot_buy_again(db: Session) -> None:
    first = start(db, "banking", "supplier-disruption", 3, reset_baseline=True)
    budget_id = industry("banking").budget_id
    quote_id = analysis(db, first)["recommended_quote_id"]
    proposal = propose(db, first.id, quote_id, budget_id, WORKER)
    approver = Principal("demo-approver", "Executive Approver")
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval
    decide(db, approval.id, "APPROVED", approval.digest, approver)
    execute(db, proposal.id, WORKER)
    receive(db, first.id, OPERATOR)
    db.expire_all()
    assert not any(units for _, units in shortfalls(db, first))

    second = start(db, "banking", "supplier-disruption", 3)
    stale = propose(db, second.id, quote_id, budget_id, WORKER)
    assert stale.status == "DENIED"


def test_failed_run_cancels_its_pending_approval(db: Session) -> None:
    incident = start(db, "telco", "demand-surge", 3, reset_baseline=True)
    proposal = propose(
        db,
        incident.id,
        analysis(db, incident)["recommended_quote_id"],
        industry("telco").budget_id,
        WORKER,
    )
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval
    mark_failure(incident.id, "HumanApprovalTimeout", sessions=lambda: Session(db.get_bind()))
    db.expire_all()
    assert approval.status == "CANCELLED"
    with pytest.raises(HTTPException) as refused:
        decide(
            db,
            approval.id,
            "APPROVED",
            approval.digest,
            Principal("demo-approver", "Executive Approver"),
        )
    assert refused.value.status_code == 409


def test_pending_restore_and_changed_replay_are_refused(db: Session) -> None:
    event_id = str(uuid4())
    activate(
        db,
        event_id,
        OPERATOR,
        industry_id="retail",
        scenario_id="demand-surge",
        reset_baseline=True,
    )
    with pytest.raises(HTTPException) as overlapping:
        activate(db, str(uuid4()), OPERATOR, industry_id="retail", scenario_id="demand-surge")
    assert overlapping.value.status_code == 409
    with pytest.raises(HTTPException) as replay:
        activate(db, event_id, OPERATOR, industry_id="retail", scenario_id="demand-surge")
    assert replay.value.status_code == 409


def test_failed_run_without_pending_order_does_not_block_release_maintenance(
    db: Session,
) -> None:
    incident = start(db, "telco", "demand-surge", 3, inject_failure=True)
    mark_failure(incident.id, "InjectedDemoToolFailure", sessions=lambda: Session(db.get_bind()))
    for event in db.scalars(select(m.OutboxEvent)):
        db.add(
            ConsumerReceipt(
                event_id=event.id, consumer=CONSUMER, content_hash="0" * 64, completed_at=m.utcnow()
            )
        )
    db.commit()
    assert check_quiescence(db) == {"open_workflows": 0, "unhandled_events": 0}


def test_injected_failure_stops_only_the_supply_chain_role(db: Session) -> None:
    incident = start(db, "telco", "demand-surge", 3, inject_failure=True)

    def sessions() -> Session:
        return Session(db.get_bind())

    check_failure_injection(incident.id, "finance", sessions=sessions)
    with pytest.raises(RuntimeError, match="InjectedDemoToolFailure"):
        check_failure_injection(incident.id, "supply-chain", sessions=sessions)
    assert db.scalar(
        select(m.AuditLog.id).where(
            m.AuditLog.incident_id == incident.id, m.AuditLog.kind == "error"
        )
    )

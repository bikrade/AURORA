from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from aurora import models as m
from aurora.security import Principal
from aurora.services import activate, decide, evaluate, execute, propose, receive
from fastapi import HTTPException
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

ADMIN = Principal("test-admin", "Administrator")
EXEC = Principal("executive", "Executive Approver")
VIEWER = Principal("viewer", "Viewer")


def awaiting(db: Session) -> tuple[m.Incident, m.Proposal, m.Approval]:
    incident = activate(db, m.new_id(), ADMIN)
    proposal = propose(db, incident.id, 1, 1, ADMIN)
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval is not None
    return incident, proposal, approval


def test_approval_execution_and_goods_receipt_are_exactly_once(db: Session) -> None:
    incident, proposal, approval = awaiting(db)
    initial_stock = db.scalar(select(func.sum(m.Inventory.quantity))) or 0
    with pytest.raises(HTTPException):
        execute(db, proposal.id, ADMIN)
    db.rollback()
    decide(db, approval.id, "APPROVED", approval.digest, EXEC)
    with pytest.raises(HTTPException) as replay:
        decide(db, approval.id, "APPROVED", approval.digest, EXEC)
    assert replay.value.status_code == 409
    db.rollback()
    order = execute(db, proposal.id, ADMIN)
    assert execute(db, proposal.id, ADMIN).id == order.id
    assert db.get(m.Budget, 1).reserved_cents == 4200000
    assert db.scalar(select(func.sum(m.Inventory.quantity))) == initial_stock
    db.close()
    with Session(db.bind, expire_on_commit=False) as resumed:
        assert resumed.get(m.Incident, incident.id).status == "MONITORING"
        receive(resumed, incident.id, ADMIN)
        receive(resumed, incident.id, ADMIN)
        assert resumed.get(m.Incident, incident.id).status == "RESOLVED"
        assert resumed.scalar(select(func.sum(m.Inventory.quantity))) == initial_stock + 1100
        assert resumed.scalar(select(func.count()).select_from(m.ExecutedAction)) == 1


def test_viewer_and_manager_cannot_approve_executive_purchase(db: Session) -> None:
    _, _, approval = awaiting(db)
    for actor in [VIEWER, Principal("manager", "Manager Approver")]:
        with pytest.raises(HTTPException) as error:
            decide(db, approval.id, "APPROVED", approval.digest, actor)
        assert error.value.status_code == 403


@pytest.mark.parametrize("tamper", ["amount", "digest", "expired"])
def test_modified_or_expired_approval_cannot_execute(db: Session, tamper: str) -> None:
    _, proposal, approval = awaiting(db)
    decide(db, approval.id, "APPROVED", approval.digest, EXEC)
    if tamper == "amount":
        proposal.total_cents += 100
    elif tamper == "digest":
        approval.digest = "0" * 64
    else:
        approval.expires_at = m.utcnow() - timedelta(seconds=1)
    db.commit()
    with pytest.raises(HTTPException) as error:
        execute(db, proposal.id, ADMIN)
    assert error.value.status_code == 409
    assert db.get(m.Budget, 1).reserved_cents == 0
    assert db.scalar(select(func.count()).select_from(m.ExecutedAction)) == 0


def test_restricted_supplier_is_denied_even_with_cheap_quote(db: Session) -> None:
    incident = activate(db, m.new_id(), ADMIN)
    proposal = propose(db, incident.id, 4, 1, ADMIN)
    assert proposal.status == "DENIED"
    assert incident.status == "REJECTED"
    assert db.scalar(select(func.count()).select_from(m.Approval)) == 0
    with pytest.raises(HTTPException):
        execute(db, proposal.id, ADMIN)


@pytest.mark.parametrize(
    "amount,role",
    [
        (500000, None),
        (500001, "Manager Approver"),
        (2500000, "Manager Approver"),
        (2500001, "Executive Approver"),
    ],
)
def test_policy_threshold_boundaries(db: Session, amount: int, role: str | None) -> None:
    quote = db.get(m.Quote, 1)
    quote.total_cents = amount
    db.commit()
    incident = activate(db, m.new_id(), ADMIN)
    proposal = propose(db, incident.id, 1, 1, ADMIN)
    result = evaluate(db, proposal)
    assert result.required_role == role
    if role is None:
        execute(db, proposal.id, ADMIN)
        assert incident.status == "MONITORING"


@pytest.mark.parametrize("change", ["budget", "supplier", "contract"])
def test_execution_revalidates_current_business_state(db: Session, change: str) -> None:
    _, proposal, approval = awaiting(db)
    decide(db, approval.id, "APPROVED", approval.digest, EXEC)
    if change == "budget":
        db.get(m.Budget, 1).allocated_cents = 1
    elif change == "supplier":
        db.get(m.Supplier, 2).restricted = True
    else:
        db.get(m.SupplierContract, 2).valid_until = m.utcnow() - timedelta(days=1)
    db.commit()
    with pytest.raises(HTTPException):
        execute(db, proposal.id, ADMIN)
    assert db.get(m.Budget, 1).reserved_cents == 0


def test_rejection_prevents_execution(db: Session) -> None:
    incident, proposal, approval = awaiting(db)
    decide(db, approval.id, "REJECTED", approval.digest, EXEC)
    assert incident.status == "REJECTED"
    with pytest.raises(HTTPException):
        execute(db, proposal.id, ADMIN)


def test_concurrent_execution_cannot_double_reserve(db: Session, db_engine: Engine) -> None:
    _, proposal, approval = awaiting(db)
    decide(db, approval.id, "APPROVED", approval.digest, EXEC)
    proposal_id = proposal.id
    barrier = Barrier(2)

    def purchase() -> str:
        with Session(db_engine) as session:
            barrier.wait(timeout=10)
            try:
                return execute(session, proposal_id, ADMIN).id
            except HTTPException as error:
                assert error.status_code == 409
                session.rollback()
                return execute(session, proposal_id, ADMIN).id

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: purchase(), range(2)))
    assert results[0] == results[1]
    db.expire_all()
    assert db.get(m.Budget, 1).reserved_cents == 4200000
    assert db.scalar(select(func.count()).select_from(m.ExecutedAction)) == 1

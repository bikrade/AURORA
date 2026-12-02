import asyncio
from collections.abc import Callable
from uuid import UUID, uuid4

import pytest
from agent_framework import AgentResponse
from aurora import models as m
from aurora.agents.contracts import RoleReport
from aurora.agents.inference import RoleAgent
from aurora.agents.runtime import run_role
from aurora.agents.tools import role_tools
from aurora.config import settings
from aurora.security import Principal
from aurora.services import activate, decide, execute, propose
from fastapi import HTTPException
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

OPERATOR = Principal("operator", "Operator")
APPROVER = Principal("executive", "Executive Approver")


def connected(db: Session, level: int = 3) -> m.Incident:
    incident = activate(db, m.new_id(), OPERATOR, autonomy_level=level)
    workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident.id))
    assert workflow is not None
    workflow.execution_mode = "connected"
    db.commit()
    return incident


@pytest.mark.parametrize("level", [1, 2])
def test_observe_and_recommend_cannot_create_executable_proposals(db: Session, level: int) -> None:
    incident = connected(db, level)
    with pytest.raises(HTTPException) as error:
        propose(db, incident.id, 1, 1, OPERATOR)
    assert error.value.status_code == 409
    assert db.scalar(select(func.count()).select_from(m.Proposal)) == 0
    assert db.get(m.Budget, 1).reserved_cents == 0


def test_connected_l3_requires_human_approval_even_for_small_purchase(db: Session) -> None:
    incident = connected(db)
    db.get(m.Quote, 1).total_cents = 240000
    db.commit()
    proposal = propose(db, incident.id, 1, 1, OPERATOR)
    assert proposal.status == "AWAITING_APPROVAL"
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    assert approval is not None and approval.required_role == "Manager Approver"
    with pytest.raises(HTTPException):
        execute(db, proposal.id, OPERATOR)
    db.rollback()
    decide(db, approval.id, "APPROVED", approval.digest, APPROVER)
    assert execute(db, proposal.id, OPERATOR).status == "ORDERED"


@pytest.mark.parametrize("amount,allowed", [(500000, True), (500001, False)])
def test_connected_l4_does_not_escalate_above_autonomous_limit(
    db: Session, amount: int, allowed: bool
) -> None:
    incident = connected(db, 4)
    db.get(m.Quote, 1).total_cents = amount
    db.commit()
    proposal = propose(db, incident.id, 1, 1, OPERATOR)
    assert proposal.status == ("APPROVED" if allowed else "DENIED")
    assert db.scalar(select(func.count()).select_from(m.Approval)) == 0
    if allowed:
        execute(db, proposal.id, OPERATOR)
        assert db.get(m.Budget, 1).reserved_cents == amount
    else:
        with pytest.raises(HTTPException):
            execute(db, proposal.id, OPERATOR)
        assert db.get(m.Budget, 1).reserved_cents == 0


def session_provider(engine: Engine) -> Callable[[], Session]:
    return lambda: Session(engine, expire_on_commit=False)


def report(evidence: str) -> RoleReport:
    return RoleReport(
        findings=["Test-only model response grounded in the recorded tool."],
        evidence=[UUID(evidence)],
        recommendations=["Review the deterministic financial comparison."],
        risks=[],
        next_actions=[],
    )


def test_role_tools_record_real_read_evidence_without_financial_writes(
    db: Session, db_engine: Engine
) -> None:
    incident = connected(db)
    tools = role_tools("chief-operating", incident.id, session_provider(db_engine))
    evidence = asyncio.run(tools[0].invoke(arguments={}, skip_parsing=True))
    db.expire_all()
    recorded = db.get(m.ToolExecution, evidence["evidence_id"])
    assert recorded is not None and recorded.agent_id == "chief-operating"
    assert recorded.evidence["operation"] == "read"
    assert recorded.evidence["data"]["incident"]["id"] == incident.id
    assert isinstance(recorded.evidence["data"]["incident"]["created_at"], str)
    assert db.scalar(select(func.count()).select_from(m.Proposal)) == 0
    assert db.get(m.Budget, 1).reserved_cents == 0


def test_completed_role_resumes_without_another_model_call(
    db: Session, db_engine: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    incident = connected(db)
    sessions = session_provider(db_engine)
    monkeypatch.setattr(
        settings(), "foundry_project_endpoint", "https://example.invalid/api/projects/test"
    )
    monkeypatch.setattr(settings(), "foundry_model", "test-only-model")
    calls = 0

    async def fake_model(_: RoleAgent, __: str) -> AgentResponse[RoleReport]:
        nonlocal calls
        calls += 1
        evidence = await role_tools("finance", incident.id, sessions)[0].invoke(
            arguments={}, skip_parsing=True
        )
        return AgentResponse(
            value=report(evidence["evidence_id"]),
            response_id="test-only-response",
            usage_details={"input_token_count": 10, "output_token_count": 20},
        )

    first = asyncio.run(run_role(incident.id, "finance", sessions=sessions, model_call=fake_model))
    resumed = asyncio.run(
        run_role(incident.id, "finance", sessions=sessions, model_call=fake_model)
    )
    assert first == resumed and calls == 1
    assert first["telemetry"]["usage"]["input_token_count"] == 10
    db.expire_all()
    execution = db.scalar(
        select(m.AgentExecution).where(m.AgentExecution.incident_id == incident.id)
    )
    assert execution is not None and execution.status == "COMPLETED"
    assert execution.attempts == 1
    assert db.get(m.Budget, 1).reserved_cents == 0


@pytest.mark.parametrize("failure", ["fabricated-evidence", "timeout"])
def test_failed_inference_does_not_generate_a_substitute_or_purchase(
    db: Session, db_engine: Engine, monkeypatch: pytest.MonkeyPatch, failure: str
) -> None:
    incident = connected(db)
    monkeypatch.setattr(
        settings(), "foundry_project_endpoint", "https://example.invalid/api/projects/test"
    )
    monkeypatch.setattr(settings(), "foundry_model", "test-only-model")

    async def fake_model(_: RoleAgent, __: str) -> AgentResponse[RoleReport]:
        if failure == "timeout":
            raise TimeoutError("test-only model timeout")
        return AgentResponse(value=report(str(uuid4())), response_id="test-only-invalid-response")

    for _ in range(2):
        with pytest.raises(HTTPException) as error:
            asyncio.run(
                run_role(
                    incident.id,
                    "finance",
                    sessions=session_provider(db_engine),
                    model_call=fake_model,
                )
            )
        assert error.value.status_code == 503
    with pytest.raises(HTTPException) as exhausted:
        asyncio.run(
            run_role(
                incident.id,
                "finance",
                sessions=session_provider(db_engine),
                model_call=fake_model,
            )
        )
    assert exhausted.value.status_code == 409
    db.expire_all()
    execution = db.scalar(
        select(m.AgentExecution).where(m.AgentExecution.incident_id == incident.id)
    )
    assert execution is not None and execution.status == "FAILED" and execution.attempts == 2
    assert "findings" not in execution.result
    assert db.scalar(select(func.count()).select_from(m.Proposal)) == 0
    assert db.get(m.Budget, 1).reserved_cents == 0

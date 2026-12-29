from collections.abc import Callable, Generator
from datetime import timedelta
from typing import Any, Literal
from uuid import UUID

from durabletask import task
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from aurora import models as m
from aurora.agents.contracts import ROLES
from aurora.connected.events import Sessions
from aurora.db import SessionFactory
from aurora.industries import industry
from aurora.security import Principal
from aurora.services import (
    apply_scenario_baseline,
    audit,
    execute,
    get,
    propose,
    shortfalls,
    state,
)

WORKER = Principal("aurora-connected-worker", "Operator", kind="workload")


class ActivityResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    state: Literal[
        "READY",
        "OBSERVATION_ONLY",
        "ADVICE_ONLY",
        "DENIED",
        "REJECTED",
        "AWAITING_APPROVAL",
        "APPROVED",
        "EXECUTED",
        "MONITORING",
        "FAILED",
        "RESOLVED",
    ]
    proposal_id: UUID | None = None
    order_id: UUID | None = None
    code: str | None = None


def activity_result(value: object) -> dict[str, Any]:
    return ActivityResult.model_validate(value).model_dump(mode="json", exclude_none=True)


def instance_id(incident_id: str) -> str:
    return f"aurora-{UUID(incident_id)}"


def open_scenario(incident_id: str, *, sessions: Sessions = SessionFactory) -> dict[str, Any]:
    with sessions() as db:
        incident = get(db, m.Incident, incident_id)
        workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
        if workflow is None or workflow.execution_mode != "connected":
            raise ValueError("A durable run requires a persisted Connected workflow.")
        if incident.status == "DETECTED":
            if workflow.reset_baseline:
                apply_scenario_baseline(db, incident)
            state(db, incident, "ASSESSING")
            db.commit()
    return {"state": "READY"}


def check_failure_injection(
    incident_id: str, role: str, *, sessions: Sessions = SessionFactory
) -> None:
    """A presenter-chosen failure that exercises the real retry and dead-end path."""
    if role != "supply-chain":
        return
    with sessions() as db:
        workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
        if workflow is None or not workflow.inject_failure:
            return
        audit(db, incident_id, WORKER.id, "error", "Injected demo tool failure: inventory read.")
        db.commit()
    raise RuntimeError("InjectedDemoToolFailure")


def prepare_action(incident_id: str, *, sessions: Sessions = SessionFactory) -> dict[str, Any]:
    with sessions() as db:
        incident = get(db, m.Incident, incident_id)
        workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
        if workflow is None or workflow.execution_mode != "connected":
            raise ValueError("A durable run requires a persisted Connected workflow.")
        reports = list(
            db.scalars(select(m.AgentExecution).where(m.AgentExecution.incident_id == incident_id))
        )
        if {report.agent_id for report in reports if report.status == "COMPLETED"} != set(ROLES):
            raise ValueError("All four actual role reports are required before action planning.")
        if any(not report.result.get("telemetry", {}).get("response_id") for report in reports):
            raise ValueError("A role report is missing its recorded inference response ID.")
        if workflow.autonomy_level < 3:
            if workflow.state != "MONITORING":
                incident.summary = (
                    "L1 observation complete; no recommendation or executable proposal."
                    if workflow.autonomy_level == 1
                    else "L2 advice recorded; no executable proposal, reservation or purchase."
                )
                state(db, incident, "MONITORING")
                audit(db, incident_id, WORKER.id, "system", incident.summary)
                db.commit()
            return {"state": "OBSERVATION_ONLY" if workflow.autonomy_level == 1 else "ADVICE_ONLY"}
        existing = db.scalar(select(m.Proposal).where(m.Proposal.incident_id == incident_id))
        if existing is not None:
            return {"state": existing.status, "proposal_id": existing.id}
        if not any(units for _, units in shortfalls(db, incident)):
            incident.summary = "Current readings cover demand; no purchase was proposed."
            state(db, incident, "REJECTED")
            audit(db, incident_id, WORKER.id, "system", incident.summary)
            db.commit()
            return {"state": "DENIED"}
        chief = next(report for report in reports if report.agent_id == "chief-operating")
        quote_id = chief.result.get("quote_id")
        if type(quote_id) is not int or quote_id <= 0:
            raise ValueError("The supervisor did not return an exact proposed quote ID.")
        proposed = propose(
            db,
            incident_id,
            quote_id,
            industry(incident.industry_id).budget_id,
            WORKER,
            origin="agent",
        )
        return {"state": proposed.status, "proposal_id": proposed.id}


def execute_action(incident_id: str, *, sessions: Sessions = SessionFactory) -> dict[str, Any]:
    with sessions() as db:
        proposal = db.scalar(select(m.Proposal).where(m.Proposal.incident_id == incident_id))
        if proposal is None:
            raise ValueError("The persisted proposal is missing.")
        if proposal.status in {"REJECTED", "DENIED"}:
            return {"state": proposal.status}
        # This shared service alone authorizes the write, including approval expiry,
        # exact parameters, current policy, atomic reservation and purchase idempotency.
        order = execute(db, proposal.id, WORKER)
        return {"state": "MONITORING", "order_id": order.id}


def verify_receipt(incident_id: str, *, sessions: Sessions = SessionFactory) -> dict[str, Any]:
    with sessions() as db:
        incident = get(db, m.Incident, incident_id)
        order = db.scalar(
            select(m.PurchaseOrder)
            .join(m.Proposal, m.PurchaseOrder.proposal_id == m.Proposal.id)
            .where(m.Proposal.incident_id == incident_id)
        )
        if order is None or order.status != "RECEIVED" or incident.status != "RESOLVED":
            raise ValueError("Receipt and recovery have not been committed in authoritative SQL.")
        return {"state": "RESOLVED", "order_id": order.id}


def mark_failure(
    incident_id: str, code: str, *, sessions: Sessions = SessionFactory
) -> dict[str, str]:
    with sessions() as db:
        incident = get(db, m.Incident, incident_id)
        if incident.status not in {"RESOLVED", "REJECTED", "CANCELLED"}:
            state(db, incident, "FAILED")
            # A decision must not revive a run whose orchestration has ended.
            for proposal in db.scalars(
                select(m.Proposal).where(m.Proposal.incident_id == incident_id)
            ):
                approval = db.scalar(
                    select(m.Approval).where(
                        m.Approval.proposal_id == proposal.id, m.Approval.status == "PENDING"
                    )
                )
                if approval is not None:
                    approval.status = proposal.status = "CANCELLED"
            audit(db, incident_id, WORKER.id, "error", code)
            db.commit()
    return {"state": "FAILED", "code": code}


def _scenario_steps(
    ctx: task.OrchestrationContext, incident_id: str
) -> Generator[task.Task[Any], Any, dict[str, Any]]:
    retry = task.RetryPolicy(
        first_retry_interval=timedelta(seconds=30),
        max_number_of_attempts=2,
        backoff_coefficient=2,
        retry_timeout=timedelta(minutes=5),
    )
    yield ctx.call_activity("start_case", input=incident_id, retry_policy=retry)
    for role in ROLES:
        yield ctx.call_activity(
            "assess_role",
            input={"incident_id": incident_id, "role": role},
            retry_policy=retry,
        )
    action = activity_result(
        (yield ctx.call_activity("plan_action", input=incident_id, retry_policy=retry))
    )
    if action["state"] in {"OBSERVATION_ONLY", "ADVICE_ONLY", "DENIED", "REJECTED"}:
        return action
    if action["state"] == "AWAITING_APPROVAL":
        approval = ctx.wait_for_external_event("approval")
        deadline = ctx.create_timer(ctx.current_utc_datetime + timedelta(minutes=30))
        completed = yield task.when_any([approval, deadline])
        if completed == deadline:
            return activity_result(
                (
                    yield ctx.call_activity(
                        "fail_workflow",
                        input={"incident_id": incident_id, "code": "HumanApprovalTimeout"},
                    )
                )
            )
        deadline.cancel()
    result = activity_result(
        (yield ctx.call_activity("commit_action", input=incident_id, retry_policy=retry))
    )
    if result["state"] != "MONITORING":
        return result
    receipt = ctx.wait_for_external_event("receipt")
    deadline = ctx.create_timer(ctx.current_utc_datetime + timedelta(hours=24))
    completed = yield task.when_any([receipt, deadline])
    if completed == deadline:
        return activity_result(
            (
                yield ctx.call_activity(
                    "fail_workflow",
                    input={"incident_id": incident_id, "code": "GoodsReceiptTimeout"},
                )
            )
        )
    deadline.cancel()
    return activity_result(
        (yield ctx.call_activity("check_receipt", input=incident_id, retry_policy=retry))
    )


def scenario_workflow(
    ctx: task.OrchestrationContext, incident_id: str
) -> Generator[task.Task[Any], Any, dict[str, Any]]:
    try:
        return (yield from _scenario_steps(ctx, incident_id))
    except task.TaskFailedError:
        return activity_result(
            (
                yield ctx.call_activity(
                    "fail_workflow",
                    input={"incident_id": incident_id, "code": "DurableActivityRetriesExhausted"},
                )
            )
        )


def guarded_activity(activity: Callable[[], dict[str, Any]], incident_id: str) -> dict[str, Any]:
    try:
        return activity()
    except HTTPException as error:
        if error.status_code in {403, 404, 409, 422}:
            return mark_failure(incident_id, f"DeterministicExecutionRefused:{error.status_code}")
        raise

import argparse
import json
import os
from datetime import UTC, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import BigInteger, cast, func, select
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.agents.contracts import ROLES
from aurora.config import settings
from aurora.connected.events import CONSUMER
from aurora.connected.models import ConsumerReceipt, VerifiedRelease
from aurora.connected.releases import ReleaseActivation, ReleaseRecord, record_verified_release
from aurora.db import SessionFactory, validate_azure_sql_url
from aurora.services import proposal_digest


class AcceptanceInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    approved_incident: UUID
    rejected_incident: UUID
    commit: str = Field(pattern=r"^[a-f0-9]{40}$")


def require(condition: bool, detail: str) -> None:
    if not condition:
        raise RuntimeError(f"Connected acceptance failed: {detail}")


def incident_evidence(
    db: Session, incident_id: str, commit: str, *, approved: bool
) -> dict[str, object]:
    incident = db.get(m.Incident, incident_id)
    if incident is None:
        raise RuntimeError("The submitted acceptance incident does not exist in this database.")
    workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
    require(
        workflow is not None
        and workflow.execution_mode == "connected"
        and workflow.autonomy_level == 3,
        "the test incident is not an authoritative L3 Connected run",
    )
    expected_state = "RESOLVED" if approved else "REJECTED"
    require(
        incident.status == expected_state
        and workflow is not None
        and workflow.state == expected_state,
        f"the incident and SQL workflow did not reach {expected_state}",
    )
    executions = list(
        db.scalars(
            select(m.AgentExecution).where(
                m.AgentExecution.incident_id == incident_id, m.AgentExecution.status == "COMPLETED"
            )
        )
    )
    require(
        {item.agent_id for item in executions} == set(ROLES), "four completed roles are required"
    )
    for execution in executions:
        role = execution.agent_id
        result = execution.result
        telemetry = result.get("telemetry", {})
        response_id = telemetry.get("response_id")
        require(
            execution.model == "aurora-connected-reasoning"
            and result.get("hosted_release", {}).get("commit") == commit
            and result.get("agent_id") == role
            and result.get("incident_id") == incident_id
            and isinstance(response_id, str)
            and bool(response_id.strip()),
            f"{role} has no recorded inference tied to this release",
        )
        tools = set(
            db.scalars(
                select(m.ToolExecution.id).where(
                    m.ToolExecution.incident_id == incident_id, m.ToolExecution.agent_id == role
                )
            )
        )
        evidence = result.get("evidence", [])
        require(
            bool(evidence) and set(evidence).issubset(tools), f"{role} tool evidence is missing"
        )

    proposal = db.scalar(select(m.Proposal).where(m.Proposal.incident_id == incident_id))
    if proposal is None:
        raise RuntimeError("There is no persisted proposal for the L3 acceptance incident.")
    approval = db.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
    require(
        approval is not None
        and approval.status == ("APPROVED" if approved else "REJECTED")
        and approval.digest == proposal.digest == proposal_digest(proposal)
        and bool(proposal.policy_digest)
        and bool(approval.decided_by)
        and approval.decided_at is not None
        and approval.decided_at < approval.expires_at,
        "the human decision did not match the live proposal and approval tuple",
    )
    orders = list(
        db.scalars(select(m.PurchaseOrder).where(m.PurchaseOrder.proposal_id == proposal.id))
    )
    actions = list(
        db.scalars(select(m.ExecutedAction).where(m.ExecutedAction.proposal_id == proposal.id))
    )
    if approved:
        require(
            len(orders) == 1 and len(actions) == 1, "there is not exactly one completed purchase"
        )
        order, action = orders[0], actions[0]
        require(
            order.id == action.order_id
            and order.supplier_id == proposal.supplier_id
            and order.total_cents == proposal.total_cents
            and order.status == "RECEIVED"
            and order.received_at is not None,
            "recorded receipt or purchase did not match the approved transaction",
        )
        item = db.scalar(select(m.OrderItem).where(m.OrderItem.order_id == order.id))
        require(
            item is not None
            and item.product_id == proposal.product_id
            and item.quantity == proposal.quantity,
            "order product and quantity did not match the approved transaction",
        )
        budget = db.get(m.Budget, proposal.budget_id)
        impact = db.scalar(select(m.Impact).where(m.Impact.incident_id == incident_id))
        accounted = db.execute(
            select(func.coalesce(func.sum(cast(m.PurchaseOrder.total_cents, BigInteger)), 0))
            .join(m.Proposal, m.PurchaseOrder.proposal_id == m.Proposal.id)
            .join(m.ExecutedAction, m.ExecutedAction.order_id == m.PurchaseOrder.id)
            .where(m.Proposal.budget_id == proposal.budget_id)
        ).scalar_one()
        require(
            budget is not None
            and proposal.total_cents <= budget.reserved_cents <= budget.allocated_cents
            and budget.reserved_cents == accounted
            and impact is not None
            and impact.simulated_recovered_units == proposal.quantity,
            "committed reservation or recovery is absent",
        )
    else:
        require(not orders and not actions, "a rejected proposal created a purchase")
    kinds = {"IncidentCreated", "ApprovalRequested", "ActionProposed"}
    kinds |= (
        {"ApprovalGranted", "PurchaseOrderCreated", "GoodsReceived", "IncidentResolved"}
        if approved
        else {"ApprovalRejected"}
    )
    delivered = db.execute(
        select(m.OutboxEvent.event_type, ConsumerReceipt.event_id)
        .join(ConsumerReceipt, ConsumerReceipt.event_id == m.OutboxEvent.id)
        .where(
            m.OutboxEvent.incident_id == incident_id,
            m.OutboxEvent.source == "aurora.connected",
            m.OutboxEvent.published_at.is_not(None),
            ConsumerReceipt.consumer == CONSUMER,
            ConsumerReceipt.completed_at.is_not(None),
        )
    ).all()
    require(
        kinds.issubset({kind for kind, _ in delivered}), "not all required events were consumed"
    )
    return {
        "incident_id": incident_id,
        "state": expected_state,
        "role_execution_ids": [item.id for item in executions],
        "event_receipt_ids": [event_id for _, event_id in delivered],
        "orders": len(orders),
        "purchase_id": orders[0].id if orders else None,
    }


def verify(db: Session, request: AcceptanceInput) -> dict[str, object]:
    require(request.approved_incident != request.rejected_incident, "use two distinct L3 runs")
    return {
        "schema_version": 1,
        "environment": "connected",
        "data": "synthetic",
        "commit": request.commit,
        "approval_and_receipt": incident_evidence(
            db, str(request.approved_incident), request.commit, approved=True
        ),
        "denial": incident_evidence(
            db, str(request.rejected_incident), request.commit, approved=False
        ),
        "not_verified_by_this_check": [
            "browser sign-in and unauthorized access",
            "restart during an approval pause",
            "Azure SQL concurrency and retry behavior",
            "dependency outage and rollback",
            "telemetry export and continuous evaluation",
        ],
    }


def verify_and_record(
    db: Session, request: AcceptanceInput, activation: ReleaseActivation, now: datetime
) -> dict[str, object]:
    require(activation.commit == request.commit, "approval evidence belongs to another commit")
    deployed = activation.deployed_at.replace(tzinfo=None)
    for incident_id in (request.approved_incident, request.rejected_incident):
        incident = db.get(m.Incident, str(incident_id))
        require(
            incident is not None and incident.created_at >= deployed,
            "acceptance must occur after the serving activation",
        )
    evidence = verify(db, request)
    existing = db.get(VerifiedRelease, activation.id)
    record = ReleaseRecord.model_validate(
        {
            **activation.model_dump(),
            "verified_at": existing.verified_at if existing is not None else now,
        }
    )
    record_verified_release(db, record)
    return {**evidence, "verified_release": record.model_dump(mode="json")}


def main() -> None:
    parser = argparse.ArgumentParser(description="Read actual Azure SQL acceptance evidence.")
    parser.add_argument("--approved-incident", required=True)
    parser.add_argument("--rejected-incident", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--release-activation", help="Approved Actions activation receipt JSON.")
    args = parser.parse_args()
    config = settings()
    if (
        config.environment != "azure"
        or config.data_source != "synthetic"
        or os.environ.get("AURORA_CONNECTED_CONTROLLED_JOB") != "github-reviewed"
    ):
        parser.error("The evidence reader requires the protected synthetic Azure job.")
    target = validate_azure_sql_url(config.database_url)
    if (
        target.database != "aurora-connected"
        or not target.host
        or not target.host.startswith("sql-aurora-connected-")
    ):
        parser.error("The evidence reader only accepts the dedicated Connected database.")
    activation_json = args.release_activation
    request = AcceptanceInput(
        approved_incident=UUID(args.approved_incident),
        rejected_incident=UUID(args.rejected_incident),
        commit=args.commit,
    )
    with SessionFactory() as db:
        evidence = (
            verify_and_record(
                db,
                request,
                ReleaseActivation.model_validate_json(activation_json),
                datetime.now(UTC),
            )
            if activation_json is not None
            else verify(db, request)
        )
        print(json.dumps(evidence, sort_keys=True))


if __name__ == "__main__":
    main()

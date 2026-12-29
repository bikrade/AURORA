import logging
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import HTTPException, Query, Response
from sqlalchemy import BigInteger, cast, func, select, text
from sqlalchemy.exc import SQLAlchemyError

from aurora import models as m
from aurora.api import DB, User, app
from aurora.config import settings
from aurora.connected.admission import require_admission
from aurora.connected.events import TOPICS
from aurora.connected.models import ConsumerReceipt, OutboxDelivery, RuntimeGate
from aurora.connected.releases import ReleaseHistory, history
from aurora.connected.workflow import instance_id
from aurora.industries import catalog, industry
from aurora.schemas import ScenarioInput
from aurora.services import activate, get, open_runs, record_dict

logger = logging.getLogger("aurora.connected.api")


@app.get("/api/connected/admission", include_in_schema=False)
def activation_admission(db: DB, response: Response) -> dict[str, str | int]:
    response.headers["Cache-Control"] = "no-store"
    gate = db.get(RuntimeGate, 1)
    if settings().environment != "azure" or gate is None:
        raise HTTPException(503, "Connected admission is unavailable.")
    return {"schema_version": 1, "admission": "open" if gate.operation is None else "paused"}


@app.get("/api/connected/delivery")
def delivery_evidence(db: DB, _: User, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    deliveries = db.execute(
        select(
            OutboxDelivery.event_id,
            OutboxDelivery.attempts,
            OutboxDelivery.dead_lettered_at,
            OutboxDelivery.error_code,
        )
        .order_by(OutboxDelivery.available_at.desc())
        .limit(100)
    ).mappings()
    receipts = db.execute(
        select(
            ConsumerReceipt.event_id,
            ConsumerReceipt.attempts,
            ConsumerReceipt.completed_at,
            ConsumerReceipt.error_code,
        )
        .order_by(ConsumerReceipt.event_id)
        .limit(100)
    ).mappings()
    return {
        "outbox_delivery": [dict(row) for row in deliveries],
        "consumer_receipts": [dict(row) for row in receipts],
        "detail": "SQL delivery evidence only. Inspect Service Bus dead-letter queues separately.",
    }


@app.get("/api/connected/releases", response_model=ReleaseHistory)
def releases(
    db: DB,
    response: Response,
    build_id: Annotated[str, Query(max_length=100)] = "",
    revision: Annotated[str, Query(max_length=100)] = "",
) -> ReleaseHistory:
    response.headers["Cache-Control"] = "no-store"
    try:
        return history(db, build_id, revision)
    except SQLAlchemyError as error:
        logger.warning("Verified release history unavailable: %s", type(error).__name__)
        raise HTTPException(503, "Verified Connected release history is unavailable.") from None


@app.get("/api/connected/catalog")
def industry_catalog(_: User, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    return {
        "industries": [
            {
                "id": industry_id,
                "name": item.name,
                "description": item.description,
                "scope": item.scope,
                "boundary": item.boundary,
                "buffer": item.terms.buffer,
                "action": item.terms.action,
                "specialists": [
                    {"id": role, "name": s.name, "responsibility": s.responsibility}
                    for role, s in item.specialists.items()
                ],
                "scenarios": [
                    {
                        "id": scenario_id,
                        "name": entry.name,
                        "title": entry.title,
                        "description": entry.description,
                        "source": entry.source,
                        "time_unit": entry.time_unit,
                        "unit_label": entry.unit_label,
                    }
                    for scenario_id, entry in item.scenarios.items()
                ],
            }
            for industry_id, item in catalog.industries.items()
        ]
    }


class ConnectedStart(ScenarioInput):
    inject_failure: bool = False
    reset_baseline: bool = True


@app.post("/api/connected/scenarios/{industry_id}/{scenario_id}")
def start_scenario(
    industry_id: str, scenario_id: str, body: ConnectedStart, db: DB, user: User
) -> dict[str, Any]:
    require_admission(db)
    return record_dict(
        activate(
            db,
            body.event_id,
            user,
            autonomy_level=int(body.autonomy_level[1]),
            industry_id=industry_id,
            scenario_id=scenario_id,
            inject_failure=body.inject_failure,
            reset_baseline=body.reset_baseline,
        )
    )


@app.get("/api/connected/summary")
def industry_summary(db: DB, _: User, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    pending = dict(
        db.execute(
            select(m.Incident.industry_id, func.count())
            .select_from(m.Approval)
            .join(m.Proposal, m.Approval.proposal_id == m.Proposal.id)
            .join(m.Incident, m.Proposal.incident_id == m.Incident.id)
            .where(m.Approval.status == "PENDING", m.Approval.expires_at > m.utcnow())
            .group_by(m.Incident.industry_id)
        ).all()
    )
    protected = dict(
        db.execute(
            select(
                m.Incident.industry_id,
                func.sum(cast(m.Impact.estimated_protected_cents, BigInteger)),
            )
            .join(m.Impact, m.Impact.incident_id == m.Incident.id)
            .group_by(m.Incident.industry_id)
        ).all()
    )
    resolved = dict(
        db.execute(
            select(m.Incident.industry_id, func.count())
            .where(m.Incident.status == "RESOLVED")
            .group_by(m.Incident.industry_id)
        ).all()
    )
    summaries = []
    for industry_id, item in catalog.industries.items():
        budget = get(db, m.Budget, item.budget_id)
        summaries.append(
            {
                "industry_id": industry_id,
                "open_runs": len(open_runs(db, industry_id)),
                "pending_approvals": pending.get(industry_id, 0),
                "resolved_runs": resolved.get(industry_id, 0),
                "estimated_protected_cents": protected.get(industry_id) or 0,
                "budget_allocated_cents": budget.allocated_cents,
                "budget_reserved_cents": budget.reserved_cents,
            }
        )
    return {"industries": summaries}


@app.get("/api/connected/incidents/{incident_id}/evidence")
def azure_evidence(incident_id: str, db: DB, _: User, response: Response) -> dict[str, Any]:
    """Only persisted facts: what each Azure service actually recorded for this incident."""
    response.headers["Cache-Control"] = "no-store"
    incident = get(db, m.Incident, incident_id)
    profile = industry(incident.industry_id)
    events = db.execute(
        select(
            m.OutboxEvent.id,
            m.OutboxEvent.event_type,
            m.OutboxEvent.created_at,
            m.OutboxEvent.published_at,
            ConsumerReceipt.completed_at,
        )
        .outerjoin(ConsumerReceipt, ConsumerReceipt.event_id == m.OutboxEvent.id)
        .where(m.OutboxEvent.incident_id == incident_id)
        .order_by(m.OutboxEvent.created_at, m.OutboxEvent.id)
    ).all()
    executions = db.scalars(
        select(m.AgentExecution)
        .where(m.AgentExecution.incident_id == incident_id)
        .order_by(m.AgentExecution.created_at)
    ).all()
    agents = []
    for record in executions:
        telemetry = record.result.get("telemetry", {})
        specialist = profile.specialists.get(record.agent_id)
        tools = db.scalar(
            select(func.count())
            .select_from(m.ToolExecution)
            .where(
                m.ToolExecution.incident_id == incident_id,
                m.ToolExecution.agent_id == record.agent_id,
            )
        )
        agents.append(
            {
                "role": record.agent_id,
                "name": specialist.name if specialist else "Chief Operating",
                "status": record.status,
                "model": record.model,
                "attempts": record.attempts,
                "tool_reads": tools,
                "response_id": telemetry.get("response_id"),
                "duration_ms": telemetry.get("duration_ms"),
                "findings": record.result.get("findings", []),
                "recommendations": record.result.get("recommendations", []),
                "hosted_version": (record.result.get("hosted_release") or {}).get("version"),
            }
        )
    # The scheduler accepted the run only once its creation event was consumed.
    scheduled = any(row.event_type == "IncidentCreated" and row.completed_at for row in events)
    return {
        "industry_id": incident.industry_id,
        "scenario_id": incident.scenario_id,
        "workflow_instance": instance_id(incident_id) if scheduled else None,
        "events": [
            {
                "id": row.id,
                "type": row.event_type,
                "topic": TOPICS.get(row.event_type),
                "committed_at": row.created_at.replace(tzinfo=UTC),
                "published_at": row.published_at.replace(tzinfo=UTC) if row.published_at else None,
                "consumed_at": row.completed_at.replace(tzinfo=UTC) if row.completed_at else None,
            }
            for row in events
        ],
        "agents": agents,
    }


@app.get("/api/connected/runtime")
def runtime(db: DB, _: User, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    config = settings()
    if config.environment != "azure":
        raise HTTPException(503, "This API is a local rehearsal, not Azure Connected Core.")
    db.execute(text("SELECT 1"))
    completed = db.execute(
        select(func.count())
        .select_from(m.AgentExecution)
        .where(m.AgentExecution.status == "COMPLETED")
    ).scalar_one()
    quarantined = db.execute(
        select(func.count())
        .select_from(OutboxDelivery)
        .where(OutboxDelivery.dead_lettered_at.is_not(None))
    ).scalar_one()
    return {
        "profile": "connected-core",
        "status": "acceptance-required",
        "checked_at": datetime.now(UTC),
        "data_source": config.data_source,
        "database": db.bind.dialect.name if db.bind else "",
        "foundry_configured": bool(config.foundry_project_endpoint and config.foundry_model),
        "recorded_role_executions": completed,
        "quarantined_outbox_events": quarantined,
        "available_scenarios": [
            {"industry_id": industry_id, "scenario_id": scenario_id}
            for industry_id, item in catalog.industries.items()
            for scenario_id in item.scenarios
        ],
        "detail": (
            "Authenticated runtime access is not cloud acceptance. Inspect actual incident, "
            "model, broker, scheduler and release evidence. All records are synthetic."
        ),
    }

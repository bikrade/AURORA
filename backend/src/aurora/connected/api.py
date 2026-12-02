import logging
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import HTTPException, Query, Response
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError

from aurora import models as m
from aurora.api import DB, User, app
from aurora.config import settings
from aurora.connected.models import ConsumerReceipt, OutboxDelivery, RuntimeGate
from aurora.connected.releases import ReleaseHistory, history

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
        "available_scenarios": [{"industry_id": "retail", "scenario_id": "supplier-disruption"}],
        "detail": (
            "Authenticated runtime access is not cloud acceptance. Inspect actual incident, "
            "model, broker, scheduler and release evidence. No other industry is Connected."
        ),
    }

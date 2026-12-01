import logging
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.catalog import LOCAL_REHEARSAL_INDUSTRY_ID, LOCAL_REHEARSAL_SCENARIO_ID
from aurora.config import settings
from aurora.security import Principal
from aurora.services import LOCAL_REHEARSAL_PRODUCT_ID

logger = logging.getLogger("aurora.readiness")
ReadinessStatus = Literal["ready", "degraded", "not-configured", "unavailable", "not-required"]


class CapabilityCheck(BaseModel):
    id: str
    status: ReadinessStatus
    detail: str


class ReadyScenario(BaseModel):
    industry_id: Literal["retail"] = LOCAL_REHEARSAL_INDUSTRY_ID
    scenario_id: Literal["supplier-disruption"] = LOCAL_REHEARSAL_SCENARIO_ID


class DeploymentReadiness(BaseModel):
    schema_version: Literal[1] = 1
    profile: Literal["local-rehearsal"] = "local-rehearsal"
    deployment_status: Literal["local-only"] = "local-only"
    checked_at: datetime
    data_source: Literal["synthetic", "enterprise"]
    checks: list[CapabilityCheck]
    available_scenarios: list[ReadyScenario]


def local_data_check(db: Session) -> CapabilityCheck:
    product_id = LOCAL_REHEARSAL_PRODUCT_ID
    try:
        has_product = db.get(m.Product, product_id) is not None
        has_forecast = (
            db.scalar(select(m.Forecast.id).where(m.Forecast.product_id == product_id).limit(1))
            is not None
        )
        has_quote = (
            db.scalar(select(m.Quote.id).where(m.Quote.product_id == product_id).limit(1))
            is not None
        )
        has_budget = db.get(m.Budget, 1) is not None
    except SQLAlchemyError as error:
        logger.warning("Readiness database check failed: %s", type(error).__name__)
        return CapabilityCheck(
            id="local-data",
            status="unavailable",
            detail="The database could not be read. Check the API and database migrations.",
        )
    if not (has_product and has_forecast and has_quote and has_budget):
        return CapabilityCheck(
            id="local-data",
            status="degraded",
            detail="Supplier Disruption is missing baseline records. Load the isolated demo data.",
        )
    return CapabilityCheck(
        id="local-data",
        status="ready",
        detail="The Supplier Disruption baseline is readable. Policy is checked at execution.",
    )


def check_readiness(db: Session, user: Principal) -> DeploymentReadiness:
    data = local_data_check(db)
    can_start = user.role in {"Operator", "Administrator"}
    return DeploymentReadiness(
        checked_at=datetime.now(UTC),
        data_source=settings().data_source,
        checks=[
            CapabilityCheck(id="api", status="ready", detail="The local API answered this check."),
            CapabilityCheck(
                id="user-auth",
                status="ready" if can_start else "degraded",
                detail=(
                    "Loopback development identity only. Microsoft Entra sign-in is not enabled."
                    if can_start
                    else "This identity cannot start a rehearsal."
                ),
            ),
            data,
            *(
                CapabilityCheck(id=id_, status="not-configured", detail=detail)
                for id_, detail in {
                    "azure-sql": "No Azure SQL deployment is verified.",
                    "service-bus": "Outbox records are stored locally; no broker delivers them.",
                    "durable-task": "Local SQL checkpoints are not Azure Durable Task Scheduler.",
                    "foundry-model": "Endpoint settings do not verify model inference.",
                    "agents": "The local rehearsal is human-led, not a hosted agent workflow.",
                    "mcp": "Typed local API operations are not a connected MCP service.",
                    "fabric": "No Fabric workspace is connected.",
                    "mirroring": "No analytical replication is configured.",
                    "fabric-iq": "No authorized Fabric IQ retrieval is configured.",
                    "foundry-iq": "No connected knowledge base is configured.",
                    "agent-365": "No agent registrations or tenant telemetry are verified.",
                    "observability": "Local audit records only; no cloud traces are verified.",
                }.items()
            ),
        ],
        available_scenarios=[ReadyScenario()] if can_start and data.status == "ready" else [],
    )

import logging
from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy import String, cast, extract, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.middleware.trustedhost import TrustedHostMiddleware

from aurora import models as m
from aurora.catalog import LOCAL_REHEARSAL_SCENARIO_ID
from aurora.config import settings
from aurora.connected.admission import require_admission
from aurora.db import session_dependency
from aurora.industries import industry, scenario
from aurora.readiness import DeploymentReadiness, check_readiness
from aurora.schemas import DecisionInput, Page, ProposalInput, ScenarioInput
from aurora.security import Principal, authenticated_principal
from aurora.services import (
    activate,
    analysis,
    decide,
    execute,
    get,
    propose,
    receive,
    record_dict,
)

logger = logging.getLogger("aurora.api")
app = FastAPI(title="AURORA Enterprise API", version="0.1.0")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(settings().allowed_hosts))
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings().allowed_origins),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
DB = Annotated[Session, Depends(session_dependency)]
User = Annotated[Principal, Depends(authenticated_principal)]


@app.middleware("http")
async def request_origin_guard(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        if origin is not None and origin not in settings().allowed_origins:
            return JSONResponse(status_code=403, content={"detail": "Untrusted request origin."})
    return await call_next(request)


@app.exception_handler(IntegrityError)
async def conflict_handler(request: Request, error: IntegrityError) -> JSONResponse:
    logger.warning("Database constraint conflict on %s: %s", request.url.path, type(error).__name__)
    return JSONResponse(
        status_code=409, content={"detail": "Record changed or already exists. Refresh and retry."}
    )


@app.get("/api/health")
def health(db: DB, _: User) -> dict[str, Any]:
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "environment": settings().environment,
        "database": db.bind.dialect.name if db.bind else "",
        "foundry_configured": bool(
            settings().foundry_project_endpoint and settings().foundry_model
        ),
        "foundry_verified": False,
        "service_bus": "not connected",
        "data": settings().data_source,
    }


@app.get("/api/me")
def me(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "role": user.role,
        "roles": sorted(user.roles or {user.role}),
        "authentication": (
            "Microsoft Entra ID"
            if settings().environment == "azure"
            else "loopback development only"
        ),
    }


@app.get("/healthz")
def process_health() -> dict[str, str]:
    return {"status": "ok", "component": "api"}


@app.get("/api/readiness")
def readiness(db: DB, user: User, response: Response) -> DeploymentReadiness:
    response.headers["Cache-Control"] = "no-store"
    if settings().environment == "azure":
        raise HTTPException(
            503,
            "Connected Core end-to-end execution is not verified. "
            "The local rehearsal is not a cloud readiness substitute.",
        )
    return check_readiness(db, user)


RESOURCES: dict[str, type[m.Base]] = {
    "products": m.Product,
    "stores": m.Store,
    "warehouses": m.Warehouse,
    "suppliers": m.Supplier,
    "inventory": m.Inventory,
    "sales": m.Sale,
    "purchase-orders": m.PurchaseOrder,
    "budgets": m.Budget,
    "quotes": m.Quote,
    "policies": m.Policy,
    "countries": m.Country,
    "contracts": m.SupplierContract,
    "audit": m.AuditLog,
    "outbox": m.OutboxEvent,
}


@app.get("/api/enterprise/{resource}", response_model=Page)
def enterprise(
    resource: str,
    db: DB,
    _: User,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    q: Annotated[str, Query(max_length=100)] = "",
    sort: str = "id",
    direction: str = "asc",
) -> Page:
    model = RESOURCES.get(resource)
    if model is None:
        raise HTTPException(404, "Unknown enterprise collection.")
    if sort not in model.__table__.columns or direction not in {"asc", "desc"}:
        raise HTTPException(422, "Invalid sort column or direction.")
    query = select(model)
    if q:
        safe = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        terms = [
            cast(column, String).ilike(f"%{safe}%", escape="\\")
            for column in model.__table__.columns
            if column.name in {"id", "name", "sku", "category"}
        ]
        if terms:
            query = query.where(or_(*terms))
    count = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    order_column = model.__table__.columns[sort]
    query = query.order_by(order_column.desc() if direction == "desc" else order_column.asc())
    records = db.scalars(query.offset((page - 1) * page_size).limit(page_size)).all()
    return Page(
        items=[record_dict(row) for row in records], total=count, page=page, page_size=page_size
    )


@app.get("/api/overview")
def overview(db: DB, _: User) -> dict[str, Any]:
    revenue, cost = db.execute(
        select(
            func.coalesce(func.sum(m.Sale.revenue_cents), 0),
            func.coalesce(func.sum(m.Sale.cost_cents), 0),
        )
    ).one()
    markets = (
        db.execute(
            select(
                m.Country.name,
                m.Country.code,
                func.sum(m.Sale.revenue_cents).label("revenue_cents"),
            )
            .join(m.Store, m.Store.country_id == m.Country.id)
            .join(m.Sale, m.Sale.store_id == m.Store.id)
            .group_by(m.Country.name, m.Country.code)
            .order_by(func.sum(m.Sale.revenue_cents).desc())
        )
        .mappings()
        .all()
    )
    year, month = extract("year", m.Sale.occurred_at), extract("month", m.Sale.occurred_at)
    trends = (
        db.execute(
            select(
                year.label("year"),
                month.label("month"),
                func.sum(m.Sale.revenue_cents).label("revenue_cents"),
            )
            .group_by(year, month)
            .order_by(year, month)
        )
        .mappings()
        .all()
    )
    active = (
        db.scalar(
            select(func.count())
            .select_from(m.Incident)
            .where(m.Incident.status.not_in(["RESOLVED", "REJECTED", "CANCELLED"]))
        )
        or 0
    )
    pending = (
        db.scalar(
            select(func.count())
            .select_from(m.Approval)
            .where(m.Approval.status == "PENDING", m.Approval.expires_at > m.utcnow())
        )
        or 0
    )
    protected = (
        db.scalar(select(func.coalesce(func.sum(m.Impact.estimated_protected_cents), 0))) or 0
    )
    actions = db.scalar(select(func.count()).select_from(m.ExecutedAction)) or 0
    return {
        "revenue_cents": revenue,
        "gross_profit_cents": revenue - cost,
        "gross_margin_bps": (revenue - cost) * 10000 // revenue if revenue else 0,
        "estimated_protected_cents": protected,
        "active_incidents": active,
        "pending_approvals": pending,
        "completed_actions": actions,
        "markets": [dict(row) for row in markets],
        "trend": [dict(row) for row in trends],
        "period": (
            "180-day synthetic history"
            if settings().data_source == "synthetic"
            else "All connected sales history"
        ),
        "refreshed_at": m.utcnow(),
        "formulas": {
            "revenue": "sum(sales_transactions.revenue_cents)",
            "gross_margin": "(revenue - sales cost) / revenue",
            "protected": (
                "sum(projected disruption lost revenue - projected chosen-option lost revenue)"
            ),
            "active": "incidents excluding resolved, rejected and cancelled",
            "completed": "count(executed_actions); includes human-initiated actions, not AI-only",
        },
    }


@app.post(f"/api/scenarios/{LOCAL_REHEARSAL_SCENARIO_ID}")
def start(body: ScenarioInput, db: DB, user: User) -> dict[str, Any]:
    require_admission(db)
    return record_dict(
        activate(db, body.event_id, user, autonomy_level=int(body.autonomy_level[1]))
    )


@app.get("/api/incidents")
def incidents(
    db: DB, _: User, industry_id: Annotated[str | None, Query(max_length=20)] = None
) -> list[dict[str, Any]]:
    query = select(m.Incident).order_by(m.Incident.created_at.desc()).limit(100)
    if industry_id is not None:
        query = query.where(m.Incident.industry_id == industry_id)
    return [record_dict(row) for row in db.scalars(query)]


@app.get("/api/incidents/{incident_id}")
def incident_detail(incident_id: str, db: DB, _: User) -> dict[str, Any]:
    incident = get(db, m.Incident, incident_id)
    proposal = db.scalar(select(m.Proposal).where(m.Proposal.incident_id == incident_id))
    order = (
        db.scalar(select(m.PurchaseOrder).where(m.PurchaseOrder.proposal_id == proposal.id))
        if proposal
        else None
    )
    workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
    timeline = db.scalars(
        select(m.AuditLog)
        .where(m.AuditLog.incident_id == incident_id)
        .order_by(m.AuditLog.created_at, m.AuditLog.id)
    ).all()
    profile = industry(incident.industry_id)
    selected = scenario(incident.industry_id, incident.scenario_id)
    return {
        **record_dict(incident),
        "scenario": {
            "industry": profile.name,
            "name": selected.name,
            "boundary": profile.boundary,
            "time_unit": selected.time_unit,
            "unit_label": selected.unit_label,
            "buffer": profile.terms.buffer,
            "action": profile.terms.action,
            "impact": profile.terms.impact,
        },
        "analysis": analysis(db, incident),
        "proposal": record_dict(proposal) if proposal else None,
        "order": record_dict(order) if order else None,
        "workflow": record_dict(workflow) if workflow else None,
        "timeline": [record_dict(entry) for entry in timeline],
    }


@app.post("/api/incidents/{incident_id}/proposals")
def create_proposal(incident_id: str, body: ProposalInput, db: DB, user: User) -> dict[str, Any]:
    if settings().environment == "azure":
        raise HTTPException(409, "Connected proposals are managed by the durable workflow.")
    return record_dict(propose(db, incident_id, body.quote_id, body.budget_id, user))


@app.post("/api/proposals/{proposal_id}/execute")
def execute_proposal(proposal_id: str, db: DB, user: User) -> dict[str, Any]:
    if settings().environment == "azure":
        raise HTTPException(409, "Connected purchases are managed by the durable workflow.")
    return record_dict(execute(db, proposal_id, user))


@app.post("/api/incidents/{incident_id}/goods-received")
def goods_received(incident_id: str, db: DB, user: User) -> dict[str, Any]:
    require_admission(db)
    return record_dict(receive(db, incident_id, user))


@app.get("/api/approvals")
def approvals(db: DB, _: User) -> list[dict[str, Any]]:
    rows = db.execute(
        select(m.Approval, m.Proposal, m.Supplier, m.Incident)
        .join(m.Proposal, m.Approval.proposal_id == m.Proposal.id)
        .join(m.Supplier, m.Proposal.supplier_id == m.Supplier.id)
        .join(m.Incident, m.Proposal.incident_id == m.Incident.id)
        .order_by(m.Proposal.created_at.desc())
        .limit(100)
    )
    return [
        {
            **record_dict(approval),
            "proposal": record_dict(proposal),
            "supplier": supplier.name,
            "incident_title": incident.title,
            "industry_id": incident.industry_id,
        }
        for approval, proposal, supplier, incident in rows
    ]


@app.post("/api/approvals/{approval_id}/decision")
def submit_decision(approval_id: str, body: DecisionInput, db: DB, user: User) -> dict[str, Any]:
    require_admission(db)
    return record_dict(decide(db, approval_id, body.decision, body.digest, user))


@app.get("/api/agents/executions")
def executions(db: DB, _: User) -> list[dict[str, Any]]:
    return [
        record_dict(row)
        for row in db.scalars(
            select(m.AgentExecution).order_by(m.AgentExecution.created_at.desc()).limit(100)
        )
    ]

import hashlib
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.config import settings
from aurora.industries import industry, scenario
from aurora.schemas import MarketData, PolicyResult, SupplierOption
from aurora.security import Principal, require
from aurora.seed import DEMO_BUDGET_CENTS, SUPPLIER_CAPACITY

LOCAL_REHEARSAL_PRODUCT_ID = 1


def get[T: m.Base](session: Session, model: type[T], key: str | int) -> T:
    record = session.get(model, key)
    if record is None:
        raise HTTPException(404, f"{model.__tablename__} record not found.")
    return record


def record_dict(record: m.Base) -> dict[str, Any]:
    values = {col.name: getattr(record, col.name) for col in record.__table__.columns}
    if settings().environment == "azure":
        return {
            key: value.replace(tzinfo=UTC)
            if isinstance(value, datetime) and value.tzinfo is None
            else value
            for key, value in values.items()
        }
    return values


def audit(session: Session, incident_id: str, actor: str, kind: str, message: str) -> None:
    session.add(
        m.AuditLog(
            incident_id=incident_id,
            actor=actor,
            kind=kind,
            message=message,
        )
    )


def emit(session: Session, incident: m.Incident, kind: str, payload: dict[str, Any]) -> None:
    session.add(
        m.OutboxEvent(
            incident_id=incident.id,
            correlation_id=incident.event_id,
            event_type=kind,
            source="aurora.connected" if settings().environment == "azure" else "aurora.local",
            payload=payload,
        )
    )


def state(session: Session, incident: m.Incident, value: str) -> None:
    workflow = session.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident.id))
    if workflow is None:
        raise HTTPException(409, "Workflow state is missing.")
    incident.status = value
    workflow.state = value
    workflow.version += 1


CLOSED = ("RESOLVED", "REJECTED", "FAILED", "CANCELLED")


def open_runs(
    session: Session, industry_id: str, scenario_id: str | None = None, *, exclude: str = ""
) -> list[str]:
    # A failed run whose order is still undelivered can yet change stock and capacity.
    undelivered = (
        select(m.PurchaseOrder.id)
        .join(m.Proposal, m.PurchaseOrder.proposal_id == m.Proposal.id)
        .where(m.Proposal.incident_id == m.Incident.id, m.PurchaseOrder.status != "RECEIVED")
        .correlate(m.Incident)
        .exists()
    )
    query = (
        select(m.Incident.id)
        .join(m.Workflow, m.Workflow.incident_id == m.Incident.id)
        .where(
            m.Incident.industry_id == industry_id,
            m.Incident.id != exclude,
            m.Incident.status.not_in(CLOSED) | ((m.Incident.status == "FAILED") & undelivered),
            # L1/L2 end in MONITORING with nothing left to decide or deliver.
            ~((m.Workflow.autonomy_level < 3) & (m.Incident.status == "MONITORING")),
        )
    )
    if scenario_id is not None:
        query = query.where(m.Incident.scenario_id == scenario_id)
    return list(session.scalars(query))


def activate(
    session: Session,
    event_id: str,
    principal: Principal,
    *,
    autonomy_level: int = 3,
    industry_id: str = "retail",
    scenario_id: str = "supplier-disruption",
    inject_failure: bool = False,
    reset_baseline: bool = False,
) -> m.Incident:
    require(principal, "Operator")
    if autonomy_level not in {1, 2, 3, 4}:
        raise HTTPException(422, "Autonomy must be between L1 and L4.")
    connected = settings().environment == "azure"
    if connected:
        try:
            event_id = str(UUID(event_id))
        except ValueError:
            raise HTTPException(422, "Connected events require a UUID idempotency key.") from None
    selected = scenario(industry_id, scenario_id)
    existing = session.scalar(select(m.Incident).where(m.Incident.event_id == event_id))
    if existing:
        workflow = session.scalar(select(m.Workflow).where(m.Workflow.incident_id == existing.id))
        if connected and (
            workflow is None
            or workflow.autonomy_level != autonomy_level
            or (existing.industry_id, existing.scenario_id) != (industry_id, scenario_id)
            or (workflow.inject_failure, workflow.reset_baseline)
            != (inject_failure, reset_baseline)
        ):
            raise HTTPException(409, "An event ID cannot be replayed with different parameters.")
        return existing
    # Restoring readings under another open run of this scenario would change its facts.
    if connected:
        others = open_runs(session, industry_id, scenario_id)
        pending_restore = session.scalar(
            select(m.Workflow.id)
            .join(m.Incident, m.Workflow.incident_id == m.Incident.id)
            .where(
                m.Workflow.incident_id.in_(others),
                m.Workflow.reset_baseline.is_(True),
                m.Incident.status == "DETECTED",
            )
            .limit(1)
        )
        if pending_restore is not None or (reset_baseline and others):
            raise HTTPException(
                409, "Finish the open run of this scenario before starting another."
            )
    get(session, m.Product, selected.product.id)
    event = m.BusinessEvent(
        id=event_id,
        event_type=selected.event_type,
        correlation_id=event_id,
        source="aurora.connected" if connected else "aurora.local.simulator",
        payload={"industry_id": industry_id, "scenario_id": scenario_id, "source": selected.source},
    )
    session.add(event)
    session.flush()
    incident = m.Incident(
        event_id=event_id,
        title=selected.title,
        product_id=selected.product.id,
        disruption_days=selected.periods,
        industry_id=industry_id,
        scenario_id=scenario_id,
        status="DETECTED",
    )
    session.add(incident)
    session.flush()
    session.add(
        m.Workflow(
            incident_id=incident.id,
            state="DETECTED",
            execution_mode="connected" if connected else "manual",
            autonomy_level=autonomy_level,
            inject_failure=inject_failure,
            reset_baseline=reset_baseline,
        )
    )
    audit(session, incident.id, principal.id, "human", f"Synthetic signal: {selected.source}.")
    emit(session, incident, "IncidentCreated", {"incident_id": incident.id})
    session.commit()
    return incident


def apply_scenario_baseline(session: Session, incident: m.Incident) -> None:
    """Restore this scenario's synthetic readings so each demo run starts from the same facts."""
    selected = scenario(incident.industry_id, incident.scenario_id)
    for market in selected.markets:
        session.execute(
            update(m.Inventory)
            .where(
                m.Inventory.product_id == selected.product.id,
                m.Inventory.warehouse_id.in_(
                    select(m.Warehouse.id).where(m.Warehouse.country_id == market.country_id)
                ),
            )
            .values(quantity=market.stock)
        )
    budget_note = "Budget and supplier capacity unchanged: other runs in this industry are open."
    if not open_runs(session, incident.industry_id, exclude=incident.id):
        # Partners and budgets are shared within an industry, so only an idle one is replenished.
        session.execute(
            update(m.Supplier)
            .where(m.Supplier.id.in_({quote.supplier_id for quote in selected.quotes}))
            .values(capacity=SUPPLIER_CAPACITY)
        )
        # Reservations back recorded orders, so replenish the allocation instead of erasing them.
        session.execute(
            update(m.Budget)
            .where(m.Budget.id == industry(incident.industry_id).budget_id)
            .values(allocated_cents=m.Budget.reserved_cents + DEMO_BUDGET_CENTS)
        )
        budget_note = "Demo budget and supplier capacity replenished."
    audit(
        session,
        incident.id,
        "scenario-baseline",
        "system",
        f"Restored synthetic stock readings. {budget_note}",
    )


def shortfalls(session: Session, incident: m.Incident) -> list[tuple[int, int]]:
    """Current (country, units short) for each affected market over the disruption window."""
    result = []
    for forecast in session.scalars(
        select(m.Forecast)
        .where(m.Forecast.product_id == incident.product_id)
        .order_by(m.Forecast.id)
    ):
        stock = session.scalar(
            select(func.coalesce(func.sum(m.Inventory.quantity), 0))
            .join(m.Warehouse, m.Warehouse.id == m.Inventory.warehouse_id)
            .where(
                m.Inventory.product_id == incident.product_id,
                m.Warehouse.country_id == forecast.country_id,
            )
        )
        need = incident.disruption_days * forecast.daily_quantity - int(stock or 0)
        result.append((forecast.country_id, max(need, 0)))
    return result


def analysis(session: Session, incident: m.Incident) -> dict[str, Any]:
    product = get(session, m.Product, incident.product_id)
    profile = industry(incident.industry_id)
    selected = scenario(incident.industry_id, incident.scenario_id)
    sites = {market.country_id: market.site for market in selected.markets}
    workflow = session.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident.id))
    observe_only = workflow is not None and workflow.autonomy_level == 1
    forecasts = session.scalars(
        select(m.Forecast).where(m.Forecast.product_id == product.id).order_by(m.Forecast.id)
    ).all()
    markets: list[MarketData] = []
    for forecast in forecasts:
        country = get(session, m.Country, forecast.country_id)
        stock = session.scalar(
            select(func.coalesce(func.sum(m.Inventory.quantity), 0))
            .join(m.Warehouse, m.Warehouse.id == m.Inventory.warehouse_id)
            .where(m.Inventory.product_id == product.id, m.Warehouse.country_id == country.id)
        )
        coverage = Decimal(stock or 0) / Decimal(forecast.daily_quantity)
        markets.append(
            {
                "country_id": country.id,
                "country": sites.get(country.id, country.name),
                "code": country.code,
                "stock": int(stock or 0),
                "daily_demand": forecast.daily_quantity,
                "recent_daily_quantity": forecast.recent_daily_quantity,
                "coverage_days": str(coverage.quantize(Decimal("0.01"))),
            }
        )
    exposure = product.exposure_per_unit_cents or product.price_cents

    def lost_revenue(periods: int) -> int:
        return exposure * sum(
            max(periods * market["daily_demand"] - market["stock"], 0) for market in markets
        )

    options: list[SupplierOption] = []
    quotes = (
        []
        if observe_only
        else session.scalars(
            select(m.Quote).where(m.Quote.product_id == product.id).order_by(m.Quote.id)
        ).all()
    )
    for quote in quotes:
        supplier = get(session, m.Supplier, quote.supplier_id)
        contract = session.scalar(
            select(m.SupplierContract).where(m.SupplierContract.supplier_id == supplier.id)
        )
        eligible = (
            supplier.approved
            and not supplier.restricted
            and supplier.capacity >= quote.quantity
            and contract is not None
            and contract.valid_until > m.utcnow()
            and quote.valid_until > m.utcnow()
        )
        lost = lost_revenue(min(quote.lead_days, incident.disruption_days))
        options.append(
            {
                "quote_id": quote.id,
                "supplier_id": supplier.id,
                "supplier": supplier.name,
                "country": get(session, m.Country, supplier.country_id).name,
                "response": quote.response,
                "total_cents": quote.total_cents,
                "lead_days": quote.lead_days,
                "quantity": quote.quantity,
                "reliability_bps": supplier.reliability_bps,
                "lost_revenue_cents": lost,
                "business_cost_cents": quote.total_cents + lost,
                "eligible": eligible,
            }
        )
    eligible_options = [option for option in options if option["eligible"]]
    best = min(eligible_options, key=lambda option: option["business_cost_cents"], default=None)
    response_kind = "Response" if profile.terms.action == "mitigation" else "Procurement"
    impact_kind = "lost revenue" if profile.terms.impact == "sales" else "delay cost"
    return {
        "product": record_dict(product),
        "markets": markets,
        "options": options,
        "recommended_quote_id": best["quote_id"] if best else None,
        "at_risk_cents": lost_revenue(incident.disruption_days),
        "methodology": (
            "Observation only: stock and demand readings; no supplier options are evaluated."
            if observe_only
            else f"{response_kind} cost + forecast {impact_kind} before fulfillment; "
            "synthetic estimate."
        ),
    }


def proposal_digest(proposal: m.Proposal) -> str:
    parameters = {
        field: getattr(proposal, field)
        for field in (
            "incident_id",
            "quote_id",
            "budget_id",
            "supplier_id",
            "product_id",
            "quantity",
            "total_cents",
        )
    }
    if proposal.policy_digest:
        parameters["policy_digest"] = proposal.policy_digest
    return hashlib.sha256(json.dumps(parameters, sort_keys=True).encode()).hexdigest()


def policy_digest(session: Session, workflow: m.Workflow) -> str:
    policies = [
        {"id": policy.id, "code": policy.code, "description": policy.description}
        for policy in session.scalars(select(m.Policy).order_by(m.Policy.id))
    ]
    return hashlib.sha256(
        json.dumps(
            {
                "rules_version": "retail-policy-v1",
                "autonomy": workflow.autonomy_level,
                "autonomous_limit_cents": 500000,
                "executive_limit_cents": 2500000,
                "policies": policies,
            },
            sort_keys=True,
        ).encode()
    ).hexdigest()


def revalidate_policy_binding(session: Session, proposal: m.Proposal) -> None:
    workflow = session.scalar(
        select(m.Workflow).where(m.Workflow.incident_id == proposal.incident_id)
    )
    if (
        workflow is not None
        and workflow.execution_mode == "connected"
        and proposal.policy_digest != policy_digest(session, workflow)
    ):
        raise HTTPException(409, "Policy or autonomy changed; the bound proposal is invalid.")


def evaluate(session: Session, proposal: m.Proposal) -> PolicyResult:
    workflow = session.scalar(
        select(m.Workflow).where(m.Workflow.incident_id == proposal.incident_id)
    )
    if workflow is not None and workflow.execution_mode == "connected":
        if workflow.autonomy_level < 3:
            return PolicyResult(
                result="DENIED",
                policy_ids=["OBSERVE_RECOMMEND_ONLY"],
                reasons=["L1 and L2 do not authorize an executable proposal."],
            )
        if workflow.autonomy_level == 4 and proposal.total_cents > 500000:
            return PolicyResult(
                result="DENIED",
                policy_ids=["AUTO_5000"],
                reasons=["L4 stops above USD 5,000; it does not escalate to human approval."],
            )
        affected = get(session, m.Incident, proposal.incident_id)
        if proposal.quantity > sum(units for _, units in shortfalls(session, affected)):
            return PolicyResult(
                result="DENIED",
                policy_ids=["CURRENT_SHORTAGE"],
                reasons=["Current readings no longer need the quoted quantity."],
            )
    supplier = get(session, m.Supplier, proposal.supplier_id)
    budget = get(session, m.Budget, proposal.budget_id)
    quote = get(session, m.Quote, proposal.quote_id)
    contract = session.scalar(
        select(m.SupplierContract).where(m.SupplierContract.supplier_id == supplier.id)
    )
    checks = [
        ("SUPPLIER_APPROVED", supplier.approved, "Supplier must be approved."),
        ("SUPPLIER_RESTRICTED", not supplier.restricted, "Restricted supplier is prohibited."),
        (
            "CONTRACT_VALID",
            contract is not None and contract.valid_until > m.utcnow(),
            "A current supplier contract is required.",
        ),
        ("CAPACITY", supplier.capacity >= proposal.quantity, "Insufficient supplier capacity."),
        (
            "BUDGET",
            budget.allocated_cents - budget.reserved_cents >= proposal.total_cents,
            "Insufficient available budget.",
        ),
        (
            "QUOTE_VALID",
            quote.valid_until > m.utcnow()
            and (quote.supplier_id, quote.product_id, quote.quantity, quote.total_cents)
            == (proposal.supplier_id, proposal.product_id, proposal.quantity, proposal.total_cents),
            "Proposal must exactly match a current quote.",
        ),
        (
            "POSITIVE",
            proposal.quantity > 0 and proposal.total_cents > 0,
            "Quantity and value must be positive.",
        ),
    ]
    failed = [(code, reason) for code, valid, reason in checks if not valid]
    if failed:
        return PolicyResult(
            result="DENIED",
            policy_ids=[code for code, _ in failed],
            reasons=[reason for _, reason in failed],
        )
    if proposal.total_cents > 500000 or (
        workflow is not None
        and workflow.execution_mode == "connected"
        and workflow.autonomy_level == 3
    ):
        executive = proposal.total_cents > 2500000
        return PolicyResult(
            result="APPROVAL_REQUIRED",
            policy_ids=[
                "EXECUTIVE_25000"
                if executive
                else "L3_HUMAN_APPROVAL"
                if proposal.total_cents <= 500000
                else "MANAGER_5000"
            ],
            reasons=["Human approval is required for this transaction value."],
            required_role="Executive Approver" if executive else "Manager Approver",
        )
    return PolicyResult(
        result="ALLOWED", policy_ids=["AUTO_5000"], reasons=["Within autonomous limit."]
    )


def propose(
    session: Session,
    incident_id: str,
    quote_id: int,
    budget_id: int,
    principal: Principal,
    *,
    origin: str = "human",
) -> m.Proposal:
    require(principal, "Operator")
    incident = get(session, m.Incident, incident_id)
    workflow = session.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
    if (
        workflow is not None
        and workflow.execution_mode == "connected"
        and workflow.autonomy_level < 3
    ):
        raise HTTPException(409, "L1 and L2 do not create executable proposals.")
    if incident.status not in {"DETECTED", "ASSESSING", "FAILED", "PLANNING"}:
        raise HTTPException(409, "The incident is not ready for a new proposal.")
    quote = get(session, m.Quote, quote_id)
    if quote.product_id != incident.product_id:
        raise HTTPException(422, "Quote does not cover the affected product.")
    if session.scalar(select(m.Proposal.id).where(m.Proposal.incident_id == incident.id)):
        raise HTTPException(409, "This incident already has a proposal.")
    proposal = m.Proposal(
        incident_id=incident_id,
        quote_id=quote.id,
        budget_id=budget_id,
        supplier_id=quote.supplier_id,
        product_id=quote.product_id,
        quantity=quote.quantity,
        total_cents=quote.total_cents,
        origin=origin,
        digest="",
        policy_digest=(
            policy_digest(session, workflow)
            if workflow is not None and workflow.execution_mode == "connected"
            else ""
        ),
        status="PROPOSED",
    )
    proposal.digest = proposal_digest(proposal)
    result = evaluate(session, proposal)
    proposal.status = (
        "DENIED"
        if result.result == "DENIED"
        else "AWAITING_APPROVAL"
        if result.result == "APPROVAL_REQUIRED"
        else "APPROVED"
    )
    session.add(proposal)
    session.flush()
    state(session, incident, "REJECTED" if proposal.status == "DENIED" else proposal.status)
    audit(
        session,
        incident.id,
        principal.id,
        origin,
        f"Proposed quote {quote.id}: {proposal.quantity} units, USD cents {proposal.total_cents}.",
    )
    audit(
        session,
        incident.id,
        "policy-engine",
        "policy",
        f"{result.result}: {', '.join(result.policy_ids)}. {' '.join(result.reasons)}",
    )
    if result.required_role:
        session.add(
            m.Approval(
                proposal_id=proposal.id,
                digest=proposal.digest,
                required_role=result.required_role,
                status="PENDING",
                expires_at=m.utcnow() + timedelta(minutes=30),
            )
        )
        emit(session, incident, "ApprovalRequested", {"proposal_id": proposal.id})
    emit(
        session,
        incident,
        "ActionProposed",
        {"proposal_id": proposal.id, "policy": result.model_dump()},
    )
    session.commit()
    return proposal


def decide(
    session: Session,
    approval_id: str,
    decision: str,
    digest: str,
    principal: Principal,
) -> m.Approval:
    approval = get(session, m.Approval, approval_id)
    if approval.required_role == "Executive Approver":
        require(principal, "Executive Approver")
    else:
        require(principal, "Manager Approver", "Executive Approver")
    proposal = get(session, m.Proposal, approval.proposal_id)
    if get(session, m.Incident, proposal.incident_id).status != "AWAITING_APPROVAL":
        raise HTTPException(409, "This run is no longer awaiting a decision.")
    revalidate_policy_binding(session, proposal)
    if (
        digest != approval.digest
        or proposal_digest(proposal) != approval.digest
        or proposal.digest != approval.digest
    ):
        raise HTTPException(409, "Proposal parameters changed; approval is invalid.")
    claimed = session.scalar(
        update(m.Approval)
        .where(
            m.Approval.id == approval.id,
            m.Approval.status == "PENDING",
            m.Approval.expires_at > m.utcnow(),
        )
        .values(status=decision, decided_by=principal.id, decided_at=m.utcnow())
        .returning(m.Approval.id)
    )
    if claimed is None:
        raise HTTPException(409, "Approval was already decided or has expired.")
    proposal.status = decision
    incident = get(session, m.Incident, proposal.incident_id)
    state(session, incident, decision)
    audit(session, incident.id, principal.id, "human", f"{decision}: exact proposal {proposal.id}.")
    emit(
        session,
        incident,
        "ApprovalGranted" if decision == "APPROVED" else "ApprovalRejected",
        {"proposal_id": proposal.id, "digest": digest},
    )
    session.commit()
    return approval


def execute(session: Session, proposal_id: str, principal: Principal) -> m.PurchaseOrder:
    require(principal, "Operator")
    proposal = get(session, m.Proposal, proposal_id)
    if proposal.digest != proposal_digest(proposal):
        raise HTTPException(409, "Proposal parameters changed; create a new bound approval.")
    existing = session.scalar(
        select(m.PurchaseOrder).where(m.PurchaseOrder.proposal_id == proposal.id)
    )
    if existing:
        return existing
    revalidate_policy_binding(session, proposal)
    result = evaluate(session, proposal)
    if result.result == "DENIED":
        raise HTTPException(409, "Execution denied: " + " ".join(result.reasons))
    if result.result == "APPROVAL_REQUIRED":
        approval = session.scalar(select(m.Approval).where(m.Approval.proposal_id == proposal.id))
        if (
            approval is None
            or approval.status != "APPROVED"
            or approval.expires_at <= m.utcnow()
            or approval.digest != proposal.digest
        ):
            raise HTTPException(409, "A current, bound human approval is required.")
    claimed = session.scalar(
        update(m.Proposal)
        .where(m.Proposal.id == proposal.id, m.Proposal.status == "APPROVED")
        .values(status="EXECUTING")
        .returning(m.Proposal.id)
    )
    if claimed is None:
        raise HTTPException(409, "Proposal is not executable or is already being executed.")
    reserved = session.scalar(
        update(m.Budget)
        .where(
            m.Budget.id == proposal.budget_id,
            m.Budget.allocated_cents - m.Budget.reserved_cents >= proposal.total_cents,
        )
        .values(reserved_cents=m.Budget.reserved_cents + proposal.total_cents)
        .returning(m.Budget.id)
    )
    if reserved is None:
        raise HTTPException(409, "Budget changed; reservation refused.")
    capacity = session.scalar(
        update(m.Supplier)
        .where(
            m.Supplier.id == proposal.supplier_id,
            m.Supplier.capacity >= proposal.quantity,
            m.Supplier.approved.is_(True),
            m.Supplier.restricted.is_(False),
        )
        .values(capacity=m.Supplier.capacity - proposal.quantity)
        .returning(m.Supplier.id)
    )
    if capacity is None:
        raise HTTPException(409, "Supplier capacity or eligibility changed.")
    order = m.PurchaseOrder(
        proposal_id=proposal.id,
        supplier_id=proposal.supplier_id,
        total_cents=proposal.total_cents,
        status="ORDERED",
    )
    session.add(order)
    session.flush()
    session.add(
        m.OrderItem(order_id=order.id, product_id=proposal.product_id, quantity=proposal.quantity)
    )
    session.add(m.ExecutedAction(proposal_id=proposal.id, order_id=order.id, actor=principal.id))
    proposal.status = "EXECUTED"
    incident = get(session, m.Incident, proposal.incident_id)
    state(session, incident, "MONITORING")
    assessment = analysis(session, incident)
    option = next(
        option for option in assessment["options"] if option["quote_id"] == proposal.quote_id
    )
    session.add(
        m.Impact(
            incident_id=incident.id,
            at_risk_cents=assessment["at_risk_cents"],
            estimated_protected_cents=max(
                0, assessment["at_risk_cents"] - option["lost_revenue_cents"]
            ),
        )
    )
    audit(
        session,
        incident.id,
        principal.id,
        "system",
        f"Purchase order {order.id} created. Budget reserved atomically; awaiting goods.",
    )
    emit(session, incident, "PurchaseOrderCreated", {"order_id": order.id})
    session.commit()
    return order


def receive(session: Session, incident_id: str, principal: Principal) -> m.PurchaseOrder:
    require(principal, "Operator")
    incident = get(session, m.Incident, incident_id)
    proposal = session.scalar(select(m.Proposal).where(m.Proposal.incident_id == incident.id))
    if proposal is None:
        raise HTTPException(409, "No purchase proposal exists.")
    order = session.scalar(
        select(m.PurchaseOrder).where(m.PurchaseOrder.proposal_id == proposal.id)
    )
    if order is None:
        raise HTTPException(409, "Purchase order has not been executed.")
    if order.status == "RECEIVED":
        return order
    claimed = session.scalar(
        update(m.PurchaseOrder)
        .where(m.PurchaseOrder.id == order.id, m.PurchaseOrder.status == "ORDERED")
        .values(status="RECEIVED", received_at=m.utcnow())
        .returning(m.PurchaseOrder.id)
    )
    if claimed is None:
        raise HTTPException(409, "Goods receipt is already being processed.")
    targets: list[tuple[m.Inventory, int]] = []
    for country_id, short in shortfalls(session, incident):
        target = session.scalar(
            select(m.Inventory)
            .join(m.Warehouse)
            .where(
                m.Warehouse.country_id == country_id,
                m.Inventory.product_id == proposal.product_id,
            )
            .order_by(m.Inventory.id)
            .limit(1)
        )
        if target is None:
            raise HTTPException(409, "Affected warehouse inventory record is missing.")
        targets.append((target, short))
    if not targets:
        raise HTTPException(409, "No affected markets exist for receipt allocation.")
    # Fill each site's current shortfall first; any surplus is shared equally.
    remaining = proposal.quantity
    quantities = []
    for _, short in targets:
        quantities.append(min(short, remaining))
        remaining -= quantities[-1]
    for index, (target, _) in enumerate(targets):
        quantity = (
            quantities[index] + remaining // len(targets) + (index < remaining % len(targets))
        )
        session.execute(
            update(m.Inventory)
            .where(m.Inventory.id == target.id)
            .values(quantity=m.Inventory.quantity + quantity)
        )
    impact = session.scalar(select(m.Impact).where(m.Impact.incident_id == incident.id))
    if impact is None:
        raise HTTPException(409, "Execution impact record is missing.")
    impact.simulated_recovered_units = proposal.quantity
    state(session, incident, "RESOLVED")
    profile = industry(incident.industry_id)
    unit = scenario(incident.industry_id, incident.scenario_id).unit_label
    if profile.terms.action == "mitigation":
        outcome = f"Simulated recovery check verified {proposal.quantity} {unit} restored."
        source = "No live production system was changed."
    elif profile.terms.buffer == "capacity":
        outcome = f"Simulated activation of {proposal.quantity} {unit} recorded."
        source = "Capacity recovered."
    else:
        outcome = f"Simulated delivery of {proposal.quantity} {unit} received."
        source = "Inventory recovered."
    incident.summary = (
        f"{outcome} Order {order.id} recorded once. {source} "
        "Protected value remains an estimate from synthetic demand."
    )
    audit(session, incident.id, principal.id, "human", incident.summary)
    emit(session, incident, "GoodsReceived", {"order_id": order.id, "quantity": proposal.quantity})
    emit(session, incident, "IncidentResolved", {"incident_id": incident.id})
    session.commit()
    return order

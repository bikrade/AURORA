from collections.abc import Callable
from typing import Any
from uuid import UUID

from agent_framework import FunctionTool, tool
from fastapi.encoders import jsonable_encoder
from pydantic import JsonValue
from sqlalchemy import select
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.agents.contracts import EvidenceSnapshot, RoleId, ToolName
from aurora.industries import industry, scenario
from aurora.services import analysis, get, record_dict

SessionProvider = Callable[[], Session]
ROLE_TOOLS: dict[RoleId, tuple[ToolName, ...]] = {
    "chief-operating": ("get_incident_context", "get_specialist_results"),
    "supply-chain": ("get_inventory_assessment",),
    "procurement": ("get_supplier_options",),
    "finance": ("get_financial_assessment",),
}


def scenario_context(incident: m.Incident, role: RoleId) -> dict[str, Any]:
    profile = industry(incident.industry_id)
    selected = scenario(incident.industry_id, incident.scenario_id)
    specialist = profile.specialists.get(role)
    return {
        "industry": profile.name,
        "boundary": profile.boundary,
        "your_title": specialist.name if specialist else "Chief Operating",
        "your_responsibility": specialist.responsibility
        if specialist
        else "Plan, delegate and consolidate the specialist reports",
        "event": selected.event_type,
        "title": selected.title,
        "description": selected.description,
        "plan": selected.plan,
        "time_unit": selected.time_unit,
        "unit_label": selected.unit_label,
        "action": "response plan" if profile.terms.action == "mitigation" else "purchase",
    }


def evidence_snapshot(
    db: Session, role: RoleId, incident_id: str, name: ToolName
) -> EvidenceSnapshot:
    if name not in ROLE_TOOLS[role]:
        raise ValueError("The requested evidence is outside the role's tool allowlist.")
    incident = get(db, m.Incident, incident_id)
    assessment = analysis(db, incident)
    context = scenario_context(incident, role)
    data: Any
    if name == "get_incident_context":
        data = {
            "scenario": context,
            "incident": record_dict(incident),
            "recommended_quote_id": assessment["recommended_quote_id"],
        }
    elif name == "get_specialist_results":
        data = [
            {
                "role": record.agent_id,
                "findings": record.result["findings"],
                "recommendations": record.result["recommendations"],
                "risks": record.result["risks"],
                "quote_id": record.result["quote_id"],
            }
            for record in db.scalars(
                select(m.AgentExecution).where(
                    m.AgentExecution.incident_id == incident_id,
                    m.AgentExecution.agent_id != "chief-operating",
                    m.AgentExecution.status == "COMPLETED",
                )
            )
        ]
    elif name == "get_inventory_assessment":
        data = {
            "scenario": context,
            "product": assessment["product"],
            "markets": assessment["markets"],
            "at_risk_cents": assessment["at_risk_cents"],
        }
    elif name == "get_supplier_options":
        data = {"scenario": context, "options": assessment["options"]}
    else:
        budget_id = industry(incident.industry_id).budget_id
        data = {
            "scenario": context,
            "budget": record_dict(get(db, m.Budget, budget_id)),
            "options": assessment["options"],
            "recommended_quote_id": assessment["recommended_quote_id"],
            "methodology": assessment["methodology"],
        }
    return EvidenceSnapshot(evidence_id=UUID(m.new_id()), tool=name, data=jsonable_encoder(data))


def _role_tools(
    role: RoleId, read: Callable[[ToolName], dict[str, JsonValue]]
) -> list[FunctionTool]:

    def get_incident_context() -> dict[str, JsonValue]:
        return read("get_incident_context")

    def get_specialist_results() -> dict[str, JsonValue]:
        return read("get_specialist_results")

    def get_inventory_assessment() -> dict[str, JsonValue]:
        return read("get_inventory_assessment")

    def get_supplier_options() -> dict[str, JsonValue]:
        return read("get_supplier_options")

    def get_financial_assessment() -> dict[str, JsonValue]:
        return read("get_financial_assessment")

    functions = {
        function.__name__: function
        for function in (
            get_incident_context,
            get_specialist_results,
            get_inventory_assessment,
            get_supplier_options,
            get_financial_assessment,
        )
    }
    return [
        tool(
            functions[name],
            name=name,
            description=(
                f"Read authoritative synthetic operations evidence using {name}. No writes."
            ),
            max_invocations=1,
            max_invocation_exceptions=1,
        )
        for name in ROLE_TOOLS[role]
    ]


def tool_record(snapshot: EvidenceSnapshot, role: RoleId, incident_id: str) -> m.ToolExecution:
    return m.ToolExecution(
        id=str(snapshot.evidence_id),
        incident_id=incident_id,
        agent_id=role,
        name=snapshot.tool,
        evidence={"operation": "read", "data": snapshot.data},
    )


def role_tools(role: RoleId, incident_id: str, sessions: SessionProvider) -> list[FunctionTool]:
    def read(name: ToolName) -> dict[str, JsonValue]:
        with sessions() as db:
            snapshot = evidence_snapshot(db, role, incident_id, name)
            db.add(tool_record(snapshot, role, incident_id))
            db.commit()
        return {"evidence_id": str(snapshot.evidence_id), "data": snapshot.data}

    return _role_tools(role, read)


def snapshot_tools(
    role: RoleId, evidence: list[EvidenceSnapshot], used: set[UUID]
) -> list[FunctionTool]:
    by_name = {item.tool: item for item in evidence}
    if (
        set(by_name) != set(ROLE_TOOLS[role])
        or len(by_name) != len(evidence)
        or len({item.evidence_id for item in evidence}) != len(evidence)
    ):
        raise ValueError("The hosted evidence must match the exact role allowlist.")

    def read(name: ToolName) -> dict[str, JsonValue]:
        snapshot = by_name[name]
        used.add(snapshot.evidence_id)
        return {"evidence_id": str(snapshot.evidence_id), "data": snapshot.data}

    return _role_tools(role, read)

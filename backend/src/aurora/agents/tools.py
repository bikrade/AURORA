from collections.abc import Callable
from typing import Any

from agent_framework import FunctionTool, tool
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.agents.contracts import RoleId
from aurora.services import analysis, get, record_dict

SessionProvider = Callable[[], Session]
ROLE_TOOLS: dict[RoleId, tuple[str, ...]] = {
    "chief-operating": ("get_incident_context", "get_specialist_results"),
    "supply-chain": ("get_inventory_assessment",),
    "procurement": ("get_supplier_options",),
    "finance": ("get_financial_assessment",),
}


def role_tools(role: RoleId, incident_id: str, sessions: SessionProvider) -> list[FunctionTool]:
    def read(name: str) -> dict[str, Any]:
        with sessions() as db:
            incident = get(db, m.Incident, incident_id)
            assessment = analysis(db, incident)
            if name == "get_incident_context":
                data: Any = {
                    "incident": record_dict(incident),
                    "recommended_quote_id": assessment["recommended_quote_id"],
                }
            elif name == "get_specialist_results":
                data = [
                    record.result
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
                    "product": assessment["product"],
                    "markets": assessment["markets"],
                    "at_risk_cents": assessment["at_risk_cents"],
                }
            elif name == "get_supplier_options":
                data = {"options": assessment["options"]}
            elif name == "get_financial_assessment":
                budget = get(db, m.Budget, 1)
                data = {
                    "budget": record_dict(budget),
                    "options": assessment["options"],
                    "recommended_quote_id": assessment["recommended_quote_id"],
                    "methodology": assessment["methodology"],
                }
            else:
                raise ValueError("The role requested an unregistered read tool.")
            data = jsonable_encoder(data)
            evidence_id = m.new_id()
            db.add(
                m.ToolExecution(
                    id=evidence_id,
                    incident_id=incident_id,
                    agent_id=role,
                    name=name,
                    evidence={"operation": "read", "data": data},
                )
            )
            db.commit()
            return {"evidence_id": evidence_id, "data": data}

    def get_incident_context() -> dict[str, Any]:
        return read("get_incident_context")

    def get_specialist_results() -> dict[str, Any]:
        return read("get_specialist_results")

    def get_inventory_assessment() -> dict[str, Any]:
        return read("get_inventory_assessment")

    def get_supplier_options() -> dict[str, Any]:
        return read("get_supplier_options")

    def get_financial_assessment() -> dict[str, Any]:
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
            description=f"Read authoritative synthetic Retail evidence using {name}. No writes.",
            max_invocations=1,
            max_invocation_exceptions=1,
        )
        for name in ROLE_TOOLS[role]
    ]

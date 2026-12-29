from datetime import datetime
from typing import Any, Literal, TypedDict

from pydantic import BaseModel, ConfigDict, Field


class ScenarioInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_id: str = Field(min_length=8, max_length=36, pattern=r"^[a-zA-Z0-9-]+$")
    autonomy_level: Literal["L1", "L2", "L3", "L4"] = "L3"


class ProposalInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quote_id: int = Field(gt=0)
    budget_id: int = Field(default=1, gt=0)


class DecisionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    decision: Literal["APPROVED", "REJECTED"]
    digest: str = Field(min_length=64, max_length=64)


class PolicyResult(BaseModel):
    result: Literal["ALLOWED", "APPROVAL_REQUIRED", "DENIED"]
    policy_ids: list[str]
    reasons: list[str]
    required_role: Literal["Manager Approver", "Executive Approver"] | None = None


class AgentResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    agent_id: str
    incident_id: str
    task_id: str
    status: Literal["COMPLETED"]
    findings: list[str]
    evidence: list[str]
    recommendations: list[str]
    risks: list[str]
    next_actions: list[str]
    quote_id: int | None = None
    timestamp: datetime


class Page(BaseModel):
    items: list[dict[str, Any]]
    total: int
    page: int
    page_size: int


class MarketData(TypedDict):
    country_id: int
    country: str
    code: str
    stock: int
    daily_demand: int
    recent_daily_quantity: int | None
    coverage_days: str


class SupplierOption(TypedDict):
    quote_id: int
    supplier_id: int
    supplier: str
    country: str
    response: str | None
    total_cents: int
    lead_days: int
    quantity: int
    reliability_bps: int
    lost_revenue_cents: int
    business_cost_cents: int
    eligible: bool

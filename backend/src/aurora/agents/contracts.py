from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, JsonValue, StringConstraints

RoleId = Literal["chief-operating", "supply-chain", "procurement", "finance"]
SPECIALISTS: tuple[RoleId, ...] = ("supply-chain", "procurement", "finance")
ROLES: tuple[RoleId, ...] = (*SPECIALISTS, "chief-operating")
Finding = Annotated[str, StringConstraints(min_length=1, max_length=500)]
ToolName = Literal[
    "get_incident_context",
    "get_specialist_results",
    "get_inventory_assessment",
    "get_supplier_options",
    "get_financial_assessment",
]


class RoleInvocation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    incident_id: UUID


class RoleReport(BaseModel):
    model_config = ConfigDict(extra="forbid")
    findings: list[Finding] = Field(min_length=1, max_length=5)
    evidence: list[UUID] = Field(min_length=1, max_length=4)
    recommendations: list[Finding] = Field(max_length=3)
    risks: list[Finding] = Field(max_length=3)
    next_actions: list[Finding] = Field(max_length=3)
    quote_id: int | None = Field(default=None, gt=0)


class EvidenceSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    evidence_id: UUID
    tool: ToolName
    data: JsonValue


class RoleInference(BaseModel):
    model_config = ConfigDict(extra="forbid")
    report: RoleReport
    response_id: str = Field(min_length=1, max_length=300)
    duration_ms: int = Field(ge=0)
    usage: dict[str, int] | None = Field(default=None, max_length=8)


class HostedInvocation(RoleInvocation):
    expected_version: str = Field(min_length=1, max_length=80)
    expected_commit: str = Field(pattern=r"^[a-f0-9]{40}$")
    autonomy_level: Literal[1, 2, 3, 4]
    evidence: list[EvidenceSnapshot] = Field(min_length=1, max_length=2)


class HostedResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    incident_id: UUID
    role: RoleId
    version: str = Field(min_length=1, max_length=80)
    commit: str = Field(pattern=r"^[a-f0-9]{40}$")
    inference: RoleInference
    used_evidence: list[UUID] = Field(min_length=1, max_length=2)

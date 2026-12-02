from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

RoleId = Literal["chief-operating", "supply-chain", "procurement", "finance"]
SPECIALISTS: tuple[RoleId, ...] = ("supply-chain", "procurement", "finance")
ROLES: tuple[RoleId, ...] = (*SPECIALISTS, "chief-operating")
Finding = Annotated[str, StringConstraints(min_length=1, max_length=500)]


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

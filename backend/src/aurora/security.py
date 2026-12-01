from dataclasses import dataclass
from typing import Literal

from fastapi import HTTPException, Request

Role = Literal["Viewer", "Operator", "Manager Approver", "Executive Approver", "Administrator"]


@dataclass(frozen=True)
class Principal:
    id: str
    role: Role


def local_principal(request: Request) -> Principal:
    host = request.client.host if request.client else ""
    if host not in {"127.0.0.1", "::1", "localhost", "testclient"}:
        raise HTTPException(403, "Local development authentication is restricted to loopback.")
    return Principal("local-developer", "Administrator")


def require(principal: Principal, *roles: Role) -> None:
    if principal.role not in roles and principal.role != "Administrator":
        raise HTTPException(403, "Your role is not authorized for this action.")

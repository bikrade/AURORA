import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal, TypeGuard
from uuid import UUID

import jwt
from fastapi import HTTPException, Request
from jwt import PyJWK, PyJWKClient
from jwt.exceptions import (
    InvalidKeyError,
    InvalidTokenError,
    PyJWKClientError,
    PyJWKError,
    PyJWKSetError,
)

from aurora.config import settings

Role = Literal["Viewer", "Operator", "Manager Approver", "Executive Approver", "Administrator"]
logger = logging.getLogger("aurora.security")


@dataclass(frozen=True)
class Principal:
    id: str
    role: Role
    roles: frozenset[Role] = frozenset()
    kind: Literal["human", "workload"] = "human"

    def __post_init__(self) -> None:
        if not self.roles:
            object.__setattr__(self, "roles", frozenset({self.role}))
        elif self.role not in self.roles:
            raise ValueError("The primary role must be an assigned role.")


def local_principal(request: Request) -> Principal:
    host = request.client.host if request.client else ""
    if settings().environment != "local" or host not in {
        "127.0.0.1",
        "::1",
        "localhost",
        "testclient",
    }:
        raise HTTPException(403, "Local development authentication is restricted to loopback.")
    return Principal("local-developer", "Administrator")


class _EntraJWKClient(PyJWKClient):
    def get_signing_keys(self, refresh: bool = False) -> list[PyJWK]:
        try:
            return super().get_signing_keys(refresh)
        except (
            PyJWKClientError,
            PyJWKError,
            PyJWKSetError,
            InvalidKeyError,
            ValueError,
            TypeError,
            KeyError,
            OSError,
        ) as error:
            logger.warning("Entra signing keys unavailable (%s).", type(error).__name__)
            raise HTTPException(503, "Authentication service is unavailable.") from None


@lru_cache(maxsize=4)
def entra_jwks_client(tenant_id: UUID) -> PyJWKClient:
    return _EntraJWKClient(
        f"https://login.microsoftonline.com/{tenant_id}/discovery/v2.0/keys",
        cache_keys=False,
        cache_jwk_set=True,
        lifespan=300,
        timeout=5,
    )


def _invalid_credentials() -> HTTPException:
    return HTTPException(
        401, "Invalid or missing bearer credentials.", headers={"WWW-Authenticate": "Bearer"}
    )


def _is_role(value: str) -> TypeGuard[Role]:
    return value in {
        "Viewer",
        "Operator",
        "Manager Approver",
        "Executive Approver",
        "Administrator",
    }


def authenticated_principal(request: Request) -> Principal:
    config = settings()
    if config.environment == "local":
        return local_principal(request)
    tenant_id = config.entra_tenant_id
    if tenant_id is None or not config.entra_api_audience:
        logger.error("Entra authentication configuration is unavailable.")
        raise HTTPException(503, "Authentication service is unavailable.")
    authorization = request.headers.getlist("authorization")
    parts = authorization[0].split() if len(authorization) == 1 else []
    if len(parts) != 2 or parts[0].lower() != "bearer" or len(parts[1]) > 16384:
        raise _invalid_credentials()
    token = parts[1]
    try:
        header = jwt.get_unverified_header(token)
    except InvalidTokenError:
        raise _invalid_credentials() from None
    kid = header.get("kid")
    if header.get("alg") != "RS256" or not isinstance(kid, str) or not kid or len(kid) > 256:
        raise _invalid_credentials()
    try:
        signing_key = entra_jwks_client(tenant_id).get_signing_key(kid)
    except PyJWKClientError:
        raise _invalid_credentials() from None
    if signing_key.key_type != "RSA" or signing_key.algorithm_name != "RS256":
        logger.warning("Entra signing key does not support RS256.")
        raise HTTPException(503, "Authentication service is unavailable.")
    try:
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=config.entra_api_audience,
            issuer=f"https://login.microsoftonline.com/{tenant_id}/v2.0",
            options={
                "require": ["iss", "aud", "exp", "nbf", "iat", "tid", "oid", "ver"],
                "strict_aud": True,
            },
        )
    except (InvalidTokenError, ValueError, TypeError, OverflowError):
        raise _invalid_credentials() from None
    if claims.get("tid") != str(tenant_id) or claims.get("ver") != "2.0":
        raise _invalid_credentials()
    if any(type(claims.get(name)) is not int for name in ("exp", "nbf", "iat")):
        raise _invalid_credentials()
    oid = claims.get("oid")
    if not isinstance(oid, str):
        raise _invalid_credentials()
    try:
        object_id = UUID(oid)
    except ValueError:
        raise _invalid_credentials() from None
    if object_id.int == 0:
        raise _invalid_credentials()
    scopes = claims.get("scp")
    if (
        claims.get("idtyp") not in (None, "user")
        or not isinstance(scopes, str)
        or not scopes.strip()
    ):
        raise HTTPException(403, "A delegated human identity is required.")
    if "access_as_user" not in scopes.split():
        raise HTTPException(403, "The access_as_user delegated API scope is required.")
    role_claim = claims.get("roles", [])
    if not isinstance(role_claim, list) or any(not isinstance(role, str) for role in role_claim):
        raise _invalid_credentials()
    canonical = {
        "Manager.Approver": "Manager Approver",
        "Executive.Approver": "Executive Approver",
    }
    assigned: set[Role] = set()
    for role in role_claim:
        if isinstance(role, str):
            normalized = canonical.get(role, role)
            if _is_role(normalized):
                assigned.add(normalized)
    roles = frozenset(assigned)
    if not roles:
        raise HTTPException(403, "No authorized application role is assigned.")
    return Principal(str(object_id), sorted(roles)[0], roles=roles)


def require(principal: Principal, *roles: Role) -> None:
    if principal.kind != "human" and any(
        role in {"Manager Approver", "Executive Approver", "Administrator"} for role in roles
    ):
        raise HTTPException(403, "A human identity is required for this action.")
    if not principal.roles.intersection(roles) and "Administrator" not in principal.roles:
        raise HTTPException(403, "Your role is not authorized for this action.")

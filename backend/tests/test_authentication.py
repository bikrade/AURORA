import json
import time
import urllib.request
from collections.abc import Iterator
from io import BytesIO
from urllib.error import URLError
from uuid import UUID

import jwt
import pytest
from aurora import security
from aurora.config import Settings
from aurora.security import Principal, authenticated_principal, local_principal, require
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException, Request
from pydantic import ValidationError
from pytest import LogCaptureFixture, MonkeyPatch

TENANT = UUID("11111111-1111-4111-8111-111111111111")
AUDIENCE = "22222222-2222-4222-8222-222222222222"
OBJECT_ID = "33333333-3333-4333-8333-333333333333"
JWKS_URI = f"https://login.microsoftonline.com/{TENANT}/discovery/v2.0/keys"


@pytest.fixture(scope="module")
def signing_key() -> rsa.RSAPrivateKey:
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def access_token(
    signing_key: rsa.RSAPrivateKey,
    overrides: dict[str, object] | None = None,
    *,
    kid: str = "test-key",
) -> str:
    now = int(time.time())
    claims: dict[str, object] = {
        "iss": f"https://login.microsoftonline.com/{TENANT}/v2.0",
        "aud": AUDIENCE,
        "tid": str(TENANT),
        "oid": OBJECT_ID,
        "ver": "2.0",
        "iat": now - 30,
        "nbf": now - 30,
        "exp": now + 300,
        "scp": "access_as_user",
        "roles": ["Operator"],
    }
    claims.update(overrides or {})
    return jwt.encode(
        claims,
        signing_key,
        algorithm="RS256",
        headers={"kid": kid, "jku": "https://untrusted.invalid/keys"},
    )


def request(
    authorization: str | None = None,
    *,
    host: str = "198.51.100.10",
    headers: tuple[tuple[str, str], ...] = (),
) -> Request:
    values = [(key.lower().encode(), value.encode()) for key, value in headers]
    if authorization is not None:
        values.append((b"authorization", authorization.encode()))
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": values,
            "client": (host, 49152),
        }
    )


class JWKSTransport:
    def __init__(self, public_key: dict[str, object]) -> None:
        self.payload = json.dumps({"keys": [public_key]}).encode()
        self.calls: list[str] = []
        self.error: URLError | None = None

    def open(self, req: urllib.request.Request, timeout: float) -> BytesIO:
        assert req.full_url == JWKS_URI
        assert timeout == 5
        self.calls.append(req.full_url)
        if self.error is not None:
            raise self.error
        return BytesIO(self.payload)


@pytest.fixture
def entra(monkeypatch: MonkeyPatch, signing_key: rsa.RSAPrivateKey) -> Iterator[JWKSTransport]:
    config = Settings(
        environment="azure",
        entra_tenant_id=TENANT,
        entra_api_audience=AUDIENCE,
        allowed_hosts=("aurora.example.com",),
        allowed_origins=("https://aurora.example.com",),
    )
    monkeypatch.setattr(security, "settings", lambda: config)
    public_key = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(signing_key.public_key()))
    public_key.update(kid="test-key", use="sig", alg="RS256")
    transport = JWKSTransport(public_key)
    monkeypatch.setattr(urllib.request, "build_opener", lambda *handlers: transport)
    monkeypatch.setattr(urllib.request, "urlopen", transport.open)
    security.entra_jwks_client.cache_clear()
    yield transport
    security.entra_jwks_client.cache_clear()


def test_entra_uses_verified_membership_and_fixed_cached_jwks(
    entra: JWKSTransport, signing_key: rsa.RSAPrivateKey
) -> None:
    token = access_token(signing_key, {"roles": ["Viewer", "Manager Approver", "Operator"]})
    principal = authenticated_principal(
        request(
            f"Bearer {token}",
            headers=(
                ("X-Role", "Administrator"),
                ("X-MS-CLIENT-PRINCIPAL", '{"roles":["Administrator"]}'),
            ),
        )
    )
    assert principal.id == OBJECT_ID
    assert principal.kind == "human"
    assert principal.roles == {"Viewer", "Manager Approver", "Operator"}
    require(principal, "Operator")
    require(principal, "Manager Approver")
    for role in ("Executive Approver", "Administrator"):
        with pytest.raises(HTTPException) as error:
            require(principal, role)
        assert error.value.status_code == 403
    assert authenticated_principal(request(f"bearer {token}")) == principal
    assert entra.calls == [JWKS_URI]


def test_entra_accepts_exact_application_role_values_without_trusting_headers(
    entra: JWKSTransport, signing_key: rsa.RSAPrivateKey
) -> None:
    token = access_token(signing_key, {"roles": ["Operator", "Executive.Approver"]})
    principal = authenticated_principal(request(f"Bearer {token}"))
    assert principal.roles == {"Operator", "Executive Approver"}
    require(principal, "Executive Approver")


@pytest.mark.parametrize(
    "overrides,status",
    [
        ({"aud": "another-api"}, 401),
        ({"tid": "44444444-4444-4444-8444-444444444444"}, 401),
        ({"iss": "https://untrusted.invalid/v2.0"}, 401),
        ({"ver": "1.0"}, 401),
        ({"exp": 1}, 401),
        ({"nbf": 4102444800}, 401),
        ({"exp": None}, 401),
        ({"nbf": True}, 401),
        ({"nbf": []}, 401),
        ({"oid": "not-an-object-id"}, 401),
        ({"oid": "00000000-0000-0000-0000-000000000000"}, 401),
        ({"roles": "Administrator"}, 401),
        ({"roles": [123]}, 401),
        ({"roles": []}, 403),
        ({"roles": ["Unknown", "operator"]}, 403),
        ({"idtyp": "app", "roles": ["Administrator"]}, 403),
        ({"idtyp": ["user"]}, 403),
        ({"scp": None, "roles": ["Executive Approver"]}, 403),
        ({"scp": ""}, 403),
        ({"scp": "read_only"}, 403),
    ],
)
def test_entra_rejects_invalid_claims_and_nonhuman_approvers(
    entra: JWKSTransport,
    signing_key: rsa.RSAPrivateKey,
    overrides: dict[str, object],
    status: int,
) -> None:
    with pytest.raises(HTTPException) as error:
        authenticated_principal(request(f"Bearer {access_token(signing_key, overrides)}"))
    assert error.value.status_code == status


def test_entra_rejects_signature_algorithm_and_unknown_key(
    entra: JWKSTransport, signing_key: rsa.RSAPrivateKey
) -> None:
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    tokens = [
        access_token(other_key),
        access_token(signing_key, kid="unknown"),
        jwt.encode({"roles": ["Administrator"]}, "x" * 64, algorithm="HS256"),
    ]
    for token in tokens:
        with pytest.raises(HTTPException) as error:
            authenticated_principal(request(f"Bearer {token}"))
        assert error.value.status_code == 401
        assert error.value.headers == {"WWW-Authenticate": "Bearer"}


@pytest.mark.parametrize(
    "authorization",
    [None, "", "Basic credentials", "Bearer malformed", "Bearer a b", "Bearer " + "x" * 16385],
)
def test_entra_does_not_accept_header_spoofing_or_malformed_credentials(
    entra: JWKSTransport, authorization: str | None
) -> None:
    with pytest.raises(HTTPException) as error:
        authenticated_principal(
            request(
                authorization,
                host="127.0.0.1",
                headers=(
                    ("X-Role", "Administrator"),
                    ("X-MS-CLIENT-PRINCIPAL", '{"roles":["Administrator"]}'),
                ),
            )
        )
    assert error.value.status_code == 401
    assert entra.calls == []


def test_duplicate_bearer_headers_are_rejected(
    entra: JWKSTransport, signing_key: rsa.RSAPrivateKey
) -> None:
    bearer = f"Bearer {access_token(signing_key)}"
    with pytest.raises(HTTPException) as error:
        authenticated_principal(request(bearer, headers=(("Authorization", bearer),)))
    assert error.value.status_code == 401
    assert entra.calls == []


@pytest.mark.parametrize("failure", ["network", "json", "empty-keys", "wrong-key-type"])
def test_jwks_failures_are_unavailable_and_redacted(
    entra: JWKSTransport,
    signing_key: rsa.RSAPrivateKey,
    caplog: LogCaptureFixture,
    failure: str,
) -> None:
    token = access_token(signing_key)
    if failure == "network":
        entra.error = URLError("private-provider-details")
    elif failure == "wrong-key-type":
        entra.payload = json.dumps(
            {"keys": [{"kty": "oct", "k": "c2VjcmV0", "alg": "HS256", "kid": "test-key"}]}
        ).encode()
    else:
        entra.payload = b"private-provider-details" if failure == "json" else b'{"keys":[]}'
    with pytest.raises(HTTPException) as error:
        authenticated_principal(request(f"Bearer {token}"))
    assert error.value.status_code == 503
    assert error.value.detail == "Authentication service is unavailable."
    assert "private-provider-details" not in caplog.text
    assert token not in caplog.text


def test_local_adapter_remains_loopback_only_and_disabled_in_azure(
    entra: JWKSTransport, monkeypatch: MonkeyPatch
) -> None:
    with pytest.raises(HTTPException) as error:
        local_principal(request(host="127.0.0.1"))
    assert error.value.status_code == 403
    monkeypatch.setattr(security, "settings", lambda: Settings())
    assert authenticated_principal(request(host="127.0.0.1")) == Principal(
        "local-developer", "Administrator"
    )
    with pytest.raises(HTTPException) as error:
        authenticated_principal(
            request(host="198.51.100.10", headers=(("X-Forwarded-For", "127.0.0.1"),))
        )
    assert error.value.status_code == 403


def test_internal_workloads_cannot_use_an_admin_role_to_approve() -> None:
    workload = Principal("test-worker", "Administrator", kind="workload")
    with pytest.raises(HTTPException) as error:
        require(workload, "Executive Approver")
    assert error.value.status_code == 403


def test_azure_settings_require_explicit_nonwildcard_identity_and_ingress() -> None:
    with pytest.raises(ValidationError):
        Settings(environment="azure")
    with pytest.raises(ValidationError):
        Settings(
            environment="azure",
            entra_tenant_id=TENANT,
            entra_api_audience=AUDIENCE,
        )
    for field, value in [
        ("entra_tenant_id", "common"),
        ("entra_api_audience", "*"),
        ("allowed_hosts", ("*.example.com",)),
        ("allowed_origins", ("http://aurora.example.com",)),
    ]:
        values: dict[str, object] = {
            "environment": "azure",
            "entra_tenant_id": TENANT,
            "entra_api_audience": AUDIENCE,
            "allowed_hosts": ("aurora.example.com",),
            "allowed_origins": ("https://aurora.example.com",),
        }
        values[field] = value
        with pytest.raises(ValidationError):
            Settings(**values)

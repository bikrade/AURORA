import asyncio
from uuid import UUID, uuid4

import pytest
from aurora import models as m
from aurora.agents.contracts import HostedInvocation, HostedResult, RoleInference, RoleReport
from aurora.agents.runtime import run_role
from aurora.config import settings
from aurora.connected import role_server
from aurora.connected.config import HostedSettings
from aurora.security import Principal
from aurora.services import activate
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session, sessionmaker

COMMIT = "a" * 40


def inference(evidence_id: UUID) -> RoleInference:
    return RoleInference(
        report=RoleReport(
            findings=["Test-only evidence from the assigned read tool."],
            evidence=[evidence_id],
            recommendations=[],
            risks=[],
            next_actions=[],
        ),
        response_id="test-only-response",
        duration_ms=20,
    )


def test_hosted_protocol_is_stateless_fixed_role_and_only_returns_invoked_evidence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        role_server,
        "hosted_settings",
        lambda: HostedSettings(role_id="finance", role_version="2.1.0", release_commit=COMMIT),
    )
    evidence_id = uuid4()
    request = {
        "incident_id": str(uuid4()),
        "expected_version": "2.1.0",
        "expected_commit": COMMIT,
        "autonomy_level": 1,
        "evidence": [
            {"tool": "get_financial_assessment", "evidence_id": str(evidence_id), "data": {}}
        ],
    }

    async def test_only_infer(incident_id, role, autonomy, tools, **kwargs):
        assert incident_id == request["incident_id"] and role == "finance" and autonomy == 1
        assert kwargs["azure"] is True
        assert [tool.name for tool in tools] == ["get_financial_assessment"]
        result = await tools[0].invoke(arguments={}, skip_parsing=True)
        assert result["evidence_id"] == str(evidence_id)
        return inference(evidence_id)

    monkeypatch.setattr(role_server, "infer_role", test_only_infer)
    with TestClient(role_server.app) as client:
        assert client.get("/readiness").json()["role"] == "finance"
        assert (
            client.post("/invocations", json={**request, "expected_commit": "b" * 40}).status_code
            == 409
        )
        wrong_scope = [{**request["evidence"][0], "tool": "get_inventory_assessment"}]
        assert (
            client.post("/invocations", json={**request, "evidence": wrong_scope}).status_code
            == 422
        )
        result = client.post("/invocations", json=request)
        assert result.status_code == 200
        assert HostedResult.model_validate(result.json()).used_evidence == [evidence_id]


def test_published_role_persists_only_actual_invocations_and_rejects_mismatched_results(
    db: Session,
    db_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    config = settings()
    monkeypatch.setattr(config, "environment", "azure")
    monkeypatch.setattr(config, "foundry_project_endpoint", "https://example.invalid/project")
    monkeypatch.setattr(config, "foundry_model", "test-only-model")
    incident = activate(db, m.new_id(), Principal("operator", "Operator"), autonomy_level=1)
    calls = 0

    async def fake_host(body: HostedInvocation) -> HostedResult:
        nonlocal calls
        calls += 1
        evidence = body.evidence[0].evidence_id
        return HostedResult(
            incident_id=uuid4() if calls == 1 else body.incident_id,
            role="chief-operating",
            version=body.expected_version,
            commit=body.expected_commit,
            inference=inference(evidence),
            used_evidence=[evidence],
        )

    def run() -> dict:
        return asyncio.run(
            run_role(
                incident.id,
                "chief-operating",
                sessions=sessionmaker(db_engine, expire_on_commit=False),
                hosted_call=fake_host,
                role_release=("2.1.0", COMMIT),
            )
        )

    with pytest.raises(HTTPException) as failed:
        run()
    assert failed.value.status_code == 503
    assert db.scalar(select(func.count()).select_from(m.ToolExecution)) == 0
    result = run()
    assert run() == result and calls == 2
    db.expire_all()
    tools = list(db.scalars(select(m.ToolExecution)))
    assert len(tools) == 1 and tools[0].id == result["evidence"][0]
    assert result["hosted_release"] == {"version": "2.1.0", "commit": COMMIT}
    assert db.scalar(select(func.count()).select_from(m.Proposal)) == 0

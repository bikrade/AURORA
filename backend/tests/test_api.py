from uuid import UUID

from aurora.api import app
from aurora.catalog import scenario_catalog
from aurora.config import settings
from aurora.models import BusinessEvent, Quote
from aurora.security import Principal, authenticated_principal
from fastapi.testclient import TestClient
from pytest import MonkeyPatch
from sqlalchemy import delete
from sqlalchemy.orm import Session


def test_health_identifies_configured_data_provenance(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    assert client.get("/api/health").json()["data"] == "synthetic"
    monkeypatch.setattr(settings(), "data_source", "enterprise")
    assert client.get("/api/health").json()["data"] == "enterprise"


def test_readiness_distinguishes_confirmed_local_data_from_cloud_configuration(
    client: TestClient, monkeypatch: MonkeyPatch, db: Session
) -> None:
    monkeypatch.setattr(settings(), "foundry_project_endpoint", "https://example.invalid")
    response = client.get("/api/readiness")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    evidence = response.json()
    assert (evidence["schema_version"], evidence["deployment_status"]) == (1, "local-only")
    assert evidence["data_source"] == "synthetic"
    assert evidence["available_scenarios"] == [
        {"industry_id": "retail", "scenario_id": "supplier-disruption"}
    ]
    checks = {check["id"]: check["status"] for check in evidence["checks"]}
    assert checks["local-data"] == "ready"
    assert checks["foundry-model"] == checks["agent-365"] == "not-configured"
    assert "example.invalid" not in response.text

    db.execute(delete(Quote))
    db.commit()
    degraded = client.get("/api/readiness").json()
    assert not degraded["available_scenarios"]
    assert (
        next(check for check in degraded["checks"] if check["id"] == "local-data")["status"]
        == "degraded"
    )


def test_readiness_is_not_exposed_to_remote_clients() -> None:
    with TestClient(app, client=("198.51.100.10", 49152)) as remote_client:
        response = remote_client.get("/api/readiness", headers={"X-Role": "Administrator"})
    assert response.status_code == 403
    assert "checks" not in response.json()


def test_cloud_api_never_uses_loopback_identity_or_local_readiness(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    monkeypatch.setattr(settings(), "environment", "azure")
    monkeypatch.setattr(settings(), "entra_tenant_id", UUID("16b3c013-d300-468d-ac64-7eda0820b6d3"))
    monkeypatch.setattr(settings(), "entra_api_audience", "api://test-only-api")
    assert client.get("/api/me", headers={"X-Role": "Administrator"}).status_code == 401
    assert client.get("/api/health").status_code == 401
    assert client.get("/healthz").json() == {"status": "ok", "component": "api"}
    app.dependency_overrides[authenticated_principal] = lambda: Principal("entra-user", "Operator")
    try:
        response = client.get("/api/readiness")
        assert response.status_code == 503
        assert "local rehearsal is not a cloud readiness substitute" in response.json()["detail"]
    finally:
        app.dependency_overrides.pop(authenticated_principal)


def test_local_event_uses_the_shared_scenario_catalog(client: TestClient, db: Session) -> None:
    event_id = "catalog-rehearsal"
    response = client.post("/api/scenarios/supplier-disruption", json={"event_id": event_id})
    assert response.status_code == 200
    expected = scenario_catalog.industries["retail"].scenarios["supplier-disruption"]
    event = db.get(BusinessEvent, event_id)
    assert event is not None
    assert event.event_type == expected.event_type
    assert expected.time_unit == "day"
    assert all(
        list(industry.scenarios) == list(scenario_catalog.industries["retail"].scenarios)
        for industry in scenario_catalog.industries.values()
    )


def test_enterprise_pagination_search_and_overview(client: TestClient) -> None:
    page = client.get("/api/enterprise/products?page=2&page_size=25").json()
    assert page["total"] == 500
    assert len(page["items"]) == 25
    assert page["items"][0]["id"] == 26
    match = client.get("/api/enterprise/products?q=Smart").json()
    assert match["total"] == 1
    overview = client.get("/api/overview").json()
    assert overview["revenue_cents"] > 0
    assert len(overview["markets"]) == 6
    assert overview["completed_actions"] == 0


def test_api_flow_and_errors(client: TestClient) -> None:
    incident = client.post(
        "/api/scenarios/supplier-disruption", json={"event_id": "api-flow-event"}
    ).json()
    proposal_response = client.post(
        f"/api/incidents/{incident['id']}/proposals", json={"quote_id": 1}
    )
    assert proposal_response.status_code == 200
    proposal = proposal_response.json()
    assert client.post(f"/api/proposals/{proposal['id']}/execute").status_code == 409
    approval = client.get("/api/approvals").json()[0]
    assert (
        client.post(
            f"/api/approvals/{approval['id']}/decision",
            json={
                "decision": "APPROVED",
                "digest": approval["digest"],
            },
        ).status_code
        == 200
    )
    assert client.post(f"/api/proposals/{proposal['id']}/execute").status_code == 200
    assert client.post(f"/api/incidents/{incident['id']}/goods-received").status_code == 200
    assert client.get(f"/api/incidents/{incident['id']}").json()["status"] == "RESOLVED"
    assert client.get("/api/enterprise/products?page_size=500").status_code == 422
    assert client.get("/api/enterprise/products?sort=drop").status_code == 422
    assert client.get("/api/enterprise/unknown").status_code == 404


def test_development_auth_does_not_trust_roles_or_cross_site_requests(client: TestClient) -> None:
    assert client.get("/api/me", headers={"X-Role": "Viewer"}).json()["role"] == "Administrator"
    assert (
        client.post(
            "/api/scenarios/supplier-disruption",
            json={"event_id": "cross-site-event"},
            headers={"Origin": "https://attacker.invalid"},
        ).status_code
        == 403
    )
    assert client.get("/api/health", headers={"Host": "attacker.invalid"}).status_code == 400
    assert client.get("/api/health").json()["foundry_verified"] is False

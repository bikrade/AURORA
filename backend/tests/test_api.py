from aurora.config import settings
from fastapi.testclient import TestClient
from pytest import MonkeyPatch


def test_health_identifies_configured_data_provenance(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    assert client.get("/api/health").json()["data"] == "synthetic"
    monkeypatch.setattr(settings(), "data_source", "enterprise")
    assert client.get("/api/health").json()["data"] == "enterprise"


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

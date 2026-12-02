import pytest

from connected.activation import verify_build


def test_rollback_uses_the_old_artifact_and_the_actual_newly_activated_revision() -> None:
    old_artifact = {
        "commit": "a" * 40,
        "build_id": "gha-42-1",
        "version": "2.1.0",
        "source_ref": "refs/heads/main",
    }
    candidate = {**old_artifact, "tenant": "test-tenant", "spa": "test-spa", "audience": "test-api"}
    build = {
        **old_artifact,
        "environment": "connected",
        "verification": "github-actions",
        "source_dirty": False,
    }
    runtime = {
        "environment": "connected",
        "revision": "ca-aurora-connected-web--rollback-44",
        "tenantId": "test-tenant",
        "clientId": "test-spa",
        "scope": "api://test-api/access_as_user",
    }
    verify_build(candidate, build, runtime, runtime["revision"])
    with pytest.raises(RuntimeError, match="visible artifact"):
        verify_build(candidate, {**build, "build_id": "gha-44-1"}, runtime, runtime["revision"])
    with pytest.raises(RuntimeError, match="serving revision"):
        verify_build(candidate, build, runtime, "ca-aurora-connected-web--not-serving")
    with pytest.raises(RuntimeError, match="runtime identity"):
        verify_build(candidate, build, {**runtime, "clientId": "foreign"}, runtime["revision"])

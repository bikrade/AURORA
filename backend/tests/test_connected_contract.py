from unittest.mock import Mock

import pytest
from aurora.config import settings
from aurora.connected import api
from aurora.connected.initialize import grant_user, require_safe_target
from fastapi import Response
from sqlalchemy.orm import Session


def test_runtime_returns_numeric_evidence_counts_before_first_workflow(
    db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    config = settings()
    monkeypatch.setattr(config, "environment", "azure")
    response = Response()
    from aurora.security import Principal

    principal = Principal("test-only-reader", "Viewer")
    result = api.runtime(db, principal, response)
    assert result["recorded_role_executions"] == 0
    assert result["quarantined_outbox_events"] == 0
    assert result["status"] == "acceptance-required"
    assert response.headers["Cache-Control"] == "no-store"
    assert len(result["available_scenarios"]) == 18
    assert {"industry_id": "banking", "scenario_id": "demand-surge"} in result[
        "available_scenarios"
    ]


def test_only_the_worker_sql_identity_can_write_role_and_tool_records() -> None:
    for purpose in ("api", "worker"):
        connection = Mock()
        connection.execute.return_value.scalar.return_value = None
        grant_user(
            connection,
            f"aurora-connected-{purpose}",
            "00112233-4455-6677-8899-aabbccddeeff",
            purpose,
        )
        statements = [str(call.args[0]) for call in connection.execute.call_args_list]
        assert (
            f"CREATE USER [aurora-connected-{purpose}] "
            "WITH SID=0x33221100554477668899aabbccddeeff, TYPE=E"
        ) in statements
        for table in ("agent_executions", "tool_executions"):
            granted = any(
                f"GRANT INSERT, UPDATE ON OBJECT::[{table}]" in statement
                for statement in statements
            )
            assert granted == (purpose == "worker")
        if purpose == "api":
            assert not any(
                "GRANT INSERT, UPDATE ON OBJECT::[procurement_budgets]" in statement
                for statement in statements
            )


@pytest.mark.parametrize(
    "tables,marker",
    [({"alembic_version"}, None), ({"countries"}, "industries-20261229-v1"), (set(), "stale")],
)
def test_first_seed_refuses_remaining_schema_or_marker(
    tables: set[str], marker: str | None
) -> None:
    with pytest.raises(RuntimeError, match="empty, unmarked target"):
        require_safe_target(tables, marker, first_seed=True)
    require_safe_target(set(), None, first_seed=True)

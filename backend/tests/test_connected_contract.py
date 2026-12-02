from unittest.mock import Mock

import pytest
from aurora import models as m
from aurora.config import settings
from aurora.connected import api
from aurora.connected.initialize import grant_user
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
    assert result["available_scenarios"] == [
        {"industry_id": "retail", "scenario_id": "supplier-disruption"}
    ]


def test_only_the_worker_sql_identity_can_write_role_and_tool_records() -> None:
    for purpose in ("api", "worker"):
        connection = Mock()
        connection.execute.return_value.scalar.return_value = None
        grant_user(connection, f"aurora-connected-{purpose}", m.new_id(), purpose)
        statements = [str(call.args[0]) for call in connection.execute.call_args_list]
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

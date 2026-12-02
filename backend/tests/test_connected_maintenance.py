import pytest
from aurora import models as m
from aurora.config import settings
from aurora.connected.acceptance import set_maintenance
from aurora.connected.admission import require_admission
from aurora.connected.models import RuntimeGate
from aurora.security import Principal
from aurora.services import activate
from fastapi import HTTPException
from sqlalchemy.orm import Session


def test_rollback_gate_rejects_pending_work_and_does_not_leave_writes_paused(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings(), "environment", "azure")
    db.add(RuntimeGate(id=1))
    db.commit()
    activate(db, m.new_id(), Principal("test-operator", "Operator"), autonomy_level=3)
    with pytest.raises(RuntimeError, match="drain or reconcile"):
        set_maintenance(db, "rb98765-1", freeze=True)
    db.rollback()
    require_admission(db)
    assert db.get(RuntimeGate, 1).operation is None


def test_only_same_rollback_reopens_admission_and_local_rehearsal_is_unaffected(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db.add(RuntimeGate(id=1))
    db.commit()
    monkeypatch.setattr(settings(), "environment", "azure")
    assert set_maintenance(db, "rb111-1", freeze=True)["admission"] == "paused"
    with pytest.raises(HTTPException) as paused:
        require_admission(db)
    assert paused.value.status_code == 503
    with pytest.raises(RuntimeError, match="same observed rollback"):
        set_maintenance(db, "rb222-1", freeze=False)
    db.rollback()
    monkeypatch.setattr(settings(), "environment", "local")
    require_admission(db)
    monkeypatch.setattr(settings(), "environment", "azure")
    assert set_maintenance(db, "rb111-1", freeze=False)["admission"] == "open"
    require_admission(db)

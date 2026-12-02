from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from aurora.config import settings
from aurora.connected.models import RuntimeGate


def require_admission(db: Session) -> None:
    if settings().environment != "azure":
        return
    gate = db.scalar(select(RuntimeGate).where(RuntimeGate.id == 1))
    # The SERIALIZABLE request transaction retains this read until the domain write commits.
    if gate is None or gate.operation is not None:
        raise HTTPException(503, "Connected changes are paused for a protected release operation.")

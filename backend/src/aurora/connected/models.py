from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from aurora.models import Base, utcnow


class OutboxDelivery(Base):
    __tablename__ = "connected_outbox_delivery"
    __table_args__ = (CheckConstraint("attempts >= 0"),)
    event_id: Mapped[str] = mapped_column(ForeignKey("outbox_events.id"), primary_key=True)
    attempts: Mapped[int] = mapped_column(default=0)
    lease_token: Mapped[str | None] = mapped_column(String(36))
    lease_until: Mapped[datetime | None] = mapped_column(DateTime)
    available_at: Mapped[datetime] = mapped_column(default=utcnow)
    dead_lettered_at: Mapped[datetime | None] = mapped_column(DateTime)
    error_code: Mapped[str] = mapped_column(String(80), default="")


class ConsumerReceipt(Base):
    __tablename__ = "connected_consumer_receipts"
    consumer: Mapped[str] = mapped_column(String(80), primary_key=True)
    event_id: Mapped[str] = mapped_column(ForeignKey("outbox_events.id"), primary_key=True)
    content_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(default=0)
    lease_token: Mapped[str | None] = mapped_column(String(36))
    lease_until: Mapped[datetime | None] = mapped_column(DateTime)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    error_code: Mapped[str] = mapped_column(String(80), default="")


class RuntimeGate(Base):
    __tablename__ = "connected_runtime_gate"
    __table_args__ = (CheckConstraint("id = 1", name="ck_connected_runtime_singleton"),)
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    operation: Mapped[str | None] = mapped_column(String(80))


class VerifiedRelease(Base):
    __tablename__ = "connected_verified_releases"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    environment: Mapped[str] = mapped_column(String(40), index=True)
    version: Mapped[str] = mapped_column(String(40))
    source_ref: Mapped[str] = mapped_column(String(200))
    commit: Mapped[str] = mapped_column(String(40), index=True)
    build_id: Mapped[str] = mapped_column(String(100), index=True)
    frontend_revision: Mapped[str] = mapped_column(String(100), index=True)
    images: Mapped[dict[str, str]] = mapped_column(JSON)
    deployed_at: Mapped[datetime] = mapped_column(DateTime)
    verified_at: Mapped[datetime] = mapped_column(DateTime)
    run_id: Mapped[str] = mapped_column(String(30))
    summary: Mapped[str] = mapped_column(String(500))

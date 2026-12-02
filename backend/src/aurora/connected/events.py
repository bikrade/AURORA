import hashlib
import json
import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.connected.models import ConsumerReceipt, OutboxDelivery

logger = logging.getLogger("aurora.connected.events")
type Sessions = Callable[[], Session]
type EventType = Literal[
    "IncidentCreated",
    "ApprovalRequested",
    "ActionProposed",
    "ApprovalGranted",
    "ApprovalRejected",
    "PurchaseOrderCreated",
    "GoodsReceived",
    "IncidentResolved",
]
MAX_ATTEMPTS = 5
LEASE_SECONDS = 90
CONSUMER = "aurora-connected-workflow-v1"
TOPICS: dict[str, str] = {
    "IncidentCreated": "business-events",
    "ApprovalRequested": "workflow-events",
    "ActionProposed": "workflow-events",
    "ApprovalGranted": "workflow-events",
    "ApprovalRejected": "workflow-events",
    "PurchaseOrderCreated": "enterprise-actions",
    "GoodsReceived": "enterprise-actions",
    "IncidentResolved": "enterprise-actions",
}


class Envelope(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    type: EventType
    schema_version: Literal[1] = 1
    incident_id: UUID
    correlation_id: UUID
    source: Literal["aurora.connected"]
    timestamp: datetime
    payload: dict[str, Any] = Field(max_length=8)

    @field_validator("timestamp")
    @classmethod
    def aware_timestamp(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("A delivery timestamp must include its UTC offset.")
        return value.astimezone(UTC)

    @property
    def content_hash(self) -> str:
        canonical = json.dumps(
            self.model_dump(mode="json"), sort_keys=True, separators=(",", ":"), ensure_ascii=True
        )
        return hashlib.sha256(canonical.encode()).hexdigest()


class BusyDelivery(RuntimeError):
    pass


class PoisonDelivery(ValueError):
    pass


def envelope_for(event: m.OutboxEvent) -> Envelope:
    return Envelope.model_validate(
        {
            "id": event.id,
            "type": event.event_type,
            "incident_id": event.incident_id,
            "correlation_id": event.correlation_id,
            "source": event.source,
            "timestamp": event.created_at.replace(tzinfo=UTC),
            "payload": event.payload,
        }
    )


def claim_outbox(sessions: Sessions) -> tuple[Envelope, str] | None:
    now, token = m.utcnow(), m.new_id()
    with sessions() as db:
        exhausted = list(
            db.scalars(
                update(OutboxDelivery)
                .where(
                    OutboxDelivery.attempts >= MAX_ATTEMPTS,
                    OutboxDelivery.dead_lettered_at.is_(None),
                    OutboxDelivery.lease_until <= now,
                    OutboxDelivery.event_id.in_(
                        select(m.OutboxEvent.id).where(m.OutboxEvent.published_at.is_(None))
                    ),
                )
                .values(
                    dead_lettered_at=now,
                    lease_token=None,
                    lease_until=None,
                    error_code="InterruptedFinalPublicationAttempt",
                )
                .returning(OutboxDelivery.event_id)
            )
        )
        db.commit()
        if exhausted:
            logger.error("Quarantined interrupted final outbox attempts: %s", exhausted)
        event = db.scalar(
            select(m.OutboxEvent)
            .outerjoin(OutboxDelivery, OutboxDelivery.event_id == m.OutboxEvent.id)
            .where(
                m.OutboxEvent.published_at.is_(None),
                OutboxDelivery.dead_lettered_at.is_(None),
                or_(
                    OutboxDelivery.event_id.is_(None),
                    (
                        (OutboxDelivery.attempts < MAX_ATTEMPTS)
                        & (OutboxDelivery.available_at <= now)
                        & or_(
                            OutboxDelivery.lease_until.is_(None),
                            OutboxDelivery.lease_until <= now,
                        )
                    ),
                ),
            )
            .order_by(m.OutboxEvent.created_at, m.OutboxEvent.id)
            .limit(1)
        )
        if event is None:
            return None
        delivery = db.get(OutboxDelivery, event.id)
        if delivery is None:
            db.add(
                OutboxDelivery(
                    event_id=event.id,
                    attempts=1,
                    lease_token=token,
                    lease_until=now + timedelta(seconds=LEASE_SECONDS),
                    available_at=now,
                )
            )
            try:
                db.flush()
            except IntegrityError:
                db.rollback()
                logger.info("Outbox event %s was claimed concurrently.", event.id)
                return None
        else:
            claimed = db.scalar(
                update(OutboxDelivery)
                .where(
                    OutboxDelivery.event_id == event.id,
                    OutboxDelivery.attempts < MAX_ATTEMPTS,
                    OutboxDelivery.dead_lettered_at.is_(None),
                    OutboxDelivery.available_at <= now,
                    or_(OutboxDelivery.lease_until.is_(None), OutboxDelivery.lease_until <= now),
                )
                .values(
                    lease_token=token,
                    lease_until=now + timedelta(seconds=LEASE_SECONDS),
                    attempts=OutboxDelivery.attempts + 1,
                )
                .returning(OutboxDelivery.event_id)
            )
            if claimed is None:
                return None
        try:
            envelope = envelope_for(event)
        except ValueError as error:
            delivery = db.get(OutboxDelivery, event.id)
            if delivery is None:
                raise RuntimeError("The outbox claim disappeared.") from error
            delivery.dead_lettered_at = now
            delivery.error_code = "InvalidCommittedEnvelope"
            delivery.lease_until = None
            delivery.lease_token = None
            db.commit()
            logger.error("Outbox event %s is quarantined: invalid envelope.", event.id)
            return None
        db.commit()
        return envelope, token


def settle_outbox(
    sessions: Sessions, envelope: Envelope, token: str, *, error_code: str = ""
) -> None:
    with sessions() as db:
        delivery = db.scalar(
            select(OutboxDelivery).where(
                OutboxDelivery.event_id == str(envelope.id),
                OutboxDelivery.lease_token == token,
            )
        )
        if delivery is None:
            raise BusyDelivery("Outbox lease changed; do not assume publication was recorded.")
        values: dict[str, Any] = {"lease_until": None, "lease_token": None}
        if error_code:
            values["error_code"] = error_code[:80]
            values["available_at"] = m.utcnow() + timedelta(seconds=min(300, 2**delivery.attempts))
            if delivery.attempts >= MAX_ATTEMPTS:
                values["dead_lettered_at"] = m.utcnow()
                logger.error("Outbox event %s exhausted publication retries.", envelope.id)
        claimed = db.scalar(
            update(OutboxDelivery)
            .where(
                OutboxDelivery.event_id == str(envelope.id),
                OutboxDelivery.lease_token == token,
            )
            .values(**values)
            .returning(OutboxDelivery.event_id)
        )
        if claimed is None:
            raise BusyDelivery("Outbox settlement lost its lease.")
        if not error_code:
            db.execute(
                update(m.OutboxEvent)
                .where(m.OutboxEvent.id == str(envelope.id))
                .values(published_at=m.utcnow())
            )
        db.commit()


def consume(sessions: Sessions, envelope: Envelope, deliver: Callable[[Envelope], None]) -> bool:
    now, token, event_id = m.utcnow(), m.new_id(), str(envelope.id)
    with sessions() as db:
        committed = db.get(m.OutboxEvent, event_id)
        if committed is None or envelope_for(committed).content_hash != envelope.content_hash:
            raise PoisonDelivery("Broker data does not match a committed SQL outbox event.")
        receipt = db.get(ConsumerReceipt, (CONSUMER, event_id))
        if receipt is not None:
            if receipt.content_hash != envelope.content_hash:
                raise PoisonDelivery("An event ID was reused with different content.")
            if receipt.completed_at is not None:
                return False
            claimed = db.scalar(
                update(ConsumerReceipt)
                .where(
                    ConsumerReceipt.consumer == CONSUMER,
                    ConsumerReceipt.event_id == event_id,
                    ConsumerReceipt.attempts < MAX_ATTEMPTS,
                    or_(ConsumerReceipt.lease_until.is_(None), ConsumerReceipt.lease_until <= now),
                )
                .values(
                    lease_token=token,
                    lease_until=now + timedelta(seconds=LEASE_SECONDS),
                    attempts=ConsumerReceipt.attempts + 1,
                )
                .returning(ConsumerReceipt.event_id)
            )
            if claimed is None:
                raise BusyDelivery("Consumer lease is active or retries are exhausted.")
        else:
            db.add(
                ConsumerReceipt(
                    consumer=CONSUMER,
                    event_id=event_id,
                    content_hash=envelope.content_hash,
                    attempts=1,
                    lease_token=token,
                    lease_until=now + timedelta(seconds=LEASE_SECONDS),
                )
            )
            try:
                db.flush()
            except IntegrityError as error:
                db.rollback()
                raise BusyDelivery("Another consumer claimed this event.") from error
        db.commit()
    # A crash after delivery can repeat this call. The scheduler uses stable instance IDs,
    # and every financial activity re-enters the deterministic, idempotent SQL service.
    delivered = False
    try:
        deliver(envelope)
        delivered = True
    finally:
        if not delivered:
            with sessions() as db:
                db.execute(
                    update(ConsumerReceipt)
                    .where(
                        ConsumerReceipt.consumer == CONSUMER,
                        ConsumerReceipt.event_id == event_id,
                        ConsumerReceipt.lease_token == token,
                    )
                    .values(
                        lease_until=None, lease_token=None, error_code="DeliveryNotAcknowledged"
                    )
                )
                db.commit()
            logger.warning(
                "Event %s was not acknowledged; bounded redelivery is required.", event_id
            )
    with sessions() as db:
        settled = db.scalar(
            update(ConsumerReceipt)
            .where(
                ConsumerReceipt.consumer == CONSUMER,
                ConsumerReceipt.event_id == event_id,
                ConsumerReceipt.lease_token == token,
            )
            .values(completed_at=m.utcnow(), lease_until=None, lease_token=None)
            .returning(ConsumerReceipt.event_id)
        )
        if settled is None:
            raise BusyDelivery("Consumer lease changed before acknowledgment.")
        db.commit()
    return True

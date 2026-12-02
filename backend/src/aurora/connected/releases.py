import re
from datetime import UTC, datetime
from html.parser import HTMLParser
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from aurora.connected.models import VerifiedRelease

SHA = Annotated[str, Field(pattern=r"^[a-f0-9]{40}$")]
BUILD_ID = Annotated[str, Field(pattern=r"^gha-[1-9][0-9]*-[1-9][0-9]*$")]
REVISION = Annotated[str, Field(pattern=r"^ca-aurora-connected-web--[a-z0-9-]+$")]


class _PlainText(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


def sanitize_summary(value: str) -> str:
    parser = _PlainText()
    parser.feed(value)
    text = " ".join(" ".join(parser.parts).split())
    return "".join(character for character in text if ord(character) >= 32)[:500]


class ReleaseActivation(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)
    id: str = Field(pattern=r"^[1-9][0-9]*-[1-9][0-9]*$")
    environment: Literal["connected"] = "connected"
    version: str = Field(pattern=r"^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$")
    source_ref: str = Field(pattern=r"^refs/(?:heads|tags)/[a-zA-Z0-9._/-]+$", max_length=200)
    commit: SHA
    build_id: BUILD_ID
    frontend_revision: REVISION
    images: dict[str, str]
    deployed_at: datetime
    run_id: str = Field(pattern=r"^[1-9][0-9]*$")
    summary: str = Field(min_length=1, max_length=500)

    @field_validator("summary", mode="before")
    @classmethod
    def plain_release_notes(cls, value: str) -> str:
        return sanitize_summary(value)

    @field_validator("deployed_at")
    @classmethod
    def utc_timestamp(cls, value: datetime) -> datetime:
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)

    @model_validator(mode="after")
    def verified_artifacts(self) -> Self:
        if set(self.images) != {"frontend", "api", "worker"} or any(
            re.fullmatch(
                r"[a-z0-9]+\.azurecr\.io/aurora-connected-[a-z-]+@sha256:[a-f0-9]{64}", image
            )
            is None
            for image in self.images.values()
        ):
            raise ValueError("A verified release requires three immutable Connected image digests.")
        if self.id.split("-")[0] != self.run_id:
            raise ValueError("The release ID must belong to its verified GitHub run.")
        return self


class ReleaseRecord(ReleaseActivation):
    verified_at: datetime

    @field_validator("verified_at")
    @classmethod
    def verified_utc(cls, value: datetime) -> datetime:
        return ReleaseActivation.utc_timestamp(value)

    @model_validator(mode="after")
    def verified_after_activation(self) -> Self:
        if self.verified_at < self.deployed_at:
            raise ValueError("Verification cannot precede deployment.")
        return self


class ReleaseHistory(BaseModel):
    schema_version: Literal[1] = 1
    environment: Literal["connected"] = "connected"
    current: ReleaseRecord | None
    releases: list[ReleaseRecord]


def history(db: Session, build_id: str, revision: str) -> ReleaseHistory:
    recent = list(
        db.scalars(
            select(VerifiedRelease)
            .where(VerifiedRelease.environment == "connected")
            .order_by(VerifiedRelease.deployed_at.desc(), VerifiedRelease.id.desc())
            .limit(10)
        )
    )
    current = db.scalar(
        select(VerifiedRelease)
        .where(
            VerifiedRelease.environment == "connected",
            VerifiedRelease.build_id == build_id,
            VerifiedRelease.frontend_revision == revision,
        )
        .order_by(VerifiedRelease.deployed_at.desc())
        .limit(1)
    )
    if current is not None and all(record.id != current.id for record in recent):
        recent.append(current)
    return ReleaseHistory(
        current=ReleaseRecord.model_validate(current) if current is not None else None,
        releases=[ReleaseRecord.model_validate(record) for record in recent],
    )


def record_verified_release(db: Session, record: ReleaseRecord) -> None:
    existing = db.get(VerifiedRelease, record.id)
    if existing is not None:
        if ReleaseRecord.model_validate(existing) != record:
            raise ValueError("A verified release record is immutable.")
        return
    data = record.model_dump()
    for key in ("deployed_at", "verified_at"):
        data[key] = data[key].replace(tzinfo=None)
    db.add(VerifiedRelease(**data))
    db.commit()

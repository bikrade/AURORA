from functools import lru_cache
from typing import Literal, Self
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AURORA_", env_file=".env", extra="ignore", hide_input_in_errors=True
    )

    environment: Literal["local", "azure"] = "local"
    database_url: str = Field(default="sqlite:///./aurora.db", repr=False)
    data_source: Literal["synthetic", "enterprise"] = "synthetic"
    entra_tenant_id: UUID | None = None
    entra_api_audience: str = ""
    managed_identity_client_id: UUID | None = None
    allowed_hosts: tuple[str, ...] = ("localhost", "127.0.0.1", "[::1]", "testserver")
    allowed_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    )
    foundry_project_endpoint: str = ""
    foundry_model: str = ""
    agent_timeout_seconds: int = 60

    @field_validator("entra_tenant_id", "managed_identity_client_id")
    @classmethod
    def nonempty_identity(cls, value: UUID | None) -> UUID | None:
        if value is not None and value.int == 0:
            raise ValueError("Identity IDs must be nonzero UUIDs.")
        return value

    @field_validator("entra_api_audience")
    @classmethod
    def exact_audience(cls, value: str) -> str:
        if not value:
            return value
        if any(character.isspace() for character in value) or "*" in value:
            raise ValueError("The API audience must be an exact application ID or application URI.")
        try:
            audience_id = UUID(value)
        except ValueError:
            uri = urlsplit(value)
            if (
                uri.scheme not in {"api", "https"}
                or not uri.hostname
                or uri.username is not None
                or uri.password is not None
                or uri.query
                or uri.fragment
            ):
                raise ValueError(
                    "The API audience must be an exact application ID or application URI."
                ) from None
            return value
        if audience_id.int == 0:
            raise ValueError("The API audience must identify a nonzero application ID.")
        return str(audience_id)

    @model_validator(mode="after")
    def explicit_cloud_boundary(self) -> Self:
        if any(
            not host or "*" in host or "/" in host or any(character.isspace() for character in host)
            for host in self.allowed_hosts
        ):
            raise ValueError("Allowed hosts must be exact hostnames without wildcards.")
        for origin in self.allowed_origins:
            uri = urlsplit(origin)
            if (
                uri.scheme not in {"http", "https"}
                or not uri.hostname
                or uri.username is not None
                or uri.password is not None
                or uri.path
                or uri.query
                or uri.fragment
                or "*" in origin
                or any(character.isspace() for character in origin)
            ):
                raise ValueError("Allowed origins must be exact HTTP(S) origins.")
            if self.environment == "azure" and uri.scheme != "https":
                raise ValueError("Azure origins must use HTTPS.")
        if self.environment == "azure":
            if self.entra_tenant_id is None or not self.entra_api_audience:
                raise ValueError("Azure requires an explicit Entra tenant ID and API audience.")
            if not {"allowed_hosts", "allowed_origins"}.issubset(self.model_fields_set):
                raise ValueError("Azure requires explicit allowed hosts and origins.")
            if not self.allowed_hosts or not self.allowed_origins:
                raise ValueError("Azure requires nonempty allowed hosts and origins.")
            if any(
                host.lower() in {"localhost", "127.0.0.1", "[::1]", "::1", "testserver"}
                or ":" in host
                for host in self.allowed_hosts
            ):
                raise ValueError("Azure allowed hosts must not use local development hosts.")
        return self


@lru_cache
def settings() -> Settings:
    return Settings()

import os
import re
from functools import lru_cache
from typing import Self
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from aurora.agents.contracts import ROLES, RoleId
from aurora.config import settings

PROJECT_ENDPOINT = (
    "https://bd-ai-foundry-resource.services.ai.azure.com/api/projects/aurora-connected"
)
MODEL_DEPLOYMENT = "aurora-connected-reasoning"


class PublishedRole(BaseModel):
    model_config = ConfigDict(extra="forbid")
    endpoint: str
    version: str = Field(min_length=1, max_length=80)
    commit: str = Field(pattern=r"^[a-f0-9]{40}$")


class ConnectedSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AURORA_CONNECTED_", extra="ignore", hide_input_in_errors=True
    )
    service_bus_namespace: str = ""
    scheduler_endpoint: str = ""
    taskhub: str = Field(default="aurora-connected", pattern=r"^[a-zA-Z0-9-]{3,50}$")
    role_endpoints: dict[RoleId, PublishedRole] = {}

    @model_validator(mode="after")
    def fixed_service_boundaries(self) -> Self:
        if (
            self.service_bus_namespace
            and re.fullmatch(r"[a-z0-9-]+\.servicebus\.windows\.net", self.service_bus_namespace)
            is None
        ):
            raise ValueError("Service Bus requires an exact Azure namespace hostname.")
        if self.scheduler_endpoint:
            endpoint = urlsplit(self.scheduler_endpoint)
            if (
                endpoint.scheme != "https"
                or not endpoint.hostname
                or not endpoint.hostname.endswith(".durabletask.io")
                or endpoint.username
                or endpoint.password
                or endpoint.port not in {None, 443}
                or endpoint.path not in {"", "/"}
                or endpoint.query
                or endpoint.fragment
            ):
                raise ValueError("Durable Task requires an exact HTTPS scheduler endpoint.")
        project = settings().foundry_project_endpoint.rstrip("/")
        for role, published in self.role_endpoints.items():
            expected = f"{project}/agents/aurora-{role}/endpoint/protocols/invocations"
            if not project or published.endpoint != expected:
                raise ValueError("A published role must use its fixed Foundry project endpoint.")
        return self

    def require_worker(self) -> None:
        if (
            settings().environment != "azure"
            or not self.service_bus_namespace
            or not self.scheduler_endpoint
            or set(self.role_endpoints) != set(ROLES)
        ):
            raise ValueError(
                "The worker requires Azure, Service Bus, Durable Task and four published roles. "
                "There is no in-process or simulated role fallback."
            )


@lru_cache
def connected_settings() -> ConnectedSettings:
    return ConnectedSettings()


class HostedSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AURORA_CONNECTED_", extra="ignore", hide_input_in_errors=True
    )
    role_id: RoleId
    role_version: str = Field(min_length=1, max_length=80)
    release_commit: str = Field(pattern=r"^[a-f0-9]{40}$")


@lru_cache
def hosted_settings() -> HostedSettings:
    return HostedSettings.model_validate(
        {
            "role_id": os.environ.get("AURORA_CONNECTED_ROLE_ID"),
            "role_version": os.environ.get("AURORA_CONNECTED_ROLE_VERSION"),
            "release_commit": os.environ.get("AURORA_CONNECTED_RELEASE_COMMIT"),
        }
    )

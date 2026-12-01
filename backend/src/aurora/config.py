from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AURORA_", env_file=".env", extra="ignore")

    environment: Literal["local"] = "local"
    database_url: str = "sqlite:///./aurora.db"
    data_source: Literal["synthetic", "enterprise"] = "synthetic"
    foundry_project_endpoint: str = ""
    foundry_model: str = ""
    agent_timeout_seconds: int = 60


@lru_cache
def settings() -> Settings:
    return Settings()

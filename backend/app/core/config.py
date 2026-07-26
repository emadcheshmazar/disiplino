from functools import lru_cache
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Disiplino API"
    environment: Literal["development", "production", "test"] = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str = (
        "postgresql+asyncpg://disiplino:disiplino_dev_password@localhost:5432/disiplino"
    )
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]
    media_root: str = "./media"
    # Web Push only works with a VAPID key pair, base64url-encoded raw P-256 keys
    # as `npx web-push generate-vapid-keys` prints them.  Both stay empty by
    # default so the app still boots; reminders are then visible in the app only.
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:reminders@disiplino.app"
    enable_reminder_scheduler: bool = True
    reminder_tick_seconds: int = 60

    @property
    def is_development(self) -> bool:
        return self.environment == "development"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

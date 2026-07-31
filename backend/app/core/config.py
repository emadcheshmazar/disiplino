from functools import lru_cache
from typing import Annotated, Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Disiplino API"
    environment: Literal["development", "production", "test"] = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str = (
        "postgresql+asyncpg://disiplino:disiplino_dev_password@localhost:5432/disiplino"
    )
    # Capacitor Android uses http://localhost; iOS WebView uses capacitor://localhost.
    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:3000",
        "http://localhost",
        "capacitor://localhost",
    ]
    media_root: str = "./media"
    # Web Push only works with a VAPID key pair, base64url-encoded raw P-256 keys
    # as `npx web-push generate-vapid-keys` prints them.  Both stay empty by
    # default so the app still boots; reminders are then visible in the app only.
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:reminders@disiplino.app"
    # Firebase Cloud Messaging HTTP v1.  Either field empty means FCM is off;
    # Web Push can still run alone.  FCM_SERVICE_ACCOUNT_JSON accepts a file path
    # or the full service-account JSON string.
    fcm_project_id: str = ""
    fcm_service_account_json: str = ""
    enable_reminder_scheduler: bool = True
    reminder_tick_seconds: int = 60
    # Optional account enrichment.  Profile tokens keep working without these;
    # JWT is only issued after register/login.
    jwt_secret: str = "dev-only-change-me-to-a-long-random-secret"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 30

    @property
    def is_development(self) -> bool:
        return self.environment == "development"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def reject_unsafe_production_secrets(self) -> "Settings":
        if self.environment != "production":
            return self
        if (
            len(self.jwt_secret) < 32
            or self.jwt_secret == "dev-only-change-me-to-a-long-random-secret"
            or self.jwt_secret.startswith("CHANGE_ME")
        ):
            raise ValueError(
                "JWT_SECRET must be a unique production secret with at least 32 characters."
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

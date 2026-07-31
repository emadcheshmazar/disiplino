import pytest
from app.core.config import Settings


def test_cors_origins_accept_a_comma_separated_environment_value(monkeypatch) -> None:
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:13000,http://localhost:3000")

    settings = Settings()

    assert settings.cors_origins == ["http://localhost:13000", "http://localhost:3000"]


def test_production_rejects_the_default_jwt_secret(monkeypatch) -> None:
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "dev-only-change-me-to-a-long-random-secret")

    with pytest.raises(ValueError, match="JWT_SECRET"):
        Settings()

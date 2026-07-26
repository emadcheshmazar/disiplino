from app.core.config import Settings


def test_cors_origins_accept_a_comma_separated_environment_value(monkeypatch) -> None:
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:13000,http://localhost:3000")

    settings = Settings()

    assert settings.cors_origins == ["http://localhost:13000", "http://localhost:3000"]

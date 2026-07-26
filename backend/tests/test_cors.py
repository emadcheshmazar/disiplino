"""A blocked preflight is invisible to server-side tests, so it is asserted here."""

import pytest
from app.core.config import settings
from app.main import api_methods, app
from httpx import ASGITransport, AsyncClient

ORIGIN = settings.cors_origins[0]


async def preflight(path: str, method: str) -> dict[str, str]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.options(
            path,
            headers={
                "Origin": ORIGIN,
                "Access-Control-Request-Method": method,
                "Access-Control-Request-Headers": "content-type,x-disiplino-profile-token",
            },
        )
    assert response.status_code == 200, response.text
    return dict(response.headers)


@pytest.mark.asyncio
async def test_browser_may_use_every_method_the_api_exposes() -> None:
    headers = await preflight("/api/v1/health", "GET")

    allowed = {value.strip() for value in headers["access-control-allow-methods"].split(",")}
    assert set(api_methods(app)) <= allowed


@pytest.mark.asyncio
async def test_uploading_a_goal_image_survives_the_preflight() -> None:
    headers = await preflight("/api/v1/goals/{goal_id}/image", "PUT")

    assert headers["access-control-allow-origin"] == ORIGIN
    assert "PUT" in headers["access-control-allow-methods"]

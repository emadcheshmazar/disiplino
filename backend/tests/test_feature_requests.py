"""Public feature-request intake used by the marketing landing page."""

from collections.abc import AsyncIterator

import pytest
from app.core.database import get_db_session
from app.main import app
from app.modules.feedback.models import FeatureRequest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


@pytest.mark.asyncio
async def test_feature_request_is_stored(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async def override_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db_session] = override_db
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            response = await client.post(
                "/api/v1/feature-requests",
                json={
                    "name": "سارا",
                    "email": "sara@example.com",
                    "message": "می‌خوام ویجت قفل صفحه داشته باشم.",
                },
            )
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["status"] == "received"
        assert body["id"]

        async with session_factory() as session:
            rows = (await session.execute(select(FeatureRequest))).scalars().all()
            assert len(rows) == 1
            assert rows[0].name == "سارا"
            assert rows[0].email == "sara@example.com"
            assert "ویجت" in rows[0].message
    finally:
        app.dependency_overrides.pop(get_db_session, None)


@pytest.mark.asyncio
async def test_feature_request_rejects_short_message(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async def override_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override_db
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            response = await client.post(
                "/api/v1/feature-requests",
                json={"message": "کوتاه"},
            )
        assert response.status_code == 422
    finally:
        app.dependency_overrides.pop(get_db_session, None)

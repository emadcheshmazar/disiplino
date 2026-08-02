"""Fixtures shared by the tests that need a real schema instead of a fake."""

from collections.abc import AsyncIterator

# Imported for their side effect: every model must be registered before the
# schema is created, exactly as `migrations/env.py` does it.
import app.modules.daily_journal.models  # noqa: F401
import app.modules.feedback.models  # noqa: F401
import app.modules.goals.models  # noqa: F401
import app.modules.habits.models  # noqa: F401
import app.modules.identity.models  # noqa: F401
import app.modules.notifications.models  # noqa: F401
import app.modules.tasks.models  # noqa: F401
import pytest_asyncio
from app.core.database import Base
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine


@pytest_asyncio.fixture
async def session_factory() -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    """A throwaway database built from the ORM models, so constraints are real."""
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest_asyncio.fixture
async def session(
    session_factory: async_sessionmaker[AsyncSession],
) -> AsyncIterator[AsyncSession]:
    async with session_factory() as active_session:
        yield active_session

"""Request-scoped sync dependencies."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.sync.repository import SyncSnapshotRepository
from app.modules.sync.service import SyncService


def get_sync_service(session: Annotated[AsyncSession, Depends(get_db_session)]) -> SyncService:
    return SyncService(SyncSnapshotRepository(session))

"""Request-scoped Task dependencies."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db_session
from app.modules.tasks.images import TaskImageService
from app.modules.tasks.repository import SQLAlchemyTaskRepository
from app.modules.tasks.service import TaskService


def get_task_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> TaskService:
    return TaskService(SQLAlchemyTaskRepository(session))


def get_task_image_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> TaskImageService:
    return TaskImageService(SQLAlchemyTaskRepository(session), settings.media_root)

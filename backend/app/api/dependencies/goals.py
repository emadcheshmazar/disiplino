from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db_session
from app.modules.goals.service import GoalService


def get_goal_service(session: Annotated[AsyncSession, Depends(get_db_session)]) -> GoalService:
    return GoalService(session, settings.media_root)

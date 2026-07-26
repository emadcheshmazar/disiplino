"""Request-scoped identity dependencies."""

from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.identity.domain import PROFILE_TOKEN_HEADER, ProfileNotFoundError
from app.modules.identity.models import Profile
from app.modules.identity.repository import SQLAlchemyProfileRepository
from app.modules.identity.service import ProfileService


def get_profile_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> ProfileService:
    return ProfileService(SQLAlchemyProfileRepository(session))


async def get_current_profile(
    service: Annotated[ProfileService, Depends(get_profile_service)],
    profile_token: Annotated[str | None, Header(alias=PROFILE_TOKEN_HEADER)] = None,
) -> Profile:
    if not profile_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Profile token is required.",
        )

    try:
        return await service.get_by_token(profile_token)
    except ProfileNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Profile token is invalid.",
        ) from error

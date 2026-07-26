"""Request-scoped identity dependencies."""

from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.identity.domain import PROFILE_TOKEN_HEADER, ProfileNotFoundError
from app.modules.identity.models import Profile
from app.modules.identity.repository import SQLAlchemyProfileRepository, SQLAlchemyUserRepository
from app.modules.identity.security import decode_token
from app.modules.identity.service import AuthService, ProfileService

_bearer_scheme = HTTPBearer(auto_error=False)


def get_profile_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> ProfileService:
    return ProfileService(SQLAlchemyProfileRepository(session))


def get_auth_service(session: Annotated[AsyncSession, Depends(get_db_session)]) -> AuthService:
    return AuthService(
        users=SQLAlchemyUserRepository(session),
        profiles=SQLAlchemyProfileRepository(session),
    )


async def get_current_profile(
    service: Annotated[ProfileService, Depends(get_profile_service)],
    profile_token: Annotated[str | None, Header(alias=PROFILE_TOKEN_HEADER)] = None,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)] = None,
) -> Profile:
    """Resolve the active Profile from a device token or a Bearer access JWT."""
    if profile_token:
        try:
            return await service.get_by_token(profile_token)
        except ProfileNotFoundError as error:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Profile token is invalid.",
            ) from error

    if credentials is not None and credentials.scheme.lower() == "bearer":
        try:
            user_id = decode_token(credentials.credentials, expected_type="access")
            return await service.get_by_user_id(user_id)
        except (ValueError, ProfileNotFoundError) as error:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Access token is invalid.",
            ) from error

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Profile token or Bearer access token is required.",
    )


async def get_optional_profile_from_token(
    service: Annotated[ProfileService, Depends(get_profile_service)],
    profile_token: Annotated[str | None, Header(alias=PROFILE_TOKEN_HEADER)] = None,
) -> tuple[Profile | None, str | None]:
    """Used by register to optionally attach the caller's anonymous Profile."""
    if not profile_token:
        return None, None
    try:
        return await service.get_by_token(profile_token), profile_token
    except ProfileNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Profile token is invalid.",
        ) from error

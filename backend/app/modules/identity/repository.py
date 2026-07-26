"""Repository boundary for Profile persistence."""

from typing import Protocol, cast

from app.modules.identity.models import Profile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


class ProfileRepository(Protocol):
    async def create(self, *, display_name: str, token_hash: str) -> Profile: ...

    async def get_by_token_hash(self, token_hash: str) -> Profile | None: ...

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile: ...


class SQLAlchemyProfileRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(self, *, display_name: str, token_hash: str) -> Profile:
        profile = Profile(display_name=display_name, token_hash=token_hash)
        self._session.add(profile)
        await self._session.flush()
        await self._session.refresh(profile)
        return profile

    async def get_by_token_hash(self, token_hash: str) -> Profile | None:
        statement = select(Profile).where(Profile.token_hash == token_hash)
        return cast(Profile | None, await self._session.scalar(statement))

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile:
        profile.display_name = display_name
        await self._session.flush()
        await self._session.refresh(profile)
        return profile

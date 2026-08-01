"""Repository boundary for Profile and User persistence."""

from typing import Protocol, cast
from uuid import UUID

from app.modules.identity.models import Profile, ProfileAccessToken, User
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession


class ProfileRepository(Protocol):
    async def create(
        self, *, display_name: str, token_hash: str, user_id: UUID | None = None
    ) -> Profile: ...

    async def get_by_token_hash(self, token_hash: str) -> Profile | None: ...

    async def get_by_id(self, profile_id: UUID) -> Profile | None: ...

    async def get_by_user_id(self, user_id: UUID) -> Profile | None: ...

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile: ...

    async def set_user_id(self, profile: Profile, *, user_id: UUID) -> Profile: ...

    async def rotate_token(self, profile: Profile, *, token_hash: str) -> Profile: ...

    async def add_access_token(self, profile: Profile, *, token_hash: str) -> Profile: ...


class UserRepository(Protocol):
    async def create(self, *, email: str, password_hash: str) -> User: ...

    async def get_by_email(self, email: str) -> User | None: ...

    async def get_by_id(self, user_id: UUID) -> User | None: ...


class SQLAlchemyProfileRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self, *, display_name: str, token_hash: str, user_id: UUID | None = None
    ) -> Profile:
        profile = Profile(display_name=display_name, token_hash=token_hash, user_id=user_id)
        self._session.add(profile)
        await self._session.flush()
        self._session.add(ProfileAccessToken(profile_id=profile.id, token_hash=token_hash))
        await self._session.flush()
        await self._session.refresh(profile)
        return profile

    async def get_by_token_hash(self, token_hash: str) -> Profile | None:
        statement = (
            select(Profile)
            .outerjoin(
                ProfileAccessToken,
                ProfileAccessToken.profile_id == Profile.id,
            )
            .where(
                or_(
                    Profile.token_hash == token_hash,
                    ProfileAccessToken.token_hash == token_hash,
                )
            )
            .limit(1)
        )
        return cast(Profile | None, await self._session.scalar(statement))

    async def get_by_id(self, profile_id: UUID) -> Profile | None:
        statement = select(Profile).where(Profile.id == profile_id)
        return cast(Profile | None, await self._session.scalar(statement))

    async def get_by_user_id(self, user_id: UUID) -> Profile | None:
        statement = select(Profile).where(Profile.user_id == user_id)
        return cast(Profile | None, await self._session.scalar(statement))

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile:
        profile.display_name = display_name
        await self._session.flush()
        await self._session.refresh(profile)
        return profile

    async def set_user_id(self, profile: Profile, *, user_id: UUID) -> Profile:
        profile.user_id = user_id
        await self._session.flush()
        await self._session.refresh(profile)
        return profile

    async def rotate_token(self, profile: Profile, *, token_hash: str) -> Profile:
        profile.token_hash = token_hash
        await self._session.flush()
        self._session.add(ProfileAccessToken(profile_id=profile.id, token_hash=token_hash))
        await self._session.flush()
        await self._session.refresh(profile)
        return profile

    async def add_access_token(self, profile: Profile, *, token_hash: str) -> Profile:
        self._session.add(ProfileAccessToken(profile_id=profile.id, token_hash=token_hash))
        await self._session.flush()
        return profile


class SQLAlchemyUserRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(self, *, email: str, password_hash: str) -> User:
        user = User(email=email, password_hash=password_hash)
        self._session.add(user)
        await self._session.flush()
        await self._session.refresh(user)
        return user

    async def get_by_email(self, email: str) -> User | None:
        statement = select(User).where(User.email == email)
        return cast(User | None, await self._session.scalar(statement))

    async def get_by_id(self, user_id: UUID) -> User | None:
        statement = select(User).where(User.id == user_id)
        return cast(User | None, await self._session.scalar(statement))

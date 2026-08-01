"""Application use cases for Profile lifecycle and optional user accounts."""

from dataclasses import dataclass
from uuid import UUID

from app.modules.identity.domain import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    ProfileAlreadyLinkedError,
    ProfileNotFoundError,
    hash_profile_token,
    issue_profile_token,
)
from app.modules.identity.models import Profile, User
from app.modules.identity.repository import ProfileRepository, UserRepository
from app.modules.identity.security import (
    create_token,
    decode_token,
    hash_password,
    verify_password,
)


@dataclass(frozen=True, slots=True)
class BootstrapProfileResult:
    profile: Profile
    token: str


@dataclass(frozen=True, slots=True)
class AuthSessionResult:
    user: User
    profile: Profile
    profile_token: str
    access_token: str
    refresh_token: str


@dataclass(frozen=True, slots=True)
class RefreshResult:
    access_token: str
    refresh_token: str
    profile: Profile


class ProfileService:
    def __init__(self, repository: ProfileRepository) -> None:
        self._repository = repository

    async def bootstrap(self, *, display_name: str) -> BootstrapProfileResult:
        issued_token = issue_profile_token()
        profile = await self._repository.create(
            display_name=display_name,
            token_hash=issued_token.hash_value,
        )
        return BootstrapProfileResult(profile=profile, token=issued_token.raw_value)

    async def get_by_token(self, raw_token: str) -> Profile:
        profile = await self._repository.get_by_token_hash(hash_profile_token(raw_token))
        if profile is None:
            raise ProfileNotFoundError
        return profile

    async def get_by_user_id(self, user_id: UUID) -> Profile:
        profile = await self._repository.get_by_user_id(user_id)
        if profile is None:
            raise ProfileNotFoundError
        return profile

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile:
        return await self._repository.update_display_name(profile, display_name=display_name)


class AuthService:
    def __init__(self, users: UserRepository, profiles: ProfileRepository) -> None:
        self._users = users
        self._profiles = profiles

    async def register(
        self,
        *,
        email: str,
        password: str,
        display_name: str | None,
        anonymous_profile: Profile | None,
        anonymous_profile_token: str | None,
    ) -> AuthSessionResult:
        normalized_email = email.strip().lower()
        if await self._users.get_by_email(normalized_email) is not None:
            raise EmailAlreadyRegisteredError
        user = await self._users.create(
            email=normalized_email, password_hash=hash_password(password)
        )
        if anonymous_profile is not None:
            if anonymous_profile.user_id is not None:
                raise ProfileAlreadyLinkedError
            profile = await self._profiles.set_user_id(anonymous_profile, user_id=user.id)
            if display_name is not None:
                profile = await self._profiles.update_display_name(
                    profile, display_name=display_name
                )
            if not anonymous_profile_token:
                raise ProfileNotFoundError
            return self._tokens(
                user=user, profile=profile, profile_token=anonymous_profile_token
            )

        issued = issue_profile_token()
        name = display_name or normalized_email.split("@", 1)[0][:60] or "User"
        profile = await self._profiles.create(
            display_name=name, token_hash=issued.hash_value, user_id=user.id
        )
        return self._tokens(user=user, profile=profile, profile_token=issued.raw_value)

    async def login(self, *, email: str, password: str) -> AuthSessionResult:
        normalized_email = email.strip().lower()
        user = await self._users.get_by_email(normalized_email)
        if user is None or not verify_password(password, user.password_hash):
            raise InvalidCredentialsError
        profile = await self._profiles.get_by_user_id(user.id)
        if profile is None:
            raise InvalidCredentialsError
        # Issue a new session token without invalidating other devices/logins.
        issued = issue_profile_token()
        profile = await self._profiles.add_access_token(profile, token_hash=issued.hash_value)
        return self._tokens(user=user, profile=profile, profile_token=issued.raw_value)

    async def refresh(self, *, refresh_token: str) -> RefreshResult:
        user_id = decode_token(refresh_token, expected_type="refresh")
        user = await self._users.get_by_id(user_id)
        if user is None:
            raise InvalidCredentialsError
        profile = await self._profiles.get_by_user_id(user.id)
        if profile is None:
            raise InvalidCredentialsError
        return RefreshResult(
            access_token=create_token(subject=user.id, token_type="access"),
            refresh_token=create_token(subject=user.id, token_type="refresh"),
            profile=profile,
        )

    def _tokens(self, *, user: User, profile: Profile, profile_token: str) -> AuthSessionResult:
        return AuthSessionResult(
            user=user,
            profile=profile,
            profile_token=profile_token,
            access_token=create_token(subject=user.id, token_type="access"),
            refresh_token=create_token(subject=user.id, token_type="refresh"),
        )

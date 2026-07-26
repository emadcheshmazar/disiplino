"""Application use cases for the anonymous Profile lifecycle."""

from dataclasses import dataclass

from app.modules.identity.domain import (
    ProfileNotFoundError,
    hash_profile_token,
    issue_profile_token,
)
from app.modules.identity.models import Profile
from app.modules.identity.repository import ProfileRepository


@dataclass(frozen=True, slots=True)
class BootstrapProfileResult:
    profile: Profile
    token: str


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

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile:
        return await self._repository.update_display_name(profile, display_name=display_name)

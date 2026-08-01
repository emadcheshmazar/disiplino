from datetime import UTC, datetime
from uuid import uuid4

import pytest
from app.api.dependencies.identity import get_profile_service
from app.main import app
from app.modules.identity.domain import (
    PROFILE_TOKEN_HEADER,
    ProfileNotFoundError,
    hash_profile_token,
)
from app.modules.identity.models import Profile
from app.modules.identity.schemas import BootstrapProfileRequest
from app.modules.identity.service import ProfileService
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError


class InMemoryProfileRepository:
    def __init__(self) -> None:
        self._profiles_by_token_hash: dict[str, Profile] = {}

    async def create(
        self, *, display_name: str, token_hash: str, user_id=None
    ) -> Profile:
        now = datetime.now(UTC)
        profile = Profile(
            id=uuid4(),
            display_name=display_name,
            token_hash=token_hash,
            user_id=user_id,
            created_at=now,
            updated_at=now,
        )
        self._profiles_by_token_hash[token_hash] = profile
        return profile

    async def get_by_id(self, profile_id):
        for profile in self._profiles_by_token_hash.values():
            if profile.id == profile_id:
                return profile
        return None

    async def get_by_user_id(self, user_id):
        for profile in self._profiles_by_token_hash.values():
            if profile.user_id == user_id:
                return profile
        return None

    async def set_user_id(self, profile: Profile, *, user_id) -> Profile:
        profile.user_id = user_id
        profile.updated_at = datetime.now(UTC)
        return profile

    async def rotate_token(self, profile: Profile, *, token_hash: str) -> Profile:
        del self._profiles_by_token_hash[profile.token_hash]
        profile.token_hash = token_hash
        profile.updated_at = datetime.now(UTC)
        self._profiles_by_token_hash[token_hash] = profile
        return profile

    async def add_access_token(self, profile: Profile, *, token_hash: str) -> Profile:
        self._profiles_by_token_hash[token_hash] = profile
        return profile

    async def get_by_token_hash(self, token_hash: str) -> Profile | None:
        return self._profiles_by_token_hash.get(token_hash)

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile:
        profile.display_name = display_name
        profile.updated_at = datetime.now(UTC)
        return profile


def test_display_name_is_trimmed_and_cannot_be_blank() -> None:
    payload = BootstrapProfileRequest(display_name="  عماد  ")

    assert payload.display_name == "عماد"

    with pytest.raises(ValidationError):
        BootstrapProfileRequest(display_name="   ")


@pytest.mark.asyncio
async def test_profile_service_issues_only_a_hashed_token() -> None:
    repository = InMemoryProfileRepository()
    service = ProfileService(repository)

    result = await service.bootstrap(display_name="عماد")

    assert result.profile.display_name == "عماد"
    assert result.token not in repository._profiles_by_token_hash
    assert hash_profile_token(result.token) in repository._profiles_by_token_hash


@pytest.mark.asyncio
async def test_profile_api_bootstraps_reads_and_updates_the_same_profile() -> None:
    service = ProfileService(InMemoryProfileRepository())
    app.dependency_overrides[get_profile_service] = lambda: service
    transport = ASGITransport(app=app)

    try:
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            bootstrap_response = await client.post(
                "/api/v1/profiles/bootstrap",
                json={"display_name": "  عماد  "},
            )
            assert bootstrap_response.status_code == 201

            bootstrap_body = bootstrap_response.json()
            token = bootstrap_body["token"]
            assert bootstrap_body["profile"]["display_name"] == "عماد"
            assert "token_hash" not in bootstrap_body["profile"]

            profile_response = await client.get(
                "/api/v1/profiles/me",
                headers={PROFILE_TOKEN_HEADER: token},
            )
            assert profile_response.status_code == 200
            assert profile_response.json()["id"] == bootstrap_body["profile"]["id"]

            update_response = await client.patch(
                "/api/v1/profiles/me",
                headers={PROFILE_TOKEN_HEADER: token},
                json={"display_name": "اماد جدید"},
            )
            assert update_response.status_code == 200
            assert update_response.json()["display_name"] == "اماد جدید"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_unknown_profile_token_is_rejected() -> None:
    service = ProfileService(InMemoryProfileRepository())
    app.dependency_overrides[get_profile_service] = lambda: service
    transport = ASGITransport(app=app)

    try:
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            response = await client.get(
                "/api/v1/profiles/me",
                headers={PROFILE_TOKEN_HEADER: "unknown-token"},
            )
        assert response.status_code == 401
        assert response.json()["detail"] == "Profile token is invalid."
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_profile_service_rejects_an_unknown_token() -> None:
    service = ProfileService(InMemoryProfileRepository())

    with pytest.raises(ProfileNotFoundError):
        await service.get_by_token("unknown-token")

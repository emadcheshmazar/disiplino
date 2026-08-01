"""Register, login and anonymous-profile attach for optional user accounts."""

from datetime import UTC, datetime
from uuid import uuid4

import pytest
from app.api.dependencies.identity import get_auth_service, get_current_profile, get_profile_service
from app.main import app
from app.modules.identity.domain import PROFILE_TOKEN_HEADER, hash_profile_token
from app.modules.identity.models import Profile, User
from app.modules.identity.service import AuthService, ProfileService
from httpx import ASGITransport, AsyncClient


class InMemoryUserRepository:
    def __init__(self) -> None:
        self._by_email: dict[str, User] = {}
        self._by_id: dict = {}

    async def create(self, *, email: str, password_hash: str) -> User:
        user = User(
            id=uuid4(),
            email=email,
            password_hash=password_hash,
            created_at=datetime.now(UTC),
        )
        self._by_email[email] = user
        self._by_id[user.id] = user
        return user

    async def get_by_email(self, email: str) -> User | None:
        return self._by_email.get(email)

    async def get_by_id(self, user_id) -> User | None:
        return self._by_id.get(user_id)


class InMemoryProfileRepository:
    def __init__(self) -> None:
        self._by_token_hash: dict[str, Profile] = {}
        self._profiles: dict = {}

    async def create(self, *, display_name: str, token_hash: str, user_id=None) -> Profile:
        now = datetime.now(UTC)
        profile = Profile(
            id=uuid4(),
            display_name=display_name,
            token_hash=token_hash,
            user_id=user_id,
            created_at=now,
            updated_at=now,
        )
        self._profiles[profile.id] = profile
        self._by_token_hash[token_hash] = profile
        return profile

    async def get_by_token_hash(self, token_hash: str) -> Profile | None:
        return self._by_token_hash.get(token_hash)

    async def get_by_id(self, profile_id):
        return self._profiles.get(profile_id)

    async def get_by_user_id(self, user_id):
        for profile in self._profiles.values():
            if profile.user_id == user_id:
                return profile
        return None

    async def update_display_name(self, profile: Profile, *, display_name: str) -> Profile:
        profile.display_name = display_name
        profile.updated_at = datetime.now(UTC)
        return profile

    async def set_user_id(self, profile: Profile, *, user_id) -> Profile:
        profile.user_id = user_id
        profile.updated_at = datetime.now(UTC)
        return profile

    async def rotate_token(self, profile: Profile, *, token_hash: str) -> Profile:
        # Keep prior session hashes valid; only move the primary pointer.
        profile.token_hash = token_hash
        profile.updated_at = datetime.now(UTC)
        self._by_token_hash[token_hash] = profile
        return profile

    async def add_access_token(self, profile: Profile, *, token_hash: str) -> Profile:
        self._by_token_hash[token_hash] = profile
        return profile


@pytest.mark.asyncio
async def test_register_login_and_bearer_profile_access() -> None:
    profiles = InMemoryProfileRepository()
    users = InMemoryUserRepository()
    profile_service = ProfileService(profiles)
    auth_service = AuthService(users=users, profiles=profiles)
    app.dependency_overrides[get_profile_service] = lambda: profile_service
    app.dependency_overrides[get_auth_service] = lambda: auth_service

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            register = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "emad@example.com",
                    "password": "secret-pass",
                    "display_name": "عماد",
                },
            )
            assert register.status_code == 201
            body = register.json()
            assert body["profile"]["display_name"] == "عماد"
            assert body["profile_token"]
            assert body["access_token"]
            assert body["refresh_token"]

            me = await client.get(
                "/api/v1/profiles/me",
                headers={"Authorization": f"Bearer {body['access_token']}"},
            )
            assert me.status_code == 200
            assert me.json()["id"] == body["profile"]["id"]

            login = await client.post(
                "/api/v1/auth/login",
                json={"email": "emad@example.com", "password": "secret-pass"},
            )
            assert login.status_code == 200
            assert login.json()["profile"]["id"] == body["profile"]["id"]
            assert login.json()["profile_token"]
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_register_attaches_anonymous_profile_token() -> None:
    profiles = InMemoryProfileRepository()
    users = InMemoryUserRepository()
    profile_service = ProfileService(profiles)
    auth_service = AuthService(users=users, profiles=profiles)
    app.dependency_overrides[get_profile_service] = lambda: profile_service
    app.dependency_overrides[get_auth_service] = lambda: auth_service

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            bootstrap = await client.post(
                "/api/v1/profiles/bootstrap",
                json={"display_name": "ناشناس"},
            )
            token = bootstrap.json()["token"]
            profile_id = bootstrap.json()["profile"]["id"]

            register = await client.post(
                "/api/v1/auth/register",
                headers={PROFILE_TOKEN_HEADER: token},
                json={"email": "attach@example.com", "password": "secret-pass"},
            )
            assert register.status_code == 201
            body = register.json()
            assert body["profile"]["id"] == profile_id
            assert body["profile_token"] == token
            assert hash_profile_token(token) in profiles._by_token_hash
            assert profiles._by_token_hash[hash_profile_token(token)].user_id is not None
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_login_keeps_previous_session_token_valid() -> None:
    profiles = InMemoryProfileRepository()
    users = InMemoryUserRepository()
    auth_service = AuthService(users=users, profiles=profiles)
    app.dependency_overrides[get_auth_service] = lambda: auth_service
    app.dependency_overrides[get_profile_service] = lambda: ProfileService(profiles)

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            register = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "multi@example.com",
                    "password": "secret-pass",
                    "display_name": "Multi",
                },
            )
            first_token = register.json()["profile_token"]

            login = await client.post(
                "/api/v1/auth/login",
                json={"email": "multi@example.com", "password": "secret-pass"},
            )
            second_token = login.json()["profile_token"]
            assert second_token != first_token

            first_me = await client.get(
                "/api/v1/profiles/me",
                headers={PROFILE_TOKEN_HEADER: first_token},
            )
            second_me = await client.get(
                "/api/v1/profiles/me",
                headers={PROFILE_TOKEN_HEADER: second_token},
            )
            assert first_me.status_code == 200
            assert second_me.status_code == 200
            assert first_me.json()["id"] == second_me.json()["id"]
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_login_rejects_bad_password() -> None:
    profiles = InMemoryProfileRepository()
    users = InMemoryUserRepository()
    auth_service = AuthService(users=users, profiles=profiles)
    app.dependency_overrides[get_auth_service] = lambda: auth_service
    # Keep get_current_profile unused; clear any prior overrides.
    app.dependency_overrides.pop(get_current_profile, None)

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            await client.post(
                "/api/v1/auth/register",
                json={"email": "bad@example.com", "password": "secret-pass"},
            )
            response = await client.post(
                "/api/v1/auth/login",
                json={"email": "bad@example.com", "password": "wrong-password"},
            )
            assert response.status_code == 401
    finally:
        app.dependency_overrides.clear()

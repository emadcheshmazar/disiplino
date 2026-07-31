"""Optional email/password account endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies.identity import get_auth_service, get_optional_profile_from_token
from app.modules.identity.domain import (
    AuthError,
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    ProfileAlreadyLinkedError,
)
from app.modules.identity.models import Profile
from app.modules.identity.schemas import (
    AuthTokensResponse,
    LoginRequest,
    ProfileResponse,
    RefreshRequest,
    RefreshResponse,
    RegisterRequest,
)
from app.modules.identity.service import AuthService, AuthSessionResult

router = APIRouter()


def auth_error_to_http_exception(error: AuthError) -> HTTPException:
    if isinstance(error, EmailAlreadyRegisteredError):
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Email is already registered."
        )
    if isinstance(error, ProfileAlreadyLinkedError):
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This profile is already linked to an account.",
        )
    if isinstance(error, InvalidCredentialsError):
        return HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password."
        )
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))


def tokens_response(result: AuthSessionResult) -> AuthTokensResponse:
    return AuthTokensResponse(
        access_token=result.access_token,
        refresh_token=result.refresh_token,
        profile=ProfileResponse.model_validate(result.profile),
        profile_token=result.profile_token,
    )


@router.post("/register", response_model=AuthTokensResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
    anonymous: Annotated[
        tuple[Profile | None, str | None], Depends(get_optional_profile_from_token)
    ],
) -> AuthTokensResponse:
    anonymous_profile, anonymous_token = anonymous
    try:
        result = await service.register(
            email=payload.email,
            password=payload.password,
            display_name=payload.display_name,
            anonymous_profile=anonymous_profile,
            anonymous_profile_token=anonymous_token,
        )
    except AuthError as error:
        raise auth_error_to_http_exception(error) from error
    return tokens_response(result)


@router.post("/login", response_model=AuthTokensResponse)
async def login(
    payload: LoginRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthTokensResponse:
    try:
        result = await service.login(email=payload.email, password=payload.password)
    except AuthError as error:
        raise auth_error_to_http_exception(error) from error
    return tokens_response(result)


@router.post("/refresh", response_model=RefreshResponse)
async def refresh(
    payload: RefreshRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> RefreshResponse:
    try:
        result = await service.refresh(refresh_token=payload.refresh_token)
    except (AuthError, ValueError) as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token is invalid."
        ) from error
    return RefreshResponse(
        access_token=result.access_token,
        refresh_token=result.refresh_token,
        profile=ProfileResponse.model_validate(result.profile),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout() -> None:
    """Stateless JWT logout: the client discards its tokens."""
    return None

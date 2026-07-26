"""Profile bootstrap and name-management endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.api.dependencies.identity import get_current_profile, get_profile_service
from app.modules.identity.models import Profile
from app.modules.identity.schemas import (
    BootstrapProfileRequest,
    BootstrapProfileResponse,
    ProfileResponse,
    UpdateProfileRequest,
)
from app.modules.identity.service import ProfileService

router = APIRouter()


@router.post(
    "/bootstrap",
    response_model=BootstrapProfileResponse,
    status_code=status.HTTP_201_CREATED,
)
async def bootstrap_profile(
    payload: BootstrapProfileRequest,
    service: Annotated[ProfileService, Depends(get_profile_service)],
) -> BootstrapProfileResponse:
    result = await service.bootstrap(display_name=payload.display_name)
    return BootstrapProfileResponse(
        profile=ProfileResponse.model_validate(result.profile),
        token=result.token,
    )


@router.get("/me", response_model=ProfileResponse)
async def get_profile(
    profile: Annotated[Profile, Depends(get_current_profile)],
) -> ProfileResponse:
    return ProfileResponse.model_validate(profile)


@router.patch("/me", response_model=ProfileResponse)
async def update_profile(
    payload: UpdateProfileRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[ProfileService, Depends(get_profile_service)],
) -> ProfileResponse:
    updated_profile = await service.update_display_name(profile, display_name=payload.display_name)
    return ProfileResponse.model_validate(updated_profile)

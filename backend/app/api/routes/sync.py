"""Full-profile sync endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.sync import get_sync_service
from app.modules.identity.models import Profile
from app.modules.sync.schemas import SyncSnapshotResponse
from app.modules.sync.service import SyncService

router = APIRouter()


@router.get("/snapshot", response_model=SyncSnapshotResponse)
async def get_sync_snapshot(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[SyncService, Depends(get_sync_service)],
) -> SyncSnapshotResponse:
    return await service.snapshot(profile_id=profile.id)

"""Public feature-request intake from the marketing landing page."""

from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.feedback.models import FeatureRequest
from app.modules.feedback.schemas import FeatureRequestCreate, FeatureRequestResponse

router = APIRouter()


@router.post(
    "",
    response_model=FeatureRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_feature_request(
    payload: FeatureRequestCreate,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> FeatureRequestResponse:
    row = FeatureRequest(
        id=uuid4(),
        name=payload.name,
        email=str(payload.email) if payload.email is not None else None,
        message=payload.message,
    )
    session.add(row)
    await session.flush()
    return FeatureRequestResponse(id=str(row.id))

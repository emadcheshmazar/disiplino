from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session

router = APIRouter()


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: Literal["backend"]


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(status="ok", service="backend")


@router.get("/health/ready", response_model=HealthResponse)
async def readiness_check(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> HealthResponse:
    """Report ready only after the request path can reach PostgreSQL."""
    await session.execute(text("SELECT 1"))
    return HealthResponse(status="ok", service="backend")

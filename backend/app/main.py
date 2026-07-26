from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.modules.notifications.scheduler import build_reminder_scheduler

HTTP_METHODS = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"})


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Run the reminder loop for exactly as long as the app serves requests."""
    scheduler = build_reminder_scheduler()
    if scheduler is not None:
        await scheduler.start()
    try:
        yield
    finally:
        if scheduler is not None:
            await scheduler.stop()


def api_methods(app: FastAPI) -> list[str]:
    """Every HTTP method the OpenAPI contract exposes.

    CORS is derived instead of hand-written, because a method missing from the
    allow list fails only in a browser preflight: server-side tests and curl
    keep passing while the feature is broken for every user.
    """
    return sorted(
        {
            method.upper()
            for operations in app.openapi()["paths"].values()
            for method in operations
            if method.upper() in HTTP_METHODS
        }
    )


def create_application() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        docs_url="/docs" if settings.is_development else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    app.include_router(api_router, prefix=settings.api_v1_prefix)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=api_methods(app),
        allow_headers=["Authorization", "Content-Type", "X-Disiplino-Profile-Token"],
    )
    return app


app = create_application()

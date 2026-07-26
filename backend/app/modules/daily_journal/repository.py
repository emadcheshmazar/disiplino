"""Persistence boundary for Daily Journal use cases."""

from datetime import date
from typing import Protocol, cast
from uuid import UUID

from app.modules.daily_journal.models import DailyEntry, DailyPhoto
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


class DailyJournalRepository(Protocol):
    async def get_entry(self, *, profile_id: UUID, day: date) -> DailyEntry | None: ...

    async def get_entry_by_id(self, *, entry_id: UUID) -> DailyEntry | None: ...

    async def create_entry(self, entry: DailyEntry) -> DailyEntry: ...

    async def list_photos(self, *, entry_id: UUID) -> list[DailyPhoto]: ...

    async def get_photo(self, *, profile_id: UUID, photo_id: UUID) -> DailyPhoto | None: ...

    async def create_photo(self, photo: DailyPhoto) -> DailyPhoto: ...

    async def delete_photo(self, photo: DailyPhoto) -> None: ...

    async def flush(self) -> None: ...


class SQLAlchemyDailyJournalRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_entry(self, *, profile_id: UUID, day: date) -> DailyEntry | None:
        statement = select(DailyEntry).where(
            DailyEntry.profile_id == profile_id, DailyEntry.day == day
        )
        return cast(DailyEntry | None, await self._session.scalar(statement))

    async def get_entry_by_id(self, *, entry_id: UUID) -> DailyEntry | None:
        statement = select(DailyEntry).where(DailyEntry.id == entry_id)
        return cast(DailyEntry | None, await self._session.scalar(statement))

    async def create_entry(self, entry: DailyEntry) -> DailyEntry:
        self._session.add(entry)
        await self._session.flush()
        await self._session.refresh(entry)
        return entry

    async def list_photos(self, *, entry_id: UUID) -> list[DailyPhoto]:
        statement = (
            select(DailyPhoto)
            .where(DailyPhoto.entry_id == entry_id)
            .order_by(DailyPhoto.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def get_photo(self, *, profile_id: UUID, photo_id: UUID) -> DailyPhoto | None:
        statement = select(DailyPhoto).where(
            DailyPhoto.profile_id == profile_id, DailyPhoto.id == photo_id
        )
        return cast(DailyPhoto | None, await self._session.scalar(statement))

    async def create_photo(self, photo: DailyPhoto) -> DailyPhoto:
        self._session.add(photo)
        await self._session.flush()
        await self._session.refresh(photo)
        return photo

    async def delete_photo(self, photo: DailyPhoto) -> None:
        await self._session.delete(photo)
        await self._session.flush()

    async def flush(self) -> None:
        await self._session.flush()

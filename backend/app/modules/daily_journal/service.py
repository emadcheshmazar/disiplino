"""Application use cases for the one Daily Journal entry per day."""

from datetime import date
from pathlib import Path
from uuid import UUID

from app.modules.daily_journal.models import DailyEntry, DailyPhoto
from app.modules.daily_journal.repository import DailyJournalRepository
from app.modules.media.images import (
    ALLOWED_IMAGE_TYPES,
    MAX_IMAGE_BYTES,
    ImageValidationError,
    store_image_data_url,
)

MAX_PHOTO_BYTES = MAX_IMAGE_BYTES
ALLOWED_CONTENT_TYPES = ALLOWED_IMAGE_TYPES


class DailyJournalError(Exception):
    """Base error for an invalid Daily Journal use case."""


class DailyPhotoNotFoundError(DailyJournalError):
    """Raised when a photo is not owned by the active Profile."""


class DailyPhotoValidationError(DailyJournalError):
    """Raised when an image is not a supported, bounded data URL."""


class DailyJournalService:
    def __init__(self, repository: DailyJournalRepository, media_root: str) -> None:
        self._repository = repository
        self._media_root = Path(media_root)

    async def get_entry(
        self, *, profile_id: UUID, day: date
    ) -> tuple[DailyEntry | None, list[DailyPhoto]]:
        entry = await self._repository.get_entry(profile_id=profile_id, day=day)
        return entry, await self._repository.list_photos(
            entry_id=entry.id
        ) if entry is not None else []

    async def update_note(
        self, *, profile_id: UUID, day: date, note: str | None
    ) -> tuple[DailyEntry, list[DailyPhoto]]:
        entry = await self._get_or_create_entry(profile_id=profile_id, day=day)
        entry.note = note
        await self._repository.flush()
        return entry, await self._repository.list_photos(entry_id=entry.id)

    async def add_photo(
        self,
        *,
        profile_id: UUID,
        day: date,
        data_url: str,
        client_id: UUID | None = None,
    ) -> tuple[DailyEntry, DailyPhoto]:
        if client_id is not None:
            existing = await self._repository.get_photo(
                profile_id=profile_id, photo_id=client_id
            )
            if existing is not None:
                entry = await self._repository.get_entry_by_id(entry_id=existing.entry_id)
                if entry is None:
                    raise DailyPhotoNotFoundError
                return entry, existing
        storage_key, content_type = self._store_data_url(profile_id=profile_id, data_url=data_url)
        entry = await self._get_or_create_entry(profile_id=profile_id, day=day)
        photo = await self._repository.create_photo(
            DailyPhoto(
                **({"id": client_id} if client_id is not None else {}),
                entry_id=entry.id,
                profile_id=profile_id,
                storage_key=storage_key,
                content_type=content_type,
            )
        )
        return entry, photo

    async def get_photo_file(self, *, profile_id: UUID, photo_id: UUID) -> tuple[DailyPhoto, Path]:
        photo = await self._repository.get_photo(profile_id=profile_id, photo_id=photo_id)
        if photo is None:
            raise DailyPhotoNotFoundError
        path = self._media_root / photo.storage_key
        if not path.is_file():
            raise DailyPhotoNotFoundError
        return photo, path

    async def delete_photo(self, *, profile_id: UUID, photo_id: UUID) -> None:
        photo, path = await self.get_photo_file(profile_id=profile_id, photo_id=photo_id)
        path.unlink(missing_ok=True)
        await self._repository.delete_photo(photo)

    async def _get_or_create_entry(self, *, profile_id: UUID, day: date) -> DailyEntry:
        entry = await self._repository.get_entry(profile_id=profile_id, day=day)
        if entry is not None:
            return entry
        return await self._repository.create_entry(DailyEntry(profile_id=profile_id, day=day))

    def _store_data_url(self, *, profile_id: UUID, data_url: str) -> tuple[str, str]:
        try:
            return store_image_data_url(self._media_root, f"journal/{profile_id}", data_url)
        except ImageValidationError as error:
            raise DailyPhotoValidationError(str(error)) from error

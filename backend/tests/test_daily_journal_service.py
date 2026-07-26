from datetime import UTC, date, datetime
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from app.modules.daily_journal.models import DailyEntry, DailyPhoto
from app.modules.daily_journal.service import DailyJournalService


class InMemoryDailyJournalRepository:
    def __init__(self) -> None:
        self.entries: dict[tuple[UUID, date], DailyEntry] = {}
        self.photos: dict[UUID, DailyPhoto] = {}

    async def get_entry(self, *, profile_id: UUID, day: date) -> DailyEntry | None:
        return self.entries.get((profile_id, day))

    async def create_entry(self, entry: DailyEntry) -> DailyEntry:
        entry.id = uuid4()
        entry.created_at = datetime.now(UTC)
        self.entries[(entry.profile_id, entry.day)] = entry
        return entry

    async def list_photos(self, *, entry_id: UUID) -> list[DailyPhoto]:
        return [photo for photo in self.photos.values() if photo.entry_id == entry_id]

    async def get_photo(self, *, profile_id: UUID, photo_id: UUID) -> DailyPhoto | None:
        photo = self.photos.get(photo_id)
        return photo if photo is not None and photo.profile_id == profile_id else None

    async def create_photo(self, photo: DailyPhoto) -> DailyPhoto:
        photo.id = uuid4()
        photo.created_at = datetime.now(UTC)
        self.photos[photo.id] = photo
        return photo

    async def delete_photo(self, photo: DailyPhoto) -> None:
        self.photos.pop(photo.id, None)

    async def flush(self) -> None:
        return None


@pytest.mark.asyncio
async def test_daily_journal_owns_one_note_and_profile_scoped_photo(tmp_path: Path) -> None:
    repository = InMemoryDailyJournalRepository()
    service = DailyJournalService(repository, str(tmp_path))
    profile_id = uuid4()
    day = date(2026, 7, 21)
    entry, _ = await service.update_note(profile_id=profile_id, day=day, note="امروز خوب بود")
    _, photo = await service.add_photo(
        profile_id=profile_id,
        day=day,
        data_url="data:image/png;base64,iVBORw0KGgo=",
    )

    assert entry.note == "امروز خوب بود"
    stored_photo, path = await service.get_photo_file(profile_id=profile_id, photo_id=photo.id)
    assert stored_photo.id == photo.id
    assert path.is_file()

    await service.delete_photo(profile_id=profile_id, photo_id=photo.id)
    assert not path.exists()

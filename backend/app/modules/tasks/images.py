"""The optional photo a task carries, kept beside its row like a Goal cover."""

from pathlib import Path
from uuid import UUID

from app.modules.media.images import store_image_data_url
from app.modules.tasks.domain import TaskImageNotFoundError, TaskNotFoundError
from app.modules.tasks.models import Task
from app.modules.tasks.repository import TaskRepository


class TaskImageService:
    """Kept apart from `TaskService` so the lifecycle rules stay free of file IO."""

    def __init__(self, repository: TaskRepository, media_root: str) -> None:
        self._repository = repository
        self._media_root = Path(media_root)

    async def set(self, *, profile_id: UUID, task_id: UUID, data_url: str) -> Task:
        task = await self._get(profile_id=profile_id, task_id=task_id)
        storage_key, content_type = store_image_data_url(
            self._media_root, f"tasks/{profile_id}", data_url
        )
        previous_key = task.image_storage_key
        task.image_storage_key = storage_key
        task.image_content_type = content_type
        await self._repository.flush()
        if previous_key is not None:
            (self._media_root / previous_key).unlink(missing_ok=True)
        return await self._get(profile_id=profile_id, task_id=task_id)

    async def get_file(self, *, profile_id: UUID, task_id: UUID) -> tuple[str, Path]:
        task = await self._get(profile_id=profile_id, task_id=task_id)
        if task.image_storage_key is None or task.image_content_type is None:
            raise TaskImageNotFoundError
        path = self._media_root / task.image_storage_key
        if not path.is_file():
            raise TaskImageNotFoundError
        return task.image_content_type, path

    async def delete(self, *, profile_id: UUID, task_id: UUID) -> Task:
        task = await self._get(profile_id=profile_id, task_id=task_id)
        if task.image_storage_key is not None:
            (self._media_root / task.image_storage_key).unlink(missing_ok=True)
        task.image_storage_key = None
        task.image_content_type = None
        await self._repository.flush()
        return await self._get(profile_id=profile_id, task_id=task_id)

    async def _get(self, *, profile_id: UUID, task_id: UUID) -> Task:
        task = await self._repository.get_task(profile_id=profile_id, task_id=task_id)
        if task is None:
            raise TaskNotFoundError
        return task

from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID

from app.modules.goals.models import Goal, GoalAction, GoalLinkType, GoalStatus
from app.modules.goals.schemas import GoalActionRequest, GoalRequest
from app.modules.habits.models import Habit
from app.modules.media.images import store_image_data_url
from app.modules.tasks.models import Task
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload


class GoalImageNotFoundError(Exception):
    """Raised when a goal has no stored cover image."""


class GoalService:
    def __init__(self, session: AsyncSession, media_root: str = "./media") -> None:
        self._session = session
        self._media_root = Path(media_root)

    async def list(self, *, profile_id: UUID, today_only: bool = False) -> list[Goal]:
        statement = select(Goal).options(selectinload(Goal.actions)).where(
            Goal.profile_id == profile_id
        )
        if today_only:
            statement = statement.where(
                Goal.status == GoalStatus.ACTIVE, Goal.show_on_today.is_(True)
            )
        return list((await self._session.scalars(statement.order_by(Goal.target_date.asc()))).all())

    async def create(self, *, profile_id: UUID, payload: GoalRequest) -> Goal:
        if payload.id is not None:
            existing = await self._session.scalar(
                select(Goal).options(selectinload(Goal.actions)).where(
                    Goal.id == payload.id, Goal.profile_id == profile_id
                )
            )
            if existing is not None:
                return existing
        await self._validate_actions(profile_id=profile_id, actions=payload.actions)
        goal = Goal(
            **({"id": payload.id} if payload.id is not None else {}),
            profile_id=profile_id,
            title=payload.title,
            target_date=payload.target_date,
            show_on_today=payload.show_on_today,
            actions=[
                GoalAction(item_type=action.item_type, item_id=action.item_id)
                for action in payload.actions
            ],
        )
        self._session.add(goal)
        await self._session.flush()
        # Re-read with the actions eagerly loaded; a bare refresh would leave the
        # relationship expired and break serialization outside the async context.
        return await self._get(profile_id, goal.id)

    async def update(self, *, profile_id: UUID, goal_id: UUID, payload: GoalRequest) -> Goal:
        goal = await self._get(profile_id, goal_id)
        await self._validate_actions(profile_id=profile_id, actions=payload.actions)
        goal.title = payload.title
        goal.target_date = payload.target_date
        goal.show_on_today = payload.show_on_today
        self._reconcile_actions(goal, payload.actions)
        return await self._flush_and_read(profile_id, goal_id)

    async def complete(self, *, profile_id: UUID, goal_id: UUID) -> Goal:
        goal = await self._get(profile_id, goal_id)
        goal.status = GoalStatus.COMPLETED
        goal.completed_at = datetime.now(UTC)
        return await self._flush_and_read(profile_id, goal_id)

    async def reopen(self, *, profile_id: UUID, goal_id: UUID) -> Goal:
        goal = await self._get(profile_id, goal_id)
        goal.status = GoalStatus.ACTIVE
        goal.completed_at = None
        return await self._flush_and_read(profile_id, goal_id)

    async def delete(self, *, profile_id: UUID, goal_id: UUID) -> None:
        goal = await self._get(profile_id, goal_id)
        if goal.image_storage_key is not None:
            (self._media_root / goal.image_storage_key).unlink(missing_ok=True)
        await self._session.delete(goal)
        await self._session.flush()

    async def set_image(self, *, profile_id: UUID, goal_id: UUID, data_url: str) -> Goal:
        goal = await self._get(profile_id, goal_id)
        storage_key, content_type = store_image_data_url(
            self._media_root, f"goals/{profile_id}", data_url
        )
        previous_key = goal.image_storage_key
        goal.image_storage_key = storage_key
        goal.image_content_type = content_type
        stored = await self._flush_and_read(profile_id, goal_id)
        if previous_key is not None:
            (self._media_root / previous_key).unlink(missing_ok=True)
        return stored

    async def get_image_file(self, *, profile_id: UUID, goal_id: UUID) -> tuple[str, Path]:
        goal = await self._get(profile_id, goal_id)
        if goal.image_storage_key is None or goal.image_content_type is None:
            raise GoalImageNotFoundError
        path = self._media_root / goal.image_storage_key
        if not path.is_file():
            raise GoalImageNotFoundError
        return goal.image_content_type, path

    async def delete_image(self, *, profile_id: UUID, goal_id: UUID) -> Goal:
        goal = await self._get(profile_id, goal_id)
        if goal.image_storage_key is not None:
            (self._media_root / goal.image_storage_key).unlink(missing_ok=True)
        goal.image_storage_key = None
        goal.image_content_type = None
        return await self._flush_and_read(profile_id, goal_id)

    def _reconcile_actions(self, goal: Goal, actions: Sequence[GoalActionRequest]) -> None:
        """Keep the links that stay; soft-delete removed ones for sync tombstones.

        Replacing the whole list would insert an identical row before the old one
        is removed, which the unique constraint on (goal, item type, item) rejects.
        """
        wanted = {(action.item_type, action.item_id) for action in actions}
        now = datetime.now(UTC)
        present: set[tuple[GoalLinkType, UUID]] = set()
        for existing in goal.actions:
            key = (existing.item_type, existing.item_id)
            if key in wanted:
                if existing.deleted_at is not None:
                    existing.deleted_at = None
                present.add(key)
            elif existing.deleted_at is None:
                existing.deleted_at = now
        for item_type, item_id in wanted - present:
            goal.actions.append(GoalAction(item_type=item_type, item_id=item_id))

    async def _flush_and_read(self, profile_id: UUID, goal_id: UUID) -> Goal:
        """Write, then read the goal back so no column stays expired.

        `updated_at` is a server-side value, so touching it after a flush would
        otherwise need lazy IO during serialization.
        """
        await self._session.flush()
        return await self._get(profile_id, goal_id)

    async def _get(self, profile_id: UUID, goal_id: UUID) -> Goal:
        goal = await self._session.scalar(
            select(Goal).options(selectinload(Goal.actions)).where(
                Goal.id == goal_id, Goal.profile_id == profile_id
            )
        )
        if goal is None:
            raise ValueError("Goal was not found.")
        return goal

    async def _validate_actions(
        self, *, profile_id: UUID, actions: Sequence[GoalActionRequest]
    ) -> None:
        seen_actions: set[tuple[GoalLinkType, UUID]] = set()
        for action in actions:
            identity = (action.item_type, action.item_id)
            if identity in seen_actions:
                raise ValueError("A goal action cannot be linked more than once.")
            seen_actions.add(identity)
            await self._validate_action(profile_id=profile_id, action=action)

    async def _validate_action(self, *, profile_id: UUID, action: GoalActionRequest) -> None:
        if action.item_type == GoalLinkType.TASK:
            item = await self._session.scalar(
                select(Task.id).where(
                    Task.id == action.item_id, Task.profile_id == profile_id
                )
            )
        else:
            item = await self._session.scalar(
                select(Habit.id).where(
                    Habit.id == action.item_id, Habit.profile_id == profile_id
                )
            )
        if item is None:
            raise ValueError("The linked action was not found.")

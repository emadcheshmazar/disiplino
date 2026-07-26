"""Persistence boundary for reminder use cases."""

from collections.abc import Iterable, Sequence
from datetime import date, datetime
from typing import Any, Protocol, cast
from uuid import UUID

from app.modules.goals.models import Goal
from app.modules.habits.models import Habit, HabitLog
from app.modules.notifications.anchors import ReminderTargets
from app.modules.notifications.domain import (
    ProfileClock,
    PushProvider,
    ReminderItemType,
    ScheduledReminderStatus,
)
from app.modules.notifications.models import (
    NotificationSettings,
    PushSubscription,
    ReminderRule,
    ScheduledReminder,
)
from app.modules.tasks.domain import TaskDayStatus
from app.modules.tasks.models import Task, TaskOccurrence
from sqlalchemy import ColumnElement, CursorResult, delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute


class NotificationRepository(Protocol):
    async def get_settings(self, *, profile_id: UUID) -> NotificationSettings | None: ...

    async def create_settings(self, settings: NotificationSettings) -> NotificationSettings: ...

    async def list_rules_for_items(
        self, *, profile_id: UUID, item_type: ReminderItemType, item_ids: Sequence[UUID]
    ) -> list[ReminderRule]: ...

    async def get_rule(self, *, profile_id: UUID, rule_id: UUID) -> ReminderRule | None: ...

    async def create_rule(self, rule: ReminderRule) -> ReminderRule: ...

    async def delete_rule(self, rule: ReminderRule) -> None: ...

    async def delete_pending_scheduled(self, *, rule_id: UUID) -> None: ...

    async def get_scheduled(
        self, *, profile_id: UUID, scheduled_id: UUID
    ) -> ScheduledReminder | None: ...

    async def list_unacknowledged(
        self, *, profile_id: UUID, since: datetime
    ) -> list[tuple[ScheduledReminder, ReminderRule]]: ...

    async def get_item_titles(
        self,
        *,
        profile_id: UUID,
        task_ids: Sequence[UUID],
        habit_ids: Sequence[UUID],
        goal_ids: Sequence[UUID],
    ) -> dict[tuple[ReminderItemType, UUID], str]: ...

    async def list_subscriptions(self, *, profile_id: UUID) -> list[PushSubscription]: ...

    async def get_subscription(
        self, *, provider: PushProvider, endpoint: str
    ) -> PushSubscription | None: ...

    async def create_subscription(self, subscription: PushSubscription) -> PushSubscription: ...

    async def delete_subscription(self, subscription: PushSubscription) -> None: ...

    async def flush(self) -> None: ...


class ReminderSchedulingRepository(Protocol):
    """The reads and writes the background loop needs, and nothing a request does."""

    async def list_enabled_rules(self) -> list[ReminderRule]: ...

    async def get_profile_clocks(
        self, *, profile_ids: Iterable[UUID]
    ) -> dict[UUID, ProfileClock]: ...

    async def load_targets(
        self, *, rules: Sequence[ReminderRule], start_day: date, end_day: date
    ) -> ReminderTargets: ...

    async def list_scheduled_in_range(
        self, *, rule_ids: Sequence[UUID], start_day: date, end_day: date
    ) -> list[ScheduledReminder]: ...

    async def add_scheduled(self, reminder: ScheduledReminder) -> None: ...

    async def delete_scheduled(self, *, scheduled_ids: Sequence[UUID]) -> int: ...

    async def delete_pending_for_rules(self, *, rule_ids: Sequence[UUID]) -> int: ...

    async def claim_due(self, *, now: datetime, limit: int) -> list[ScheduledReminder]: ...

    async def get_rules(self, *, rule_ids: Sequence[UUID]) -> dict[UUID, ReminderRule]: ...

    async def subscriptions_by_profile(
        self, *, profile_ids: Iterable[UUID]
    ) -> dict[UUID, list[PushSubscription]]: ...

    async def delete_subscription(self, subscription: PushSubscription) -> None: ...

    async def flush(self) -> None: ...


def item_column(item_type: ReminderItemType) -> InstrumentedAttribute[UUID | None]:
    """The reminder-rule column that owns this kind of item."""
    if item_type == ReminderItemType.TASK:
        return ReminderRule.task_id
    if item_type == ReminderItemType.HABIT:
        return ReminderRule.habit_id
    return ReminderRule.goal_id


class SQLAlchemyNotificationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_settings(self, *, profile_id: UUID) -> NotificationSettings | None:
        statement = select(NotificationSettings).where(
            NotificationSettings.profile_id == profile_id
        )
        return cast(NotificationSettings | None, await self._session.scalar(statement))

    async def create_settings(self, settings: NotificationSettings) -> NotificationSettings:
        self._session.add(settings)
        await self._session.flush()
        await self._session.refresh(settings)
        return settings

    async def list_rules_for_items(
        self, *, profile_id: UUID, item_type: ReminderItemType, item_ids: Sequence[UUID]
    ) -> list[ReminderRule]:
        if not item_ids:
            return []
        column = item_column(item_type)
        statement = (
            select(ReminderRule)
            .where(ReminderRule.profile_id == profile_id, column.in_(item_ids))
            .order_by(ReminderRule.offset_minutes.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def get_rule(self, *, profile_id: UUID, rule_id: UUID) -> ReminderRule | None:
        statement = select(ReminderRule).where(
            ReminderRule.id == rule_id, ReminderRule.profile_id == profile_id
        )
        return cast(ReminderRule | None, await self._session.scalar(statement))

    async def create_rule(self, rule: ReminderRule) -> ReminderRule:
        self._session.add(rule)
        await self._session.flush()
        await self._session.refresh(rule)
        return rule

    async def delete_rule(self, rule: ReminderRule) -> None:
        await self._session.delete(rule)
        await self._session.flush()

    async def delete_pending_scheduled(self, *, rule_id: UUID) -> None:
        await self._session.execute(
            delete(ScheduledReminder).where(
                ScheduledReminder.rule_id == rule_id,
                ScheduledReminder.status == ScheduledReminderStatus.PENDING,
            )
        )
        await self._session.flush()

    async def get_scheduled(
        self, *, profile_id: UUID, scheduled_id: UUID
    ) -> ScheduledReminder | None:
        statement = select(ScheduledReminder).where(
            ScheduledReminder.id == scheduled_id, ScheduledReminder.profile_id == profile_id
        )
        return cast(ScheduledReminder | None, await self._session.scalar(statement))

    async def list_unacknowledged(
        self, *, profile_id: UUID, since: datetime
    ) -> list[tuple[ScheduledReminder, ReminderRule]]:
        statement = (
            select(ScheduledReminder, ReminderRule)
            .join(ReminderRule, ReminderRule.id == ScheduledReminder.rule_id)
            .where(
                ScheduledReminder.profile_id == profile_id,
                ScheduledReminder.status == ScheduledReminderStatus.SENT,
                ScheduledReminder.acknowledged_at.is_(None),
                ScheduledReminder.fire_at >= since,
            )
            .order_by(ScheduledReminder.fire_at.asc())
        )
        result = await self._session.execute(statement)
        return list(cast(list[tuple[ScheduledReminder, ReminderRule]], result.tuples().all()))

    async def get_item_titles(
        self,
        *,
        profile_id: UUID,
        task_ids: Sequence[UUID],
        habit_ids: Sequence[UUID],
        goal_ids: Sequence[UUID],
    ) -> dict[tuple[ReminderItemType, UUID], str]:
        titles: dict[tuple[ReminderItemType, UUID], str] = {}
        sources: list[
            tuple[
                ReminderItemType,
                InstrumentedAttribute[UUID],
                InstrumentedAttribute[str],
                ColumnElement[bool],
                Sequence[UUID],
            ]
        ] = [
            (ReminderItemType.TASK, Task.id, Task.title, Task.profile_id == profile_id, task_ids),
            (
                ReminderItemType.HABIT,
                Habit.id,
                Habit.title,
                Habit.profile_id == profile_id,
                habit_ids,
            ),
            (ReminderItemType.GOAL, Goal.id, Goal.title, Goal.profile_id == profile_id, goal_ids),
        ]
        for item_type, id_column, title_column, owned_by_profile, item_ids in sources:
            if not item_ids:
                continue
            result = await self._session.execute(
                select(id_column, title_column).where(owned_by_profile, id_column.in_(item_ids))
            )
            for item_id, title in result.tuples().all():
                titles[(item_type, item_id)] = title
        return titles

    async def list_subscriptions(self, *, profile_id: UUID) -> list[PushSubscription]:
        statement = (
            select(PushSubscription)
            .where(PushSubscription.profile_id == profile_id)
            .order_by(PushSubscription.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def get_subscription(
        self, *, provider: PushProvider, endpoint: str
    ) -> PushSubscription | None:
        statement = select(PushSubscription).where(
            PushSubscription.provider == provider, PushSubscription.endpoint == endpoint
        )
        return cast(PushSubscription | None, await self._session.scalar(statement))

    async def create_subscription(self, subscription: PushSubscription) -> PushSubscription:
        self._session.add(subscription)
        await self._session.flush()
        await self._session.refresh(subscription)
        return subscription

    async def delete_subscription(self, subscription: PushSubscription) -> None:
        await self._session.delete(subscription)
        await self._session.flush()

    async def flush(self) -> None:
        await self._session.flush()


class SQLAlchemyReminderSchedulingRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_enabled_rules(self) -> list[ReminderRule]:
        statement = select(ReminderRule).where(ReminderRule.is_enabled.is_(True))
        return list((await self._session.scalars(statement)).all())

    async def get_profile_clocks(self, *, profile_ids: Iterable[UUID]) -> dict[UUID, ProfileClock]:
        """One clock per requested profile, defaulted where no settings row exists."""
        wanted = set(profile_ids)
        clocks = {profile_id: ProfileClock() for profile_id in wanted}
        if not wanted:
            return clocks
        statement = select(NotificationSettings).where(
            NotificationSettings.profile_id.in_(wanted)
        )
        for settings in (await self._session.scalars(statement)).all():
            clocks[settings.profile_id] = ProfileClock(
                timezone=settings.timezone,
                day_end_time=settings.day_end_time,
                push_enabled=settings.push_enabled,
            )
        return clocks

    async def load_targets(
        self, *, rules: Sequence[ReminderRule], start_day: date, end_day: date
    ) -> ReminderTargets:
        task_ids = {rule.task_id for rule in rules if rule.task_id is not None}
        habit_ids = {rule.habit_id for rule in rules if rule.habit_id is not None}
        goal_ids = {rule.goal_id for rule in rules if rule.goal_id is not None}
        targets = ReminderTargets(
            tasks={task.id: task for task in await self._load(Task, task_ids)},
            habits={habit.id: habit for habit in await self._load(Habit, habit_ids)},
            goals={goal.id: goal for goal in await self._load(Goal, goal_ids)},
        )
        if task_ids:
            occurrences = await self._session.execute(
                select(TaskOccurrence.task_id, TaskOccurrence.day, TaskOccurrence.status).where(
                    TaskOccurrence.task_id.in_(task_ids),
                    TaskOccurrence.day >= start_day,
                    TaskOccurrence.day <= end_day,
                )
            )
            for task_id, day, status in occurrences.tuples().all():
                targets.recorded_task_days.setdefault(task_id, set()).add(day)
                if status == TaskDayStatus.OPEN:
                    targets.open_task_days.setdefault(task_id, set()).add(day)
        if habit_ids:
            logs = await self._session.execute(
                select(HabitLog.habit_id, HabitLog.day).where(
                    HabitLog.habit_id.in_(habit_ids),
                    HabitLog.day >= start_day,
                    HabitLog.day <= end_day,
                    HabitLog.is_completed.is_(True),
                )
            )
            for habit_id, day in logs.tuples().all():
                targets.completed_habit_days.setdefault(habit_id, set()).add(day)
        return targets

    async def list_scheduled_in_range(
        self, *, rule_ids: Sequence[UUID], start_day: date, end_day: date
    ) -> list[ScheduledReminder]:
        if not rule_ids:
            return []
        statement = select(ScheduledReminder).where(
            ScheduledReminder.rule_id.in_(rule_ids),
            ScheduledReminder.target_day >= start_day,
            ScheduledReminder.target_day <= end_day,
        )
        return list((await self._session.scalars(statement)).all())

    async def add_scheduled(self, reminder: ScheduledReminder) -> None:
        self._session.add(reminder)

    async def delete_scheduled(self, *, scheduled_ids: Sequence[UUID]) -> int:
        if not scheduled_ids:
            return 0
        return await self._delete_scheduled_where(ScheduledReminder.id.in_(scheduled_ids))

    async def delete_pending_for_rules(self, *, rule_ids: Sequence[UUID]) -> int:
        if not rule_ids:
            return 0
        return await self._delete_scheduled_where(
            ScheduledReminder.rule_id.in_(rule_ids)
            & (ScheduledReminder.status == ScheduledReminderStatus.PENDING)
        )

    async def claim_due(self, *, now: datetime, limit: int) -> list[ScheduledReminder]:
        """Take ownership of what is due in one statement.

        The move out of `pending` is the claim itself, so a second worker — or a
        tick that overlaps the previous one — finds nothing left to send and the
        user never receives the same reminder twice.
        """
        due = (
            select(ScheduledReminder.id)
            .where(
                ScheduledReminder.status == ScheduledReminderStatus.PENDING,
                ScheduledReminder.fire_at <= now,
            )
            .order_by(ScheduledReminder.fire_at.asc())
            .limit(limit)
        )
        claim = (
            update(ScheduledReminder)
            .where(ScheduledReminder.id.in_(due))
            .values(
                status=ScheduledReminderStatus.SENDING,
                attempts=ScheduledReminder.attempts + 1,
            )
            .returning(ScheduledReminder.id)
            .execution_options(synchronize_session=False)
        )
        claimed_ids = list((await self._session.scalars(claim)).all())
        if not claimed_ids:
            return []
        claimed = await self._session.scalars(
            select(ScheduledReminder)
            .where(ScheduledReminder.id.in_(claimed_ids))
            .order_by(ScheduledReminder.fire_at.asc())
            .execution_options(populate_existing=True)
        )
        return list(claimed.all())

    async def get_rules(self, *, rule_ids: Sequence[UUID]) -> dict[UUID, ReminderRule]:
        if not rule_ids:
            return {}
        statement = select(ReminderRule).where(ReminderRule.id.in_(rule_ids))
        return {rule.id: rule for rule in (await self._session.scalars(statement)).all()}

    async def subscriptions_by_profile(
        self, *, profile_ids: Iterable[UUID]
    ) -> dict[UUID, list[PushSubscription]]:
        wanted = set(profile_ids)
        grouped: dict[UUID, list[PushSubscription]] = {profile_id: [] for profile_id in wanted}
        if not wanted:
            return grouped
        statement = select(PushSubscription).where(PushSubscription.profile_id.in_(wanted))
        for subscription in (await self._session.scalars(statement)).all():
            grouped[subscription.profile_id].append(subscription)
        return grouped

    async def delete_subscription(self, subscription: PushSubscription) -> None:
        await self._session.delete(subscription)

    async def flush(self) -> None:
        await self._session.flush()

    async def _delete_scheduled_where(self, condition: ColumnElement[bool]) -> int:
        result = await self._session.execute(delete(ScheduledReminder).where(condition))
        return cast(CursorResult[Any], result).rowcount

    async def _load[ModelT: (Task, Habit, Goal)](
        self, model: type[ModelT], item_ids: set[UUID]
    ) -> Sequence[ModelT]:
        if not item_ids:
            return []
        return (await self._session.scalars(select(model).where(model.id.in_(item_ids)))).all()

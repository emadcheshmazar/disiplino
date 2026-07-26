"""Builders shared by the reminder tests, so each test shows only its own point."""

from datetime import date, datetime, time
from uuid import uuid4

from app.modules.goals.models import Goal, GoalStatus
from app.modules.habits.domain import HabitSchedule
from app.modules.habits.models import Habit, HabitLog
from app.modules.identity.models import Profile
from app.modules.notifications.domain import (
    DEFAULT_DAY_END_TIME,
    PushProvider,
    ScheduledReminderStatus,
)
from app.modules.notifications.models import (
    NotificationSettings,
    PushSubscription,
    ReminderRule,
    ScheduledReminder,
)
from app.modules.notifications.push import PushOutcome, PushResult, ReminderPayload
from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskKind,
    TaskOccurrenceType,
    TaskPriority,
    TaskStatus,
)
from app.modules.tasks.models import Task, TaskOccurrence
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

TEHRAN = "Asia/Tehran"


class RecordingSender:
    """A push service that answers however the test needs it to."""

    def __init__(self, result: PushResult | None = None) -> None:
        self._result = result or PushResult(PushOutcome.DELIVERED)
        self.deliveries: list[tuple[str, ReminderPayload]] = []

    @property
    def is_configured(self) -> bool:
        return True

    async def send(
        self, *, subscription: PushSubscription, payload: ReminderPayload
    ) -> PushResult:
        self.deliveries.append((subscription.endpoint, payload))
        return self._result


async def create_profile(
    session: AsyncSession,
    *,
    timezone: str = TEHRAN,
    day_end_time: time = DEFAULT_DAY_END_TIME,
    push_enabled: bool = True,
) -> Profile:
    profile = Profile(display_name="عماد", token_hash=uuid4().hex)
    session.add(profile)
    await session.flush()
    session.add(
        NotificationSettings(
            profile_id=profile.id,
            timezone=timezone,
            day_end_time=day_end_time,
            push_enabled=push_enabled,
        )
    )
    await session.flush()
    return profile


async def create_task(
    session: AsyncSession,
    *,
    profile: Profile,
    title: str = "تسک",
    day: date | None = None,
    due_time: time | None = None,
    day_status: TaskDayStatus = TaskDayStatus.OPEN,
) -> Task:
    """A one-off task, planned for a day when it is given one."""
    task = Task(
        profile_id=profile.id,
        kind=TaskKind.ONE_OFF,
        title=title,
        priority=TaskPriority.NORMAL,
        status=TaskStatus.TODAY_OPEN if day else TaskStatus.INBOX,
        due_time=due_time,
    )
    session.add(task)
    await session.flush()
    if day is not None:
        session.add(
            TaskOccurrence(
                profile_id=profile.id,
                task_id=task.id,
                day=day,
                occurrence_type=TaskOccurrenceType.SCHEDULED,
                status=day_status,
            )
        )
        await session.flush()
    return task


async def create_recurring_task(
    session: AsyncSession,
    *,
    profile: Profile,
    start: date,
    schedule: RecurrenceSchedule = RecurrenceSchedule.DAILY,
    weekdays: list[int] | None = None,
    end: date | None = None,
    due_time: time | None = None,
) -> Task:
    task = Task(
        profile_id=profile.id,
        kind=TaskKind.RECURRING,
        title="تسک تکرارشونده",
        priority=TaskPriority.NORMAL,
        status=TaskStatus.TODAY_OPEN,
        recurrence_schedule=schedule,
        recurrence_weekdays=weekdays,
        recurrence_start=start,
        recurrence_end=end,
        due_time=due_time,
    )
    session.add(task)
    await session.flush()
    return task


async def create_habit(
    session: AsyncSession,
    *,
    profile: Profile,
    schedule: HabitSchedule = HabitSchedule.DAILY,
    weekdays: list[int] | None = None,
) -> Habit:
    habit = Habit(
        profile_id=profile.id, title="عادت", schedule=schedule, weekdays=weekdays or []
    )
    session.add(habit)
    await session.flush()
    return habit


async def log_habit(session: AsyncSession, *, profile: Profile, habit: Habit, day: date) -> None:
    session.add(
        HabitLog(profile_id=profile.id, habit_id=habit.id, day=day, is_completed=True)
    )
    await session.flush()


async def create_goal(
    session: AsyncSession,
    *,
    profile: Profile,
    target_date: date,
    title: str = "هدف",
    status: GoalStatus = GoalStatus.ACTIVE,
) -> Goal:
    goal = Goal(
        profile_id=profile.id, title=title, target_date=target_date, status=status
    )
    session.add(goal)
    await session.flush()
    return goal


async def add_rule(
    session: AsyncSession,
    *,
    profile: Profile,
    offset_minutes: int,
    task: Task | None = None,
    habit: Habit | None = None,
    goal: Goal | None = None,
) -> ReminderRule:
    rule = ReminderRule(
        profile_id=profile.id,
        task_id=None if task is None else task.id,
        habit_id=None if habit is None else habit.id,
        goal_id=None if goal is None else goal.id,
        offset_minutes=offset_minutes,
        is_enabled=True,
    )
    session.add(rule)
    await session.flush()
    return rule


async def queue_reminder(
    session: AsyncSession,
    *,
    profile: Profile,
    rule: ReminderRule,
    target_day: date,
    fire_at: datetime,
    status: ScheduledReminderStatus = ScheduledReminderStatus.PENDING,
) -> ScheduledReminder:
    reminder = ScheduledReminder(
        profile_id=profile.id,
        rule_id=rule.id,
        target_day=target_day,
        fire_at=fire_at,
        status=status,
        sent_at=fire_at if status == ScheduledReminderStatus.SENT else None,
    )
    session.add(reminder)
    await session.flush()
    return reminder


async def add_subscription(
    session: AsyncSession, *, profile: Profile, endpoint: str = "https://push.example/device"
) -> PushSubscription:
    subscription = PushSubscription(
        profile_id=profile.id,
        provider=PushProvider.WEB_PUSH,
        endpoint=endpoint,
        p256dh_key="p256dh",
        auth_key="auth",
    )
    session.add(subscription)
    await session.flush()
    return subscription


async def queued_reminders(session: AsyncSession) -> list[ScheduledReminder]:
    statement = select(ScheduledReminder).order_by(
        ScheduledReminder.fire_at.asc(), ScheduledReminder.target_day.asc()
    )
    return list((await session.scalars(statement)).all())

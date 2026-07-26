"""Cross-module, read-only queries for Calendar History."""

from calendar import monthrange
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, timedelta
from uuid import UUID

from app.modules.calendar.schemas import (
    CalendarDayDetailResponse,
    CalendarDaySummary,
    CalendarGoalResponse,
    CalendarMonthResponse,
    HabitHistoryResponse,
    JournalHistoryResponse,
    TaskHistoryResponse,
)
from app.modules.daily_journal.models import DailyEntry, DailyPhoto
from app.modules.goals.models import Goal, GoalStatus
from app.modules.habits.domain import is_scheduled_for_day as is_habit_scheduled_for_day
from app.modules.habits.models import Habit, HabitLog
from app.modules.tasks.domain import TaskDayStatus, TaskKind, TaskStatus
from app.modules.tasks.domain import is_scheduled_for_day as is_task_scheduled_for_day
from app.modules.tasks.models import Task, TaskOccurrence
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


@dataclass(frozen=True)
class CalendarTaskEntry:
    """A task on a day, either as it was recorded or as its recurrence plans it."""

    task: Task
    day: date
    status: TaskDayStatus
    is_planned: bool


class CalendarHistoryService:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def month(self, *, profile_id: UUID, month: date) -> CalendarMonthResponse:
        first_day = month.replace(day=1)
        last_day = month.replace(day=monthrange(month.year, month.month)[1])
        return await self.range(profile_id=profile_id, start=first_day, end=last_day)

    async def range(
        self, *, profile_id: UUID, start: date, end: date
    ) -> CalendarMonthResponse:
        """Return day summaries for an arbitrary range so a Jalali month fits one call."""
        first_day, last_day = start, end
        task_entries = await self._task_entries(
            profile_id=profile_id, start=first_day, end=last_day
        )
        habits = await self._habits(profile_id=profile_id)
        logs = await self._habit_logs(profile_id=profile_id, start=first_day, end=last_day)
        journal_covers = await self._journal_covers(
            profile_id=profile_id, start=first_day, end=last_day
        )
        goals_by_day = await self._goals_by_day(
            profile_id=profile_id, start=first_day, end=last_day
        )
        tasks_by_day: dict[date, list[CalendarTaskEntry]] = {}
        for entry in task_entries:
            tasks_by_day.setdefault(entry.day, []).append(entry)
        logs_by_day = {(log.habit_id, log.day): log for log in logs}
        summaries: list[CalendarDaySummary] = []
        for offset in range((last_day - first_day).days + 1):
            current_day = first_day + timedelta(days=offset)
            day_records = tasks_by_day.get(current_day, [])
            scheduled_habits = [
                habit
                for habit in habits
                if is_habit_scheduled_for_day(habit.schedule, habit.weekdays, current_day)
            ]
            completed_habit_count = sum(
                log.is_completed
                for habit in scheduled_habits
                if (log := logs_by_day.get((habit.id, current_day))) is not None
            )
            summaries.append(
                CalendarDaySummary(
                    day=current_day,
                    task_count=len(day_records),
                    completed_task_count=sum(
                        entry.status == TaskDayStatus.COMPLETED for entry in day_records
                    ),
                    scheduled_habit_count=len(scheduled_habits),
                    completed_habit_count=completed_habit_count,
                    has_journal=current_day in journal_covers,
                    journal_photo_id=journal_covers.get(current_day),
                    has_goal_due=bool(goals_by_day.get(current_day)),
                    goals=[
                        self._goal_response(goal) for goal in goals_by_day.get(current_day, [])
                    ],
                )
            )
        return CalendarMonthResponse(month=first_day, days=summaries)

    async def day_detail(self, *, profile_id: UUID, day: date) -> CalendarDayDetailResponse:
        task_entries = await self._task_entries(profile_id=profile_id, start=day, end=day)
        habits = await self._habits(profile_id=profile_id)
        logs = await self._habit_logs(profile_id=profile_id, start=day, end=day)
        log_by_habit = {log.habit_id: log for log in logs}
        goals_by_day = await self._goals_by_day(profile_id=profile_id, start=day, end=day)
        entry = await self._session.scalar(
            select(DailyEntry).where(DailyEntry.profile_id == profile_id, DailyEntry.day == day)
        )
        photos = []
        if entry is not None:
            statement = select(DailyPhoto).where(DailyPhoto.entry_id == entry.id)
            photos = list((await self._session.scalars(statement)).all())
        return CalendarDayDetailResponse(
            day=day,
            tasks=[
                TaskHistoryResponse(
                    id=entry.task.id,
                    title=entry.task.title,
                    priority=entry.task.priority,
                    status=entry.status,
                    is_planned=entry.is_planned,
                )
                for entry in task_entries
            ],
            habits=[
                HabitHistoryResponse(
                    id=habit.id,
                    title=habit.title,
                    is_completed=log_by_habit[habit.id].is_completed
                    if habit.id in log_by_habit
                    else False,
                    value=log_by_habit[habit.id].value if habit.id in log_by_habit else None,
                    unit=habit.unit,
                )
                for habit in habits
                if is_habit_scheduled_for_day(habit.schedule, habit.weekdays, day)
            ],
            goals=[self._goal_response(goal) for goal in goals_by_day.get(day, [])],
            journal=JournalHistoryResponse(
                note=entry.note, photo_ids=[photo.id for photo in photos]
            )
            if entry is not None
            else None,
        )

    async def _task_entries(
        self, *, profile_id: UUID, start: date, end: date
    ) -> list[CalendarTaskEntry]:
        """Recorded days plus the recurring days that were never opened.

        An occurrence row is only written when a day is opened in Today, so a
        calendar built from rows alone would hide every upcoming repeat and every
        day the app was not used.
        """
        entries = [
            CalendarTaskEntry(
                task=task, day=occurrence.day, status=occurrence.status, is_planned=False
            )
            for task, occurrence in await self._task_records(
                profile_id=profile_id, start=start, end=end
            )
        ]
        recorded = {(entry.task.id, entry.day) for entry in entries}
        for task in await self._recurring_tasks(profile_id=profile_id, start=start, end=end):
            entries.extend(
                CalendarTaskEntry(
                    task=task, day=day, status=TaskDayStatus.OPEN, is_planned=True
                )
                for day in self._scheduled_days(task, start, end)
                if (task.id, day) not in recorded
            )
        entries.sort(key=lambda entry: (entry.day, entry.is_planned, entry.task.created_at))
        return entries

    async def _task_records(
        self, *, profile_id: UUID, start: date, end: date
    ) -> list[tuple[Task, TaskOccurrence]]:
        statement = (
            select(Task, TaskOccurrence)
            .join(TaskOccurrence, TaskOccurrence.task_id == Task.id)
            .where(Task.profile_id == profile_id, TaskOccurrence.day.between(start, end))
            .order_by(TaskOccurrence.day.asc(), Task.created_at.asc())
        )
        return list((await self._session.execute(statement)).tuples().all())

    async def _recurring_tasks(self, *, profile_id: UUID, start: date, end: date) -> list[Task]:
        statement = (
            select(Task)
            .where(
                Task.profile_id == profile_id,
                Task.kind == TaskKind.RECURRING,
                Task.status != TaskStatus.DELETED,
                Task.archived_at.is_(None),
                Task.recurrence_start.is_not(None),
                Task.recurrence_start <= end,
                (Task.recurrence_end.is_(None)) | (Task.recurrence_end >= start),
            )
            .order_by(Task.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    @staticmethod
    def _scheduled_days(task: Task, start: date, end: date) -> Iterator[date]:
        """The days this task repeats on, never reaching outside its own window."""
        first = max(start, task.recurrence_start) if task.recurrence_start else start
        last = min(end, task.recurrence_end) if task.recurrence_end else end
        for offset in range((last - first).days + 1):
            day = first + timedelta(days=offset)
            if is_task_scheduled_for_day(
                task.recurrence_schedule, task.recurrence_weekdays or [], day
            ):
                yield day

    async def _habits(self, *, profile_id: UUID) -> list[Habit]:
        """Return active and archived habits so past history stays intact."""
        statement = select(Habit).where(Habit.profile_id == profile_id)
        return list((await self._session.scalars(statement)).all())

    async def _habit_logs(self, *, profile_id: UUID, start: date, end: date) -> list[HabitLog]:
        statement = select(HabitLog).where(
            HabitLog.profile_id == profile_id, HabitLog.day.between(start, end)
        )
        return list((await self._session.scalars(statement)).all())

    async def _journal_covers(
        self, *, profile_id: UUID, start: date, end: date
    ) -> dict[date, UUID | None]:
        """Every day that has an entry, mapped to the first photo it carries.

        The oldest photo becomes the day's cover, so a day keeps the same face
        in the grid as more photos are added.
        """
        statement = (
            select(DailyEntry.day, DailyPhoto.id)
            .outerjoin(DailyPhoto, DailyPhoto.entry_id == DailyEntry.id)
            .where(DailyEntry.profile_id == profile_id, DailyEntry.day.between(start, end))
            .order_by(DailyEntry.day.asc(), DailyPhoto.created_at.asc())
        )
        covers: dict[date, UUID | None] = {}
        for day, photo_id in (await self._session.execute(statement)).tuples().all():
            if covers.get(day) is None:
                covers[day] = photo_id
        return covers

    async def _goals_by_day(
        self, *, profile_id: UUID, start: date, end: date
    ) -> dict[date, list[Goal]]:
        statement = (
            select(Goal)
            .where(Goal.profile_id == profile_id, Goal.target_date.between(start, end))
            .order_by(Goal.target_date.asc(), Goal.created_at.asc())
        )
        goals_by_day: dict[date, list[Goal]] = {}
        for goal in (await self._session.scalars(statement)).all():
            goals_by_day.setdefault(goal.target_date, []).append(goal)
        return goals_by_day

    @staticmethod
    def _goal_response(goal: Goal) -> CalendarGoalResponse:
        return CalendarGoalResponse(
            id=goal.id,
            title=goal.title,
            has_image=goal.has_image,
            is_completed=goal.status == GoalStatus.COMPLETED,
            updated_at=goal.updated_at,
        )

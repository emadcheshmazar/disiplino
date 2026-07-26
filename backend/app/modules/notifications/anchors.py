"""What a reminder points at, and whether that day still deserves one."""

from dataclasses import dataclass, field
from datetime import date, time
from uuid import UUID

from app.modules.goals.models import Goal, GoalStatus
from app.modules.habits.domain import is_scheduled_for_day as is_habit_scheduled_for_day
from app.modules.habits.models import Habit
from app.modules.notifications.models import ReminderRule
from app.modules.tasks.domain import TaskKind, TaskStatus
from app.modules.tasks.domain import is_scheduled_for_day as is_task_scheduled_for_day
from app.modules.tasks.models import Task


@dataclass(frozen=True, slots=True)
class ReminderTargets:
    """Every item a batch of rules points at, plus the days already settled.

    The materializer and the dispatcher ask the same two questions — when does
    this item happen, and does it still need a nudge — so they read the answers
    from one loaded snapshot instead of each growing its own version of the rule.
    """

    tasks: dict[UUID, Task] = field(default_factory=dict)
    habits: dict[UUID, Habit] = field(default_factory=dict)
    goals: dict[UUID, Goal] = field(default_factory=dict)
    #: Days the task has at least one open occurrence on.
    open_task_days: dict[UUID, set[date]] = field(default_factory=dict)
    #: Days the task has any occurrence on at all, open or closed.
    recorded_task_days: dict[UUID, set[date]] = field(default_factory=dict)
    completed_habit_days: dict[UUID, set[date]] = field(default_factory=dict)

    def title(self, *, rule: ReminderRule) -> str | None:
        """The item's own words, which the notification is built around."""
        if rule.task_id is not None:
            task = self.tasks.get(rule.task_id)
            return None if task is None else task.title
        if rule.habit_id is not None:
            habit = self.habits.get(rule.habit_id)
            return None if habit is None else habit.title
        goal = self.goals.get(rule.item_id)
        return None if goal is None else goal.title

    def due_time(self, *, rule: ReminderRule) -> time | None:
        """The item's own time of day, or nothing when it only owns a day.

        A habit and a goal have no clock of their own, so their anchor falls back
        to the profile's end of day rather than to an invented hour.
        """
        if rule.task_id is None:
            return None
        task = self.tasks.get(rule.task_id)
        return None if task is None else task.due_time

    def needs_reminder(self, *, rule: ReminderRule, day: date) -> bool:
        """Whether this rule still has something to say on this day."""
        if rule.task_id is not None:
            return self._task_needs_reminder(self.tasks.get(rule.task_id), day)
        if rule.habit_id is not None:
            return self._habit_needs_reminder(self.habits.get(rule.habit_id), day)
        return self._goal_needs_reminder(self.goals.get(rule.item_id), day)

    def _task_needs_reminder(self, task: Task | None, day: date) -> bool:
        if task is None or task.archived_at is not None or task.status == TaskStatus.DELETED:
            return False
        if task.kind == TaskKind.ONE_OFF:
            # A one-off task carries no schedule, so the day it was planned for is
            # the only thing that says when it is due.
            return day in self.open_task_days.get(task.id, set())
        if task.recurrence_start is None or day < task.recurrence_start:
            return False
        if task.recurrence_end is not None and day > task.recurrence_end:
            return False
        if not is_task_scheduled_for_day(
            task.recurrence_schedule, task.recurrence_weekdays or [], day
        ):
            return False
        # A repeat has no occurrence until the day is opened, so an untouched day
        # counts as open; a day that was closed already had its answer.
        return day in self.open_task_days.get(task.id, set()) or day not in (
            self.recorded_task_days.get(task.id, set())
        )

    def _habit_needs_reminder(self, habit: Habit | None, day: date) -> bool:
        if habit is None or not habit.is_active:
            return False
        if not is_habit_scheduled_for_day(habit.schedule, habit.weekdays, day):
            return False
        return day not in self.completed_habit_days.get(habit.id, set())

    @staticmethod
    def _goal_needs_reminder(goal: Goal | None, day: date) -> bool:
        if goal is None or goal.status == GoalStatus.COMPLETED:
            return False
        return day == goal.target_date

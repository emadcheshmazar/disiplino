import type {
  CalendarDayDetail,
  CalendarDaySummary,
  CalendarMonth,
  TaskPriority,
} from "@/features/identity/types";
import { isScheduledForDay as isHabitScheduledForDay } from "@/features/habits/domain/habit-domain";
import { eachIsoDay } from "@/features/storage/lib/date-iso";
import type {
  DailyEntryRecord,
  DailyPhotoRecord,
  GoalRecord,
  HabitLogRecord,
  HabitRecord,
  TaskOccurrenceRecord,
  TaskRecord,
} from "@/features/storage/types";
import { TaskDayStatus, TaskKind, TaskStatus, isScheduledForDay as isTaskScheduledForDay } from "@/features/tasks/domain/task-domain";

export interface CalendarAggregateInput {
  start: string;
  end: string;
  tasks: TaskRecord[];
  occurrences: TaskOccurrenceRecord[];
  habits: HabitRecord[];
  habitLogs: HabitLogRecord[];
  goals: GoalRecord[];
  dailyEntries: DailyEntryRecord[];
  dailyPhotos: DailyPhotoRecord[];
}

interface CalendarTaskEntry {
  task: TaskRecord;
  day: string;
  status: string;
  is_planned: boolean;
}

function scheduledDays(task: TaskRecord, start: string, end: string): string[] {
  const first =
    task.recurrence_start && task.recurrence_start > start ? task.recurrence_start : start;
  const last = task.recurrence_end && task.recurrence_end < end ? task.recurrence_end : end;
  if (first > last) return [];
  return eachIsoDay(first, last).filter((day) =>
    isTaskScheduledForDay(task.recurrence_schedule, task.recurrence_weekdays, day),
  );
}

function taskEntries(input: CalendarAggregateInput): CalendarTaskEntry[] {
  const liveTasks = new Map(
    input.tasks
      .filter((task) => !task.deleted_at && task.status !== TaskStatus.DELETED)
      .map((task) => [task.id, task]),
  );
  const entries: CalendarTaskEntry[] = [];
  for (const occurrence of input.occurrences) {
    if (occurrence.day < input.start || occurrence.day > input.end) continue;
    const task = liveTasks.get(occurrence.task_id);
    if (!task) continue;
    entries.push({
      task,
      day: occurrence.day,
      status: occurrence.status,
      is_planned: false,
    });
  }
  const recorded = new Set(entries.map((entry) => `${entry.task.id}:${entry.day}`));
  for (const task of liveTasks.values()) {
    if (task.kind !== TaskKind.RECURRING || task.archived_at || !task.recurrence_start) continue;
    if (task.recurrence_start > input.end) continue;
    if (task.recurrence_end && task.recurrence_end < input.start) continue;
    for (const day of scheduledDays(task, input.start, input.end)) {
      if (recorded.has(`${task.id}:${day}`)) continue;
      entries.push({
        task,
        day,
        status: TaskDayStatus.OPEN,
        is_planned: true,
      });
    }
  }
  entries.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      Number(a.is_planned) - Number(b.is_planned) ||
      a.task.created_at.localeCompare(b.task.created_at),
  );
  return entries;
}

function goalResponse(goal: GoalRecord) {
  return {
    id: goal.id,
    title: goal.title,
    has_image: goal.has_image,
    is_completed: goal.status === "completed",
    updated_at: goal.updated_at,
  };
}

export function buildRangeSummary(input: CalendarAggregateInput): CalendarMonth {
  const entries = taskEntries(input);
  const tasksByDay = new Map<string, CalendarTaskEntry[]>();
  for (const entry of entries) {
    const list = tasksByDay.get(entry.day) ?? [];
    list.push(entry);
    tasksByDay.set(entry.day, list);
  }
  const logsByKey = new Map(
    input.habitLogs
      .filter((log) => !log.deleted_at)
      .map((log) => [`${log.habit_id}:${log.day}`, log]),
  );
  const photosByEntry = new Map<string, DailyPhotoRecord[]>();
  for (const photo of input.dailyPhotos.filter((row) => !row.deleted_at)) {
    const list = photosByEntry.get(photo.entry_id) ?? [];
    list.push(photo);
    photosByEntry.set(photo.entry_id, list);
  }
  const journalCovers = new Map<string, string | null>();
  for (const entry of input.dailyEntries.filter((row) => !row.deleted_at)) {
    if (entry.day < input.start || entry.day > input.end) continue;
    const photos = (photosByEntry.get(entry.id) ?? []).sort((a, b) =>
      a.created_at.localeCompare(b.created_at),
    );
    journalCovers.set(entry.day, photos[0]?.id ?? null);
  }
  const goalsByDay = new Map<string, GoalRecord[]>();
  for (const goal of input.goals.filter((row) => !row.deleted_at)) {
    if (goal.target_date < input.start || goal.target_date > input.end) continue;
    const list = goalsByDay.get(goal.target_date) ?? [];
    list.push(goal);
    goalsByDay.set(goal.target_date, list);
  }

  const days: CalendarDaySummary[] = eachIsoDay(input.start, input.end).map((currentDay) => {
    const dayRecords = tasksByDay.get(currentDay) ?? [];
    const scheduledHabits = input.habits.filter(
      (habit) =>
        !habit.deleted_at && isHabitScheduledForDay(habit.schedule, habit.weekdays, currentDay),
    );
    const completedHabitCount = scheduledHabits.reduce((count, habit) => {
      const log = logsByKey.get(`${habit.id}:${currentDay}`);
      return count + (log?.is_completed ? 1 : 0);
    }, 0);
    const dayGoals = goalsByDay.get(currentDay) ?? [];
    return {
      day: currentDay,
      task_count: dayRecords.length,
      completed_task_count: dayRecords.filter((entry) => entry.status === TaskDayStatus.COMPLETED)
        .length,
      scheduled_habit_count: scheduledHabits.length,
      completed_habit_count: completedHabitCount,
      has_journal: journalCovers.has(currentDay),
      journal_photo_id: journalCovers.get(currentDay) ?? null,
      has_goal_due: dayGoals.length > 0,
      goals: dayGoals.map(goalResponse),
    };
  });

  return { month: input.start, days };
}

export function buildDayDetail(
  input: CalendarAggregateInput & { day: string },
): CalendarDayDetail {
  const range = buildRangeSummary({ ...input, start: input.day, end: input.day });
  void range;
  const entries = taskEntries({ ...input, start: input.day, end: input.day });
  const logsByHabit = new Map(
    input.habitLogs
      .filter((log) => !log.deleted_at && log.day === input.day)
      .map((log) => [log.habit_id, log]),
  );
  const entry = input.dailyEntries.find(
    (row) => !row.deleted_at && row.profile_id && row.day === input.day,
  );
  const photos = entry
    ? input.dailyPhotos.filter((photo) => !photo.deleted_at && photo.entry_id === entry.id)
    : [];
  const goals = input.goals.filter(
    (goal) => !goal.deleted_at && goal.target_date === input.day,
  );
  return {
    day: input.day,
    tasks: entries.map((item) => ({
      id: item.task.id,
      title: item.task.title,
      priority: item.task.priority as TaskPriority,
      status: item.status,
      is_planned: item.is_planned,
    })),
    habits: input.habits
      .filter(
        (habit) =>
          !habit.deleted_at && isHabitScheduledForDay(habit.schedule, habit.weekdays, input.day),
      )
      .map((habit) => {
        const log = logsByHabit.get(habit.id);
        return {
          id: habit.id,
          title: habit.title,
          is_completed: log?.is_completed ?? false,
          value: log?.value ?? null,
          unit: habit.unit,
        };
      }),
    goals: goals.map(goalResponse),
    journal: entry
      ? { note: entry.note, photo_ids: photos.map((photo) => photo.id) }
      : null,
  };
}

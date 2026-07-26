import type {
  Habit,
  HabitHeatmap,
  HabitSchedule,
  HabitToday,
  ReminderSettingsPayload,
} from "@/features/identity/types";
import {
  HabitDomainError,
  HabitNotFoundError,
  completionFromValue,
  isScheduledForDay,
  validateWeekdays,
} from "@/features/habits/domain/habit-domain";
import { buildHeatmap, calculateStreak } from "@/features/habits/domain/habit-queries";
import { getDomainDb } from "@/features/storage/db";
import { nowIso } from "@/features/storage/lib/date-iso";
import { requireActiveProfileId } from "@/features/storage/lib/session";
import { enqueueOutbox } from "@/features/storage/outbox";
import type { HabitLogRecord, HabitRecord } from "@/features/storage/types";

function toHabit(row: HabitRecord): Habit {
  return {
    id: row.id,
    title: row.title,
    schedule: row.schedule,
    weekdays: row.weekdays,
    minimum_value: row.minimum_value,
    unit: row.unit,
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

async function completedDays(habitId: string, untilDay: string): Promise<Set<string>> {
  const logs = await getDomainDb()
    .habitLogs.where("habit_id")
    .equals(habitId)
    .filter((log) => !log.deleted_at && log.is_completed && log.day <= untilDay)
    .toArray();
  return new Set(logs.map((log) => log.day));
}

export async function getTodayHabits(_token: string, day: string): Promise<HabitToday[]> {
  const profileId = await requireActiveProfileId();
  const habits = await getDomainDb()
    .habits.where("profile_id")
    .equals(profileId)
    .filter((habit) => habit.is_active && !habit.deleted_at)
    .toArray();
  const scheduled = habits.filter((habit) =>
    isScheduledForDay(habit.schedule, habit.weekdays, day),
  );
  const result: HabitToday[] = [];
  for (const habit of scheduled) {
    const log = await getDomainDb()
      .habitLogs.where("[habit_id+day]")
      .equals([habit.id, day])
      .first();
    const streak = calculateStreak(
      await completedDays(habit.id, day),
      habit.schedule,
      habit.weekdays,
      day,
    );
    result.push({
      ...toHabit(habit),
      day,
      is_completed: log?.is_completed ?? false,
      value: log?.value ?? null,
      streak,
    });
  }
  return result;
}

export async function getHabits(_token: string): Promise<Habit[]> {
  const profileId = await requireActiveProfileId();
  const habits = await getDomainDb()
    .habits.where("profile_id")
    .equals(profileId)
    .filter((habit) => habit.is_active && !habit.deleted_at)
    .toArray();
  return habits.map(toHabit);
}

export async function createHabit(
  _token: string,
  input: {
    title: string;
    schedule: HabitSchedule;
    weekdays: number[];
    minimum_value?: string;
    unit?: string;
    reminders?: ReminderSettingsPayload;
    id?: string;
  },
): Promise<Habit> {
  const profileId = await requireActiveProfileId();
  const id = input.id ?? crypto.randomUUID();
  const stamp = nowIso();
  const habit: HabitRecord = {
    id,
    profile_id: profileId,
    title: input.title,
    schedule: input.schedule,
    weekdays: validateWeekdays(input.schedule, input.weekdays),
    minimum_value: input.minimum_value ?? null,
    unit: input.unit ?? null,
    is_active: true,
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  };
  await getDomainDb().habits.put(habit);
  await enqueueOutbox({
    action: "habits.create",
    path: "/habits",
    method: "POST",
    body: { ...input, id },
    entityType: "habit",
    entityId: id,
  });
  return toHabit(habit);
}

export async function recordHabit(
  _token: string,
  habitId: string,
  input: { day: string; is_completed: boolean; value?: string },
): Promise<HabitToday> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const habit = await db.habits.get(habitId);
  if (!habit || habit.profile_id !== profileId || !habit.is_active || habit.deleted_at) {
    throw new HabitNotFoundError();
  }
  if (!isScheduledForDay(habit.schedule, habit.weekdays, input.day)) {
    throw new HabitDomainError("This habit is not scheduled for the selected day.");
  }
  const completed = input.is_completed
    ? completionFromValue(habit.minimum_value, input.value)
    : false;
  let log = await db.habitLogs.where("[habit_id+day]").equals([habitId, input.day]).first();
  if (!log) {
    log = {
      id: crypto.randomUUID(),
      habit_id: habitId,
      profile_id: profileId,
      day: input.day,
      is_completed: completed,
      value: input.is_completed ? (input.value ?? null) : null,
      recorded_at: nowIso(),
      deleted_at: null,
    } satisfies HabitLogRecord;
  } else {
    log.is_completed = completed;
    log.value = input.is_completed ? (input.value ?? null) : null;
    log.recorded_at = nowIso();
  }
  await db.habitLogs.put(log);
  await enqueueOutbox({
    action: "habits.record",
    path: `/habits/${habitId}/log`,
    method: "POST",
    body: input,
    entityType: "habit",
    entityId: habitId,
  });
  const streak = calculateStreak(
    await completedDays(habitId, input.day),
    habit.schedule,
    habit.weekdays,
    input.day,
  );
  return {
    ...toHabit(habit),
    day: input.day,
    is_completed: log.is_completed,
    value: log.value,
    streak,
  };
}

export async function updateHabit(
  _token: string,
  habitId: string,
  input: Partial<{
    title: string;
    schedule: HabitSchedule;
    weekdays: number[];
    minimum_value: string | null;
    unit: string | null;
    reminders: ReminderSettingsPayload;
  }>,
): Promise<Habit> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const habit = await db.habits.get(habitId);
  if (!habit || habit.profile_id !== profileId || !habit.is_active || habit.deleted_at) {
    throw new HabitNotFoundError();
  }
  const nextSchedule = input.schedule ?? habit.schedule;
  const nextWeekdays = input.weekdays ?? habit.weekdays;
  habit.schedule = nextSchedule;
  habit.weekdays = validateWeekdays(nextSchedule, nextWeekdays);
  if (input.title !== undefined) habit.title = input.title;
  if (input.minimum_value !== undefined) {
    habit.minimum_value = input.minimum_value;
    if (input.minimum_value == null) habit.unit = null;
  }
  if (input.unit !== undefined) habit.unit = input.unit;
  habit.updated_at = nowIso();
  await db.habits.put(habit);
  await enqueueOutbox({
    action: "habits.update",
    path: `/habits/${habitId}`,
    method: "PATCH",
    body: input,
    entityType: "habit",
    entityId: habitId,
  });
  return toHabit(habit);
}

export async function archiveHabit(_token: string, habitId: string): Promise<void> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const habit = await db.habits.get(habitId);
  if (!habit || habit.profile_id !== profileId) throw new HabitNotFoundError();
  habit.is_active = false;
  habit.updated_at = nowIso();
  await db.habits.put(habit);
  await enqueueOutbox({
    action: "habits.archive",
    path: `/habits/${habitId}`,
    method: "DELETE",
    entityType: "habit",
    entityId: habitId,
  });
}

export async function getHabitHeatmap(
  _token: string,
  habitId: string,
  until: string,
): Promise<HabitHeatmap> {
  const profileId = await requireActiveProfileId();
  const habit = await getDomainDb().habits.get(habitId);
  if (!habit || habit.profile_id !== profileId || habit.deleted_at) {
    throw new HabitNotFoundError();
  }
  return {
    habit: toHabit(habit),
    days: buildHeatmap(
      until,
      28,
      habit.schedule,
      habit.weekdays,
      await completedDays(habitId, until),
    ),
  };
}

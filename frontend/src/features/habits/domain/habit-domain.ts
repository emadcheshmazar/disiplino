import { addDaysIso, weekdayMonday0 } from "@/features/storage/lib/date-iso";
import type { HabitSchedule } from "@/features/identity/types";

export const HabitScheduleConst = {
  DAILY: "daily",
  WEEKLY: "weekly",
} as const;

export class HabitDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HabitDomainError";
  }
}

export class HabitNotFoundError extends HabitDomainError {
  constructor(message = "Habit was not found.") {
    super(message);
    this.name = "HabitNotFoundError";
  }
}

export class HabitValidationError extends HabitDomainError {
  constructor(message: string) {
    super(message);
    this.name = "HabitValidationError";
  }
}

export function validateWeekdays(schedule: HabitSchedule, weekdays: number[]): number[] {
  const normalized = [...new Set(weekdays)].sort((a, b) => a - b);
  if (schedule === "daily") return [];
  if (!normalized.length || normalized.some((day) => day < 0 || day > 6)) {
    throw new HabitValidationError("A weekly habit needs one or more valid weekdays.");
  }
  return normalized;
}

export function isScheduledForDay(
  schedule: HabitSchedule,
  weekdays: number[],
  day: string,
): boolean {
  return schedule === "daily" || weekdays.includes(weekdayMonday0(day));
}

export function previousScheduledDay(
  schedule: HabitSchedule,
  weekdays: number[],
  beforeDay: string,
): string {
  let candidate = addDaysIso(beforeDay, -1);
  while (!isScheduledForDay(schedule, weekdays, candidate)) {
    candidate = addDaysIso(candidate, -1);
  }
  return candidate;
}

export function completionFromValue(
  minimumValue: string | number | null | undefined,
  value: string | number | null | undefined,
): boolean {
  if (minimumValue == null || minimumValue === "") return true;
  if (value == null || value === "") {
    throw new HabitValidationError("A value is required for this habit.");
  }
  return Number(value) >= Number(minimumValue);
}

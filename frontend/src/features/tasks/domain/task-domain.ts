import { weekdayMonday0 } from "@/features/storage/lib/date-iso";
import type { RecurrenceSchedule } from "@/features/storage/types";

export const TaskKind = {
  ONE_OFF: "one_off",
  RECURRING: "recurring",
} as const;

export const RecurrenceScheduleConst = {
  DAILY: "daily",
  WEEKLY: "weekly",
} as const;

export const TaskPriority = {
  FROG: "frog",
  IMPORTANT: "important",
  NORMAL: "normal",
} as const;

export const TaskStatus = {
  INBOX: "inbox",
  TODAY_OPEN: "today_open",
  REVIEW_PENDING: "review_pending",
  COMPLETED: "completed",
  NOT_COMPLETED: "not_completed",
  NOT_NEEDED: "not_needed",
  DELETED: "deleted",
} as const;

export const TaskDayStatus = {
  OPEN: "open",
  COMPLETED: "completed",
  CLOSED_PENDING_REVIEW: "closed_pending_review",
  NOT_COMPLETED: "not_completed",
  NOT_NEEDED: "not_needed",
} as const;

export const TaskOccurrenceType = {
  SCHEDULED: "scheduled",
  CARRY_OVER: "carry_over",
} as const;

export const TaskResolution = {
  COMPLETED: "completed",
  NOT_COMPLETED: "not_completed",
  NOT_NEEDED: "not_needed",
} as const;

export class TaskDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TaskDomainError";
  }
}

export class TaskNotFoundError extends TaskDomainError {
  constructor(message = "Task was not found.") {
    super(message);
    this.name = "TaskNotFoundError";
  }
}

export class TaskTransitionError extends TaskDomainError {
  constructor(message: string) {
    super(message);
    this.name = "TaskTransitionError";
  }
}

/** Whether a recurring task's own schedule covers this ISO day. */
export function isScheduledForDay(
  schedule: RecurrenceSchedule | null | undefined,
  weekdays: number[] | null | undefined,
  day: string,
): boolean {
  if (schedule === "daily") return true;
  if (schedule === "weekly") {
    return (weekdays ?? []).includes(weekdayMonday0(day));
  }
  return false;
}

export function validateRecurrence(
  schedule: RecurrenceSchedule | null | undefined,
  weekdays: number[],
): number[] {
  if (schedule == null) return [];
  const uniqueDays = [...new Set(weekdays)].sort((a, b) => a - b);
  if (uniqueDays.some((day) => day < 0 || day > 6)) {
    throw new TaskTransitionError("Recurring task weekdays must be between 0 and 6.");
  }
  if (schedule === "daily" && uniqueDays.length) {
    throw new TaskTransitionError("A daily recurring task cannot have selected weekdays.");
  }
  if (schedule === "weekly" && !uniqueDays.length) {
    throw new TaskTransitionError("A weekly recurring task needs at least one weekday.");
  }
  return uniqueDays;
}

/** Suggested offsets shown as chips. Defaults match backend domain constants. */

export const TASK_HABIT_OFFSETS = [0, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440] as const;
export const GOAL_OFFSETS = [1440, 4320, 10080, 20160, 43200, 86400, 129600] as const;

export const DEFAULT_TASK_HABIT_OFFSETS = [30] as const;
export const DEFAULT_GOAL_OFFSETS = [10080] as const;

export const MAX_REMINDER_OFFSETS = 5;

export type ReminderItemKind = "task" | "habit" | "goal";

export function suggestedOffsets(kind: ReminderItemKind): readonly number[] {
  return kind === "goal" ? GOAL_OFFSETS : TASK_HABIT_OFFSETS;
}

export function defaultOffsets(kind: ReminderItemKind): number[] {
  return kind === "goal" ? [...DEFAULT_GOAL_OFFSETS] : [...DEFAULT_TASK_HABIT_OFFSETS];
}

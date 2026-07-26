import { addDaysIso } from "@/features/storage/lib/date-iso";
import type { HabitSchedule } from "@/features/identity/types";
import {
  isScheduledForDay,
  previousScheduledDay,
} from "@/features/habits/domain/habit-domain";

export function calculateStreak(
  completedDays: Set<string> | string[],
  schedule: HabitSchedule,
  weekdays: number[],
  untilDay: string,
): number {
  const completed = completedDays instanceof Set ? completedDays : new Set(completedDays);
  let anchor = untilDay;
  if (!isScheduledForDay(schedule, weekdays, anchor)) {
    anchor = previousScheduledDay(schedule, weekdays, addDaysIso(anchor, 1));
  }
  let streak = 0;
  let candidate = anchor;
  while (completed.has(candidate)) {
    streak += 1;
    candidate = previousScheduledDay(schedule, weekdays, candidate);
  }
  return streak;
}

export interface HeatmapDay {
  day: string;
  is_scheduled: boolean;
  is_completed: boolean;
}

export function buildHeatmap(
  until: string,
  days: number,
  schedule: HabitSchedule,
  weekdays: number[],
  completedDays: Set<string> | string[],
): HeatmapDay[] {
  const completed = completedDays instanceof Set ? completedDays : new Set(completedDays);
  const history: HeatmapDay[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const currentDay = addDaysIso(until, -offset);
    const scheduled = isScheduledForDay(schedule, weekdays, currentDay);
    history.push({
      day: currentDay,
      is_scheduled: scheduled,
      is_completed: scheduled && completed.has(currentDay),
    });
  }
  return history;
}

import type { WeeklyReport } from "@/features/identity/types";
import { addDaysIso } from "@/features/storage/lib/date-iso";
import type {
  DailyEntryRecord,
  HabitLogRecord,
  TaskOccurrenceRecord,
} from "@/features/storage/types";
import { TaskDayStatus } from "@/features/tasks/domain/task-domain";

export function countWeeklyAggregates(input: {
  until: string;
  occurrences: TaskOccurrenceRecord[];
  habitLogs: HabitLogRecord[];
  dailyEntries: DailyEntryRecord[];
}): WeeklyReport {
  const start = addDaysIso(input.until, -6);
  const end = input.until;
  const inRange = (day: string) => day >= start && day <= end;

  const taskOccurrences = input.occurrences.filter((row) => inRange(row.day));
  const habitLogs = input.habitLogs.filter((row) => !row.deleted_at && inRange(row.day));
  const journalDays = input.dailyEntries.filter((row) => !row.deleted_at && inRange(row.day));

  return {
    start_day: start,
    end_day: end,
    task_count: taskOccurrences.length,
    completed_task_count: taskOccurrences.filter(
      (row) => row.status === TaskDayStatus.COMPLETED,
    ).length,
    habit_log_count: habitLogs.length,
    completed_habit_count: habitLogs.filter((row) => row.is_completed).length,
    journal_day_count: journalDays.length,
  };
}

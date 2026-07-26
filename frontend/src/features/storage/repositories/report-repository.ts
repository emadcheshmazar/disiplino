import type { WeeklyReport } from "@/features/identity/types";
import { countWeeklyAggregates } from "@/features/reports/domain/weekly-report";
import { getDomainDb } from "@/features/storage/db";
import { addDaysIso } from "@/features/storage/lib/date-iso";
import { requireActiveProfileId } from "@/features/storage/lib/session";

export async function getWeeklyReport(_token: string, until: string): Promise<WeeklyReport> {
  const profileId = await requireActiveProfileId();
  const start = addDaysIso(until, -6);
  const db = getDomainDb();
  const [occurrences, habitLogs, dailyEntries] = await Promise.all([
    db.taskOccurrences
      .where("profile_id")
      .equals(profileId)
      .filter((row) => row.day >= start && row.day <= until)
      .toArray(),
    db.habitLogs
      .where("[profile_id+day]")
      .between([profileId, start], [profileId, until], true, true)
      .toArray(),
    db.dailyEntries
      .where("[profile_id+day]")
      .between([profileId, start], [profileId, until], true, true)
      .toArray(),
  ]);
  return countWeeklyAggregates({ until, occurrences, habitLogs, dailyEntries });
}

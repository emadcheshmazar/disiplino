import type { CalendarDayDetail, CalendarMonth } from "@/features/identity/types";
import {
  buildDayDetail,
  buildRangeSummary,
} from "@/features/calendar/domain/calendar-aggregate";
import { getDomainDb } from "@/features/storage/db";
import { requireActiveProfileId } from "@/features/storage/lib/session";

async function loadAggregate(profileId: string, start: string, end: string) {
  const db = getDomainDb();
  const [tasks, occurrences, habits, habitLogs, goals, dailyEntries, dailyPhotos] =
    await Promise.all([
      db.tasks.where("profile_id").equals(profileId).toArray(),
      db.taskOccurrences
        .where("profile_id")
        .equals(profileId)
        .filter((row) => row.day >= start && row.day <= end)
        .toArray(),
      db.habits.where("profile_id").equals(profileId).toArray(),
      db.habitLogs
        .where("[profile_id+day]")
        .between([profileId, start], [profileId, end], true, true)
        .toArray(),
      db.goals.where("profile_id").equals(profileId).toArray(),
      db.dailyEntries
        .where("[profile_id+day]")
        .between([profileId, start], [profileId, end], true, true)
        .toArray(),
      db.dailyPhotos.where("profile_id").equals(profileId).toArray(),
    ]);
  return {
    start,
    end,
    tasks,
    occurrences,
    habits,
    habitLogs,
    goals,
    dailyEntries,
    dailyPhotos,
  };
}

export async function getCalendarMonth(_token: string, month: string): Promise<CalendarMonth> {
  const start = month.slice(0, 8) + "01";
  const endDate = new Date(`${start}T12:00:00.000Z`);
  endDate.setUTCMonth(endDate.getUTCMonth() + 1);
  endDate.setUTCDate(0);
  const end = endDate.toISOString().slice(0, 10);
  return getCalendarRange(_token, start, end);
}

export async function getCalendarRange(
  _token: string,
  start: string,
  end: string,
): Promise<CalendarMonth> {
  const profileId = await requireActiveProfileId();
  return buildRangeSummary(await loadAggregate(profileId, start, end));
}

export async function getCalendarDay(_token: string, day: string): Promise<CalendarDayDetail> {
  const profileId = await requireActiveProfileId();
  const aggregate = await loadAggregate(profileId, day, day);
  return buildDayDetail({ ...aggregate, day });
}

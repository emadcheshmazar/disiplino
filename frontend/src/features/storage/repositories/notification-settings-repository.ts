import type { NotificationSettings, ReminderRule } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import { requireActiveProfileId } from "@/features/storage/lib/session";
import { enqueueOutbox } from "@/features/storage/outbox";
import type { NotificationSettingsRecord } from "@/features/storage/types";

const DEFAULT_SETTINGS: Omit<NotificationSettingsRecord, "id" | "profile_id"> = {
  timezone: "UTC",
  day_end_time: "23:59:00",
  push_enabled: true,
  default_task_offsets: [0],
  default_habit_offsets: [0],
  default_goal_offsets: [0],
  locale: "fa",
};

function toSettings(row: NotificationSettingsRecord): NotificationSettings {
  return {
    timezone: row.timezone,
    day_end_time: row.day_end_time,
    push_enabled: row.push_enabled,
    default_task_offsets: row.default_task_offsets,
    default_habit_offsets: row.default_habit_offsets,
    default_goal_offsets: row.default_goal_offsets,
    locale: row.locale,
  };
}

export async function getNotificationSettingsLocal(): Promise<NotificationSettings> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  let row = await db.notificationSettings.where("profile_id").equals(profileId).first();
  if (!row) {
    row = {
      id: profileId,
      profile_id: profileId,
      ...DEFAULT_SETTINGS,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    };
    await db.notificationSettings.put(row);
  }
  return toSettings(row);
}

export async function updateNotificationSettingsLocal(
  input: Partial<{
    timezone: string;
    day_end_time: string;
    push_enabled: boolean;
    default_task_offsets: number[];
    default_habit_offsets: number[];
    default_goal_offsets: number[];
    locale: "fa" | "en";
  }>,
): Promise<NotificationSettings> {
  const profileId = await requireActiveProfileId();
  const current = await getNotificationSettingsLocal();
  const next: NotificationSettingsRecord = {
    id: profileId,
    profile_id: profileId,
    ...current,
    ...input,
  };
  await getDomainDb().notificationSettings.put(next);
  await enqueueOutbox({
    action: "notifications.updateSettings",
    path: "/notifications/settings",
    method: "PATCH",
    body: input,
    entityType: "notification_settings",
    entityId: profileId,
  });
  return toSettings(next);
}

export async function listLocalReminderRules(
  itemType: "task" | "habit" | "goal",
  itemId: string,
): Promise<ReminderRule[]> {
  const rows = await getDomainDb()
    .reminderRules.where("item_id")
    .equals(itemId)
    .filter((row) => row.item_type === itemType && !row.deleted_at)
    .toArray();
  return rows.map((row) => ({
    id: row.id,
    offset_minutes: row.offset_minutes,
    is_enabled: row.is_enabled,
  }));
}

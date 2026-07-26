import Dexie, { type EntityTable, type Table } from "dexie";

import type {
  DailyEntryRecord,
  DailyPhotoRecord,
  GoalActionRecord,
  GoalRecord,
  HabitLogRecord,
  HabitRecord,
  ImageBlobRecord,
  LabelRecord,
  NotificationSettingsRecord,
  OutboxRecord,
  ProfileRecord,
  ReminderRuleRecord,
  SubtaskRecord,
  SyncMetaRecord,
  TaskLabelRecord,
  TaskOccurrenceRecord,
  TaskRecord,
} from "@/features/storage/types";

const DEFAULT_DB_NAME = "disiplino-domain";

export type DomainDatabase = Dexie & {
  profiles: EntityTable<ProfileRecord, "id">;
  tasks: EntityTable<TaskRecord, "id">;
  taskOccurrences: EntityTable<TaskOccurrenceRecord, "id">;
  subtasks: EntityTable<SubtaskRecord, "id">;
  labels: EntityTable<LabelRecord, "id">;
  taskLabels: Table<TaskLabelRecord, [string, string]>;
  habits: EntityTable<HabitRecord, "id">;
  habitLogs: EntityTable<HabitLogRecord, "id">;
  goals: EntityTable<GoalRecord, "id">;
  goalActions: EntityTable<GoalActionRecord, "id">;
  dailyEntries: EntityTable<DailyEntryRecord, "id">;
  dailyPhotos: EntityTable<DailyPhotoRecord, "id">;
  imageBlobs: EntityTable<ImageBlobRecord, "id">;
  outbox: EntityTable<OutboxRecord, "id">;
  notificationSettings: EntityTable<NotificationSettingsRecord, "id">;
  reminderRules: EntityTable<ReminderRuleRecord, "id">;
  syncMeta: EntityTable<SyncMetaRecord, "key">;
};

const dbCache = new Map<string, DomainDatabase>();

function domainDbName(accountKey?: string): string {
  return accountKey ? `${DEFAULT_DB_NAME}-${accountKey}` : DEFAULT_DB_NAME;
}

function createDomainDb(name: string): DomainDatabase {
  const db = new Dexie(name) as DomainDatabase;
  db.version(1).stores({
    profiles: "id",
    tasks: "id, profile_id, status, archived_at, deleted_at",
    taskOccurrences: "id, profile_id, [profile_id+day], [task_id+day], task_id",
    subtasks: "id, task_id",
    labels: "id, profile_id",
    taskLabels: "[taskId+labelId], taskId, labelId",
    habits: "id, profile_id",
    habitLogs: "id, habit_id, [habit_id+day], [profile_id+day]",
    goals: "id, profile_id",
    goalActions: "id, goal_id",
    dailyEntries: "id, [profile_id+day]",
    dailyPhotos: "id, entry_id, profile_id",
    imageBlobs: "id, kind, ownerId",
    outbox: "++id, createdAt, action, entityType, entityId",
    notificationSettings: "id, profile_id",
    reminderRules: "id, profile_id, item_id",
    syncMeta: "key",
  });
  return db;
}

export function getDomainDb(accountKey?: string): DomainDatabase {
  const name = domainDbName(accountKey);
  let db = dbCache.get(name);
  if (!db) {
    db = createDomainDb(name);
    dbCache.set(name, db);
  }
  return db;
}

export async function clearDomainDb(accountKey?: string): Promise<void> {
  const name = domainDbName(accountKey);
  const cached = dbCache.get(name);
  if (cached) {
    cached.close();
    dbCache.delete(name);
  }
  await Dexie.delete(name);
}

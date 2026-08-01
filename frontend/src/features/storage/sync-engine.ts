import {
  NETWORK_FAILURE,
  PROFILE_TOKEN_HEADER,
  ProfileApiError,
  sendRequest,
} from "@/features/identity/api/profile-client";
import {
  isLocalProfileToken,
  isOnlineAccountSync,
} from "@/features/identity/lib/account-mode";
import type { Profile } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import {
  isLocalEmpty,
  markHydrated,
  setActiveProfile,
  setLastSyncedAt,
} from "@/features/storage/lib/session";
import {
  listPendingOutbox,
  markOutboxFailed,
  removeOutbox,
} from "@/features/storage/outbox";
import type { SyncSnapshot } from "@/features/storage/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

type SyncListener = (status: SyncStatus) => void;

export interface SyncStatus {
  pendingCount: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  lastError: string | null;
}

let syncing = false;
let lastError: string | null = null;
const listeners = new Set<SyncListener>();
let onlineWired = false;

async function readStatus(): Promise<SyncStatus> {
  const db = getDomainDb();
  const [pendingCount, lastSynced] = await Promise.all([
    db.outbox.filter((row) => !row.failedAt).count(),
    db.syncMeta.get("lastSyncedAt"),
  ]);
  return {
    pendingCount,
    lastSyncedAt: lastSynced?.value ?? null,
    isSyncing: syncing,
    lastError,
  };
}

async function emitStatus(): Promise<void> {
  const status = await readStatus();
  for (const listener of listeners) listener(status);
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  listeners.add(listener);
  void readStatus().then(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function getSyncStatus(): Promise<SyncStatus> {
  return readStatus();
}

/** Wire shape from GET /sync/snapshot before flattening into Dexie rows. */
interface WireSyncSnapshot {
  profile: Profile;
  tasks: Array<Record<string, unknown>>;
  task_occurrences: Array<Record<string, unknown>>;
  subtasks: Array<Record<string, unknown>>;
  labels: Array<Record<string, unknown>>;
  task_labels: Array<{ task_id: string; label_id: string }>;
  habits: Array<Record<string, unknown>>;
  habit_logs: Array<Record<string, unknown>>;
  goals: Array<
    Record<string, unknown> & {
      actions?: Array<Record<string, unknown>>;
      image_storage_key?: string | null;
    }
  >;
  daily_entries: Array<
    Record<string, unknown> & {
      photos?: Array<Record<string, unknown>>;
    }
  >;
  notification_settings: Record<string, unknown> | null;
  reminder_rules: Array<Record<string, unknown>>;
  generated_at?: string;
}

function asString(value: unknown): string | null {
  if (value == null) return null;
  return String(value);
}

function normalizeSnapshot(wire: WireSyncSnapshot): SyncSnapshot {
  const profileId = wire.profile.id;
  const goalActions = wire.goals.flatMap((goal) =>
    (goal.actions ?? []).map((action) => ({
      id: String(action.id),
      goal_id: String(goal.id),
      item_type: (action.item_type === "habit" ? "habit" : "task") as "task" | "habit",
      item_id: String(action.item_id),
      deleted_at: asString(action.deleted_at),
    })),
  );
  const dailyPhotos = wire.daily_entries.flatMap((entry) =>
    (entry.photos ?? []).map((photo) => ({
      id: String(photo.id),
      entry_id: String(entry.id),
      profile_id: profileId,
      content_type: String(photo.content_type ?? "image/jpeg"),
      created_at: String(photo.created_at ?? new Date().toISOString()),
      deleted_at: asString(photo.deleted_at),
    })),
  );

  return {
    profile: wire.profile,
    tasks: wire.tasks.map((task) => ({
      id: String(task.id),
      profile_id: profileId,
      kind: (task.kind as SyncSnapshot["tasks"][number]["kind"]) ?? "one_off",
      title: String(task.title ?? ""),
      description: (task.description as string | null) ?? null,
      priority: (task.priority as SyncSnapshot["tasks"][number]["priority"]) ?? "normal",
      status: (task.status as SyncSnapshot["tasks"][number]["status"]) ?? "inbox",
      status_before_deletion:
        (task.status_before_deletion as SyncSnapshot["tasks"][number]["status_before_deletion"]) ??
        null,
      recurrence_schedule:
        (task.recurrence_schedule as SyncSnapshot["tasks"][number]["recurrence_schedule"]) ?? null,
      recurrence_weekdays: (task.recurrence_weekdays as number[] | null) ?? null,
      recurrence_start: asString(task.recurrence_start),
      recurrence_end: asString(task.recurrence_end),
      due_time: asString(task.due_time),
      has_image: Boolean(task.image_storage_key ?? task.has_image),
      archived_at: asString(task.archived_at),
      deleted_at: asString(task.deleted_at),
      created_at: String(task.created_at ?? new Date().toISOString()),
      updated_at: String(task.updated_at ?? new Date().toISOString()),
    })),
    task_occurrences: wire.task_occurrences.map((row) => ({
      id: String(row.id),
      task_id: String(row.task_id),
      profile_id: profileId,
      day: String(row.day),
      occurrence_type:
        (row.occurrence_type as SyncSnapshot["task_occurrences"][number]["occurrence_type"]) ??
        "scheduled",
      source_occurrence_id: asString(row.source_occurrence_id),
      status: (row.status as SyncSnapshot["task_occurrences"][number]["status"]) ?? "open",
      created_at: String(row.created_at ?? new Date().toISOString()),
      closed_at: asString(row.closed_at),
    })),
    subtasks: wire.subtasks.map((row) => ({
      id: String(row.id),
      task_id: String(row.task_id),
      title: String(row.title ?? ""),
      position: Number(row.position ?? 0),
      completed_at: asString(row.completed_at),
      deleted_at: asString(row.deleted_at),
    })),
    labels: wire.labels.map((row) => ({
      id: String(row.id),
      profile_id: profileId,
      title: String(row.title ?? ""),
      color: String(row.color ?? "#000000"),
      deleted_at: asString(row.deleted_at),
      created_at: asString(row.created_at) ?? undefined,
      updated_at: asString(row.updated_at) ?? undefined,
    })),
    task_labels: wire.task_labels ?? [],
    habits: wire.habits.map((row) => ({
      id: String(row.id),
      profile_id: profileId,
      title: String(row.title ?? ""),
      schedule: (row.schedule as SyncSnapshot["habits"][number]["schedule"]) ?? "daily",
      weekdays: (row.weekdays as number[]) ?? [],
      minimum_value: row.minimum_value == null ? null : String(row.minimum_value),
      unit: (row.unit as string | null) ?? null,
      is_active: Boolean(row.is_active ?? true),
      created_at: String(row.created_at ?? new Date().toISOString()),
      updated_at: asString(row.updated_at) ?? undefined,
      deleted_at: asString(row.deleted_at),
    })),
    habit_logs: wire.habit_logs.map((row) => ({
      id: String(row.id),
      habit_id: String(row.habit_id),
      profile_id: profileId,
      day: String(row.day),
      is_completed: Boolean(row.is_completed),
      value: row.value == null ? null : String(row.value),
      recorded_at: asString(row.recorded_at) ?? undefined,
      deleted_at: asString(row.deleted_at),
    })),
    goals: wire.goals.map((goal) => ({
      id: String(goal.id),
      profile_id: profileId,
      title: String(goal.title ?? ""),
      target_date: String(goal.target_date),
      status: goal.status === "completed" ? "completed" : "active",
      show_on_today: Boolean(goal.show_on_today ?? true),
      has_image: Boolean(goal.image_storage_key),
      completed_at: asString(goal.completed_at),
      updated_at: String(goal.updated_at ?? new Date().toISOString()),
      created_at: asString(goal.created_at) ?? undefined,
      deleted_at: asString(goal.deleted_at),
    })),
    goal_actions: goalActions,
    daily_entries: wire.daily_entries.map((entry) => ({
      id: String(entry.id),
      profile_id: profileId,
      day: String(entry.day),
      note: (entry.note as string | null) ?? null,
      updated_at: asString(entry.updated_at) ?? undefined,
      deleted_at: asString(entry.deleted_at),
    })),
    daily_photos: dailyPhotos,
    notification_settings: wire.notification_settings
      ? {
          id: profileId,
          profile_id: profileId,
          timezone: String(wire.notification_settings.timezone ?? "UTC"),
          day_end_time: String(wire.notification_settings.day_end_time ?? "23:59:00"),
          push_enabled: Boolean(wire.notification_settings.push_enabled),
          default_task_offsets: (wire.notification_settings.default_task_offsets as number[]) ?? [],
          default_habit_offsets: (wire.notification_settings.default_habit_offsets as number[]) ?? [],
          default_goal_offsets: (wire.notification_settings.default_goal_offsets as number[]) ?? [],
          locale: String(wire.notification_settings.locale ?? "fa"),
        }
      : null,
    reminder_rules: (wire.reminder_rules ?? []).map((rule) => {
      const itemType =
        rule.item_type === "habit" || rule.item_type === "goal" ? rule.item_type : "task";
      const itemId =
        asString(rule.item_id) ??
        asString(rule.task_id) ??
        asString(rule.habit_id) ??
        asString(rule.goal_id) ??
        "";
      return {
        id: String(rule.id),
        profile_id: profileId,
        item_type: itemType,
        item_id: itemId,
        offset_minutes: Number(rule.offset_minutes ?? 0),
        is_enabled: Boolean(rule.is_enabled ?? true),
        deleted_at: asString(rule.deleted_at),
      };
    }),
    generated_at: wire.generated_at,
  };
}

export async function applySnapshot(snapshot: SyncSnapshot): Promise<void> {
  const db = getDomainDb();
  await db.transaction(
    "rw",
    [
      db.profiles,
      db.tasks,
      db.taskOccurrences,
      db.subtasks,
      db.labels,
      db.taskLabels,
      db.habits,
      db.habitLogs,
      db.goals,
      db.goalActions,
      db.dailyEntries,
      db.dailyPhotos,
      db.notificationSettings,
      db.reminderRules,
      db.syncMeta,
    ],
    async () => {
      await db.profiles.put(snapshot.profile);
      await db.syncMeta.put({ key: "activeProfileId", value: snapshot.profile.id });

      for (const task of snapshot.tasks) {
        if (task.deleted_at) {
          await db.tasks.delete(task.id);
        } else {
          await db.tasks.put(task);
        }
      }
      const snapshotTaskIds = new Set(snapshot.tasks.map((task) => task.id));
      const snapshotOccIds = new Set(
        (snapshot.task_occurrences ?? []).map((row) => row.id),
      );
      for (const occurrence of snapshot.task_occurrences ?? []) {
        await db.taskOccurrences.put(occurrence);
      }
      // Drop local-only occurrence twins after server assign/migrate.
      for (const local of await db.taskOccurrences.toArray()) {
        if (snapshotTaskIds.has(local.task_id) && !snapshotOccIds.has(local.id)) {
          await db.taskOccurrences.delete(local.id);
        }
      }

      const snapshotSubtaskIds = new Set(
        (snapshot.subtasks ?? []).map((row) => row.id),
      );
      for (const subtask of snapshot.subtasks ?? []) {
        if (subtask.deleted_at) await db.subtasks.delete(subtask.id);
        else await db.subtasks.put(subtask);
      }
      for (const local of await db.subtasks.toArray()) {
        if (snapshotTaskIds.has(local.task_id) && !snapshotSubtaskIds.has(local.id)) {
          await db.subtasks.delete(local.id);
        }
      }

      for (const label of snapshot.labels ?? []) {
        if (label.deleted_at) await db.labels.delete(label.id);
        else await db.labels.put(label);
      }
      await db.taskLabels.clear();
      for (const link of snapshot.task_labels ?? []) {
        await db.taskLabels.put({ taskId: link.task_id, labelId: link.label_id });
      }
      const snapshotHabitIds = new Set(snapshot.habits.map((habit) => habit.id));
      for (const habit of snapshot.habits ?? []) {
        if (habit.deleted_at) await db.habits.delete(habit.id);
        else await db.habits.put(habit);
      }
      const snapshotLogIds = new Set(
        (snapshot.habit_logs ?? []).map((row) => row.id),
      );
      for (const log of snapshot.habit_logs ?? []) {
        if (log.deleted_at) await db.habitLogs.delete(log.id);
        else await db.habitLogs.put(log);
      }
      for (const local of await db.habitLogs.toArray()) {
        if (snapshotHabitIds.has(local.habit_id) && !snapshotLogIds.has(local.id)) {
          await db.habitLogs.delete(local.id);
        }
      }
      const snapshotGoalIds = new Set(snapshot.goals.map((goal) => goal.id));
      for (const goal of snapshot.goals ?? []) {
        if (goal.deleted_at) await db.goals.delete(goal.id);
        else await db.goals.put(goal);
      }
      const snapshotActionIds = new Set(
        (snapshot.goal_actions ?? []).map((row) => row.id),
      );
      for (const action of snapshot.goal_actions ?? []) {
        if (action.deleted_at) await db.goalActions.delete(action.id);
        else await db.goalActions.put(action);
      }
      for (const local of await db.goalActions.toArray()) {
        if (snapshotGoalIds.has(local.goal_id) && !snapshotActionIds.has(local.id)) {
          await db.goalActions.delete(local.id);
        }
      }
      for (const entry of snapshot.daily_entries ?? []) {
        if (entry.deleted_at) await db.dailyEntries.delete(entry.id);
        else await db.dailyEntries.put(entry);
      }
      for (const photo of snapshot.daily_photos ?? []) {
        if (photo.deleted_at) await db.dailyPhotos.delete(photo.id);
        else await db.dailyPhotos.put(photo);
      }
      if (snapshot.notification_settings) {
        await db.notificationSettings.put(snapshot.notification_settings);
      }
      const snapshotRuleIds = new Set(
        (snapshot.reminder_rules ?? []).map((row) => row.id),
      );
      for (const rule of snapshot.reminder_rules ?? []) {
        if (rule.deleted_at) await db.reminderRules.delete(rule.id);
        else await db.reminderRules.put(rule);
      }
      for (const local of await db.reminderRules.toArray()) {
        if (!snapshotRuleIds.has(local.id)) {
          await db.reminderRules.delete(local.id);
        }
      }
    },
  );
  await setLastSyncedAt(snapshot.generated_at ?? new Date().toISOString());
  await markHydrated();
  await emitStatus();
}

export async function pullSnapshot(token: string): Promise<SyncSnapshot> {
  const response = await sendRequest(`${API_BASE_URL}/sync/snapshot`, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      [PROFILE_TOKEN_HEADER]: token,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new ProfileApiError(body.detail ?? "Sync snapshot failed.", response.status);
  }
  const wire = (await response.json()) as WireSyncSnapshot;
  const snapshot = normalizeSnapshot(wire);
  await applySnapshot(snapshot);
  return snapshot;
}

export async function pushOutbox(token: string): Promise<void> {
  const pending = await listPendingOutbox();
  for (const item of pending) {
    if (item.id == null) continue;
    try {
      const response = await sendRequest(`${API_BASE_URL}${item.path}`, {
        method: item.method,
        headers: {
          Accept: "application/json",
          [PROFILE_TOKEN_HEADER]: token,
          ...(item.body != null ? { "Content-Type": "application/json" } : {}),
        },
        body: item.body != null ? JSON.stringify(item.body) : undefined,
      });
      if (response.ok || response.status === 204) {
        await removeOutbox(item.id);
        continue;
      }
      if (response.status >= 400 && response.status < 500 && response.status !== 408) {
        await pullSnapshot(token);
        await removeOutbox(item.id);
        continue;
      }
      const body = (await response.json().catch(() => ({}))) as { detail?: string };
      await markOutboxFailed(item.id, body.detail ?? `HTTP ${response.status}`);
      break;
    } catch (error) {
      if (error instanceof ProfileApiError && error.status === NETWORK_FAILURE) {
        lastError = error.message;
        break;
      }
      const message = error instanceof Error ? error.message : "Outbox push failed.";
      await markOutboxFailed(item.id, message);
      break;
    }
  }
  await emitStatus();
}

export async function syncNow(token: string): Promise<void> {
  if (syncing) return;
  if (isLocalProfileToken(token) || !isOnlineAccountSync()) return;
  syncing = true;
  lastError = null;
  await emitStatus();
  try {
    await pushOutbox(token);
    await pullSnapshot(token);
  } catch (error) {
    lastError = error instanceof Error ? error.message : "Sync failed.";
    if (!(error instanceof ProfileApiError && error.status === NETWORK_FAILURE)) {
      throw error;
    }
  } finally {
    syncing = false;
    await emitStatus();
  }
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

/** Debounced push+pull used after online mutations (no manual sync button). */
export function scheduleOnlineSync(getToken: () => string | null): void {
  if (!isOnlineAccountSync()) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const token = getToken();
    if (token && !isLocalProfileToken(token)) {
      void syncNow(token).catch(() => undefined);
    }
  }, 350);
}

export async function bootstrapLocalData(token: string, profile: Profile): Promise<void> {
  await setActiveProfile(profile);
  if (isLocalProfileToken(token) || !isOnlineAccountSync()) {
    await markHydrated();
    await emitStatus();
    return;
  }
  try {
    if (await isLocalEmpty()) {
      await pullSnapshot(token);
    } else {
      await syncNow(token);
    }
  } catch (error) {
    // Profile is already local; never block first entry on a sync/shape mismatch.
    lastError = error instanceof Error ? error.message : "Sync bootstrap failed.";
    await markHydrated();
    await emitStatus();
  }
}

export function wireOnlineSync(getToken: () => string | null): void {
  if (typeof window === "undefined" || onlineWired) return;
  onlineWired = true;
  window.addEventListener("online", () => {
    if (!isOnlineAccountSync()) return;
    const token = getToken();
    if (token && !isLocalProfileToken(token)) {
      void syncNow(token).catch(() => undefined);
    }
  });
}

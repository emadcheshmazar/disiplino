import {
  NETWORK_FAILURE,
  PROFILE_TOKEN_HEADER,
  ProfileApiError,
  sendRequest,
} from "@/features/identity/api/profile-client";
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
      for (const occurrence of snapshot.task_occurrences) {
        await db.taskOccurrences.put(occurrence);
      }
      for (const subtask of snapshot.subtasks) {
        if (subtask.deleted_at) await db.subtasks.delete(subtask.id);
        else await db.subtasks.put(subtask);
      }
      for (const label of snapshot.labels) {
        if (label.deleted_at) await db.labels.delete(label.id);
        else await db.labels.put(label);
      }
      await db.taskLabels.clear();
      for (const link of snapshot.task_labels) {
        await db.taskLabels.put({ taskId: link.task_id, labelId: link.label_id });
      }
      for (const habit of snapshot.habits) {
        if (habit.deleted_at) await db.habits.delete(habit.id);
        else await db.habits.put(habit);
      }
      for (const log of snapshot.habit_logs) {
        if (log.deleted_at) await db.habitLogs.delete(log.id);
        else await db.habitLogs.put(log);
      }
      for (const goal of snapshot.goals) {
        if (goal.deleted_at) await db.goals.delete(goal.id);
        else await db.goals.put(goal);
      }
      for (const action of snapshot.goal_actions) {
        if (action.deleted_at) await db.goalActions.delete(action.id);
        else await db.goalActions.put(action);
      }
      for (const entry of snapshot.daily_entries) {
        if (entry.deleted_at) await db.dailyEntries.delete(entry.id);
        else await db.dailyEntries.put(entry);
      }
      for (const photo of snapshot.daily_photos) {
        if (photo.deleted_at) await db.dailyPhotos.delete(photo.id);
        else await db.dailyPhotos.put(photo);
      }
      if (snapshot.notification_settings) {
        await db.notificationSettings.put(snapshot.notification_settings);
      }
      for (const rule of snapshot.reminder_rules) {
        if (rule.deleted_at) await db.reminderRules.delete(rule.id);
        else await db.reminderRules.put(rule);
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
  const snapshot = (await response.json()) as SyncSnapshot;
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

export async function bootstrapLocalData(token: string, profile: Profile): Promise<void> {
  await setActiveProfile(profile);
  try {
    if (await isLocalEmpty()) {
      await pullSnapshot(token);
    } else {
      await syncNow(token);
    }
  } catch (error) {
    if (error instanceof ProfileApiError && error.status === NETWORK_FAILURE) {
      lastError = error.message;
      await markHydrated();
      await emitStatus();
      return;
    }
    // Snapshot may not exist yet on older servers; keep anonymous bootstrap working.
    if (error instanceof ProfileApiError && (error.status === 404 || error.status === 501)) {
      await markHydrated();
      await emitStatus();
      return;
    }
    throw error;
  }
}

export function wireOnlineSync(getToken: () => string | null): void {
  if (typeof window === "undefined" || onlineWired) return;
  onlineWired = true;
  window.addEventListener("online", () => {
    const token = getToken();
    if (token) void syncNow(token).catch(() => undefined);
  });
}

/**
 * Upload local-only Dexie data to a freshly bootstrapped server profile,
 * then the caller links that profile to an email account via /auth/register.
 */
import {
  PROFILE_TOKEN_HEADER,
  ProfileApiError,
  bootstrapProfile,
  sendRequest,
} from "@/features/identity/api/profile-client";
import type { Profile } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import { clearOutbox } from "@/features/storage/outbox";
import { pullSnapshot } from "@/features/storage/sync-engine";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

async function api(
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<void> {
  const response = await sendRequest(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      [PROFILE_TOKEN_HEADER]: token,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (response.ok || response.status === 204) return;
  // Idempotent creates may already exist after a partial migrate.
  if (response.status === 409 || response.status === 422) return;
  const err = (await response.json().catch(() => ({}))) as { detail?: string };
  throw new ProfileApiError(err.detail ?? `Migrate failed: ${method} ${path}`, response.status);
}

export async function migrateLocalDataToServer(displayName: string): Promise<{
  profile: Profile;
  profileToken: string;
}> {
  const db = getDomainDb();
  const boot = await bootstrapProfile(displayName);
  const token = boot.token;

  for (const label of await db.labels.toArray()) {
    if (label.deleted_at) continue;
    await api(token, "POST", "/labels", {
      id: label.id,
      title: label.title,
      color: label.color,
    });
  }

  for (const task of await db.tasks.toArray()) {
    if (task.deleted_at || task.archived_at) continue;
    const links = await db.taskLabels.where("taskId").equals(task.id).toArray();
    const subtasks = (await db.subtasks.where("task_id").equals(task.id).toArray())
      .filter((row) => !row.deleted_at)
      .sort((a, b) => a.position - b.position)
      .map((row) => ({ id: row.id, title: row.title }));
    const occurrence = (await db.taskOccurrences.where("task_id").equals(task.id).toArray()).find(
      (row) => row.status === "open" || row.status === "completed",
    );
    const placement = occurrence?.day ? "today" : "inbox";
    await api(token, "POST", "/tasks", {
      id: task.id,
      title: task.title,
      placement,
      day: occurrence?.day ?? undefined,
      occurrence_id: occurrence && placement === "today" ? occurrence.id : undefined,
      priority: task.priority,
      description: task.description,
      label_ids: links.map((link) => link.labelId),
      subtasks,
      recurrence_schedule: task.recurrence_schedule,
      recurrence_weekdays: task.recurrence_weekdays ?? [],
      due_time: task.due_time,
    });
    if (occurrence?.status === "completed" && occurrence.day) {
      await api(token, "POST", `/tasks/${task.id}/complete`, {
        day: occurrence.day,
        occurrence_id: occurrence.id,
      });
    }
  }

  for (const habit of await db.habits.toArray()) {
    if (habit.deleted_at || !habit.is_active) continue;
    await api(token, "POST", "/habits", {
      id: habit.id,
      title: habit.title,
      schedule: habit.schedule,
      weekdays: habit.weekdays ?? [],
      minimum_value: habit.minimum_value,
      unit: habit.unit,
    });
    const logs = await db.habitLogs.where("habit_id").equals(habit.id).toArray();
    for (const log of logs) {
      if (log.deleted_at || !log.is_completed) continue;
      await api(token, "POST", `/habits/${habit.id}/log`, {
        day: log.day,
        is_completed: true,
        value: log.value,
      });
    }
  }

  for (const goal of await db.goals.toArray()) {
    if (goal.deleted_at) continue;
    const actions = (await db.goalActions.where("goal_id").equals(goal.id).toArray())
      .filter((row) => !row.deleted_at)
      .map((row) => ({ item_type: row.item_type, item_id: row.item_id }));
    await api(token, "POST", "/goals", {
      id: goal.id,
      title: goal.title,
      target_date: goal.target_date,
      show_on_today: goal.show_on_today,
      actions,
    });
    if (goal.status === "completed") {
      await api(token, "POST", `/goals/${goal.id}/complete`);
    }
  }

  for (const entry of await db.dailyEntries.toArray()) {
    if (entry.deleted_at) continue;
    if (entry.note) {
      await api(token, "PATCH", `/daily-entries/${entry.day}`, { note: entry.note });
    }
  }

  await clearOutbox();
  await pullSnapshot(token);
  return { profile: boot.profile, profileToken: token };
}

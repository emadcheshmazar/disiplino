import { PROFILE_TOKEN_HEADER, ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";
import { readTokenProtectedImage } from "@/features/media/image-request";
import type { Label, ReminderSettingsPayload, Task, TaskPriority } from "@/features/identity/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

interface TaskRequestOptions extends RequestInit {
  token: string;
}

async function taskRequest<T>(path: string, options: TaskRequestOptions): Promise<T> {
  const response = await sendRequest(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      [PROFILE_TOKEN_HEADER]: options.token,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new ProfileApiError(body.detail ?? "Task request failed.", response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function getTodayTasks(token: string, day: string): Promise<Task[]> {
  return taskRequest<Task[]>(`/tasks/today?day=${encodeURIComponent(day)}`, { token, cache: "no-store" });
}

export function getInboxTasks(token: string): Promise<Task[]> {
  return taskRequest<Task[]>("/tasks/inbox", { token, cache: "no-store" });
}

export function getArchivedTasks(token: string): Promise<Task[]> {
  return taskRequest<Task[]>("/tasks/archived", { token, cache: "no-store" });
}

export function archiveTask(token: string, taskId: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/archive`, { token, method: "POST" });
}

export function unarchiveTask(token: string, taskId: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/unarchive`, { token, method: "POST" });
}

export function getReviewTasks(token: string): Promise<Task[]> {
  return taskRequest<Task[]>("/tasks/review", { token, cache: "no-store" });
}

export function rolloverTasks(token: string, today: string): Promise<{ reviewed_task_count: number }> {
  return taskRequest("/tasks/rollover", {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ today }),
  });
}

export function createTask(
  token: string,
  input: {
    title: string;
    placement: "today" | "inbox";
    day?: string;
    priority?: TaskPriority;
    description?: string | null;
    label_ids?: string[];
    subtasks?: string[];
    recurrence_schedule?: "daily" | "weekly";
    recurrence_weekdays?: number[];
    due_time?: string | null;
    reminders?: ReminderSettingsPayload;
  },
): Promise<Task> {
  return taskRequest<Task>("/tasks", {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function planTaskToday(
  token: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/plan-today`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ day, occurrence_id: occurrenceId ?? undefined }),
  });
}

export function completeTask(
  token: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/complete`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ day, occurrence_id: occurrenceId ?? undefined }),
  });
}

export function uncompleteTask(
  token: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/uncomplete`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ day, occurrence_id: occurrenceId ?? undefined }),
  });
}

export function resolveReviewTask(
  token: string,
  taskId: string,
  resolution: "completed" | "not_completed" | "not_needed",
  occurrenceId?: string | null,
): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/resolve`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resolution, occurrence_id: occurrenceId ?? undefined }),
  });
}

export function updateTask(
  token: string,
  taskId: string,
  input: {
    title?: string;
    description?: string | null;
    priority?: TaskPriority;
    label_ids?: string[];
    recurrence_schedule?: "daily" | "weekly" | null;
    recurrence_weekdays?: number[];
    due_time?: string | null;
    reminders?: ReminderSettingsPayload;
  },
): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}`, {
    token,
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function createSubtask(token: string, taskId: string, title: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/subtasks`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
}

export function updateSubtask(
  token: string,
  taskId: string,
  subtaskId: string,
  input: { title?: string; is_completed?: boolean },
): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/subtasks/${subtaskId}`, {
    token,
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function deleteSubtask(token: string, taskId: string, subtaskId: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/subtasks/${subtaskId}`, {
    token,
    method: "DELETE",
  });
}

export function uploadTaskImage(token: string, taskId: string, dataUrl: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/image`, {
    token,
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data_url: dataUrl }),
  });
}

export function deleteTaskImage(token: string, taskId: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/image`, { token, method: "DELETE" });
}

export function getTaskImageDataUrl(token: string, taskId: string): Promise<string> {
  return readTokenProtectedImage(`${API_BASE_URL}/tasks/${taskId}/image`, token);
}

export function deleteTask(token: string, taskId: string): Promise<{ undo_expires_at: string }> {
  return taskRequest<{ undo_expires_at: string }>(`/tasks/${taskId}`, {
    token,
    method: "DELETE",
  });
}

export function undoDeleteTask(token: string, taskId: string): Promise<Task> {
  return taskRequest<Task>(`/tasks/${taskId}/undo-delete`, {
    token,
    method: "POST",
  });
}

export function getLabels(token: string): Promise<Label[]> {
  return taskRequest<Label[]>("/labels", { token, cache: "no-store" });
}

export function createLabel(token: string, input: { title: string; color: string }): Promise<Label> {
  return taskRequest<Label>("/labels", {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateLabel(
  token: string,
  labelId: string,
  input: { title?: string; color?: string },
): Promise<Label> {
  return taskRequest<Label>(`/labels/${labelId}`, {
    token,
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function deleteLabel(token: string, labelId: string): Promise<void> {
  return taskRequest<void>(`/labels/${labelId}`, { token, method: "DELETE" });
}

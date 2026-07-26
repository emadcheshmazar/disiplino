import { PROFILE_TOKEN_HEADER, ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";
import { readTokenProtectedImage } from "@/features/media/image-request";
import type { Goal, ReminderSettingsPayload } from "@/features/identity/types";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

export interface GoalInput {
  title: string;
  target_date: string;
  show_on_today?: boolean;
  actions?: Array<{ item_type: "task" | "habit"; item_id: string }>;
  reminders?: ReminderSettingsPayload;
}

async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await sendRequest(`${baseUrl}${path}`, {
    ...options,
    headers: { Accept: "application/json", [PROFILE_TOKEN_HEADER]: token, ...options.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new ProfileApiError(body.detail ?? "Goal request failed.", response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function jsonBody(payload: unknown): RequestInit {
  return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };
}

export function getGoals(token: string, todayOnly = false): Promise<Goal[]> {
  return request(`/goals${todayOnly ? "?today_only=true" : ""}`, token, { cache: "no-store" });
}

export function createGoal(token: string, input: GoalInput): Promise<Goal> {
  return request("/goals", token, { method: "POST", ...jsonBody({ show_on_today: true, actions: [], ...input }) });
}

export function updateGoal(token: string, id: string, input: GoalInput): Promise<Goal> {
  return request(`/goals/${id}`, token, { method: "PATCH", ...jsonBody({ show_on_today: true, actions: [], ...input }) });
}

export function completeGoal(token: string, id: string): Promise<Goal> {
  return request(`/goals/${id}/complete`, token, { method: "POST" });
}

export function reopenGoal(token: string, id: string): Promise<Goal> {
  return request(`/goals/${id}/reopen`, token, { method: "POST" });
}

export function deleteGoal(token: string, id: string): Promise<void> {
  return request(`/goals/${id}`, token, { method: "DELETE" });
}

export function uploadGoalImage(token: string, id: string, dataUrl: string): Promise<Goal> {
  return request(`/goals/${id}/image`, token, { method: "PUT", ...jsonBody({ data_url: dataUrl }) });
}

export function deleteGoalImage(token: string, id: string): Promise<Goal> {
  return request(`/goals/${id}/image`, token, { method: "DELETE" });
}

export function getGoalImageDataUrl(token: string, id: string): Promise<string> {
  return readTokenProtectedImage(`${baseUrl}/goals/${id}/image`, token);
}

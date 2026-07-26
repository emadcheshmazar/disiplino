import { PROFILE_TOKEN_HEADER, ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";
import type {
  Habit,
  HabitHeatmap,
  HabitSchedule,
  HabitToday,
  ReminderSettingsPayload,
} from "@/features/identity/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

async function habitRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await sendRequest(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: "application/json", [PROFILE_TOKEN_HEADER]: token, ...options.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new ProfileApiError(body.detail ?? "Habit request failed.", response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function getTodayHabits(token: string, day: string): Promise<HabitToday[]> {
  return habitRequest(`/habits/today?day=${encodeURIComponent(day)}`, token, { cache: "no-store" });
}

export function getHabits(token: string): Promise<Habit[]> {
  return habitRequest("/habits", token, { cache: "no-store" });
}

export function createHabit(
  token: string,
  input: {
    title: string;
    schedule: HabitSchedule;
    weekdays: number[];
    minimum_value?: string;
    unit?: string;
    reminders?: ReminderSettingsPayload;
  },
): Promise<Habit> {
  return habitRequest("/habits", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function recordHabit(token: string, habitId: string, input: { day: string; is_completed: boolean; value?: string }): Promise<HabitToday> {
  return habitRequest(`/habits/${habitId}/log`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export function updateHabit(
  token: string,
  habitId: string,
  input: Partial<{
    title: string;
    schedule: HabitSchedule;
    weekdays: number[];
    minimum_value: string | null;
    unit: string | null;
    reminders: ReminderSettingsPayload;
  }>,
): Promise<Habit> {
  return habitRequest(`/habits/${habitId}`, token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function archiveHabit(token: string, habitId: string): Promise<void> {
  return habitRequest(`/habits/${habitId}`, token, { method: "DELETE" });
}

export function getHabitHeatmap(token: string, habitId: string, until: string): Promise<HabitHeatmap> {
  return habitRequest(`/habits/${habitId}/heatmap?until=${encodeURIComponent(until)}&days=28`, token, { cache: "no-store" });
}

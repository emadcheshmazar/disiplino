import { PROFILE_TOKEN_HEADER, ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";
import type {
  DueReminder,
  NotificationSettings,
  PushSubscriptionRecord,
  ReminderRule,
  ReminderSettingsPayload,
  ScheduledReminder,
  TestNotificationResult,
} from "@/features/identity/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

export { API_BASE_URL as NOTIFICATIONS_API_BASE_URL };

interface RequestOptions extends RequestInit {
  token: string;
}

async function request<T>(path: string, options: RequestOptions): Promise<T> {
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
    throw new ProfileApiError(body.detail ?? "Notification request failed.", response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function jsonBody(payload: unknown): RequestInit {
  return {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}

export async function getNotificationSettings(_token: string): Promise<NotificationSettings> {
  const {
    getNotificationSettingsLocal,
  } = await import("@/features/storage/repositories/notification-settings-repository");
  return getNotificationSettingsLocal();
}

export async function updateNotificationSettings(
  _token: string,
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
  const {
    updateNotificationSettingsLocal,
  } = await import("@/features/storage/repositories/notification-settings-repository");
  return updateNotificationSettingsLocal(input);
}

export function getVapidPublicKey(token: string): Promise<{ public_key: string | null }> {
  return request("/notifications/vapid-public-key", { token, cache: "no-store" });
}

export function listPushSubscriptions(token: string): Promise<PushSubscriptionRecord[]> {
  return request("/notifications/subscriptions", { token, cache: "no-store" });
}

export function createPushSubscription(
  token: string,
  input: {
    provider?: "web_push" | "fcm" | "apns";
    endpoint: string;
    p256dh_key?: string | null;
    auth_key?: string | null;
    user_agent?: string | null;
  },
): Promise<PushSubscriptionRecord> {
  return request("/notifications/subscriptions", {
    token,
    method: "POST",
    ...jsonBody({ provider: "web_push", ...input }),
  });
}

export function deletePushSubscription(
  token: string,
  endpoint: string,
  provider: "web_push" | "fcm" | "apns" = "web_push",
): Promise<void> {
  return request("/notifications/subscriptions", {
    token,
    method: "DELETE",
    ...jsonBody({ provider, endpoint }),
  });
}

export function sendTestNotification(token: string): Promise<TestNotificationResult> {
  return request("/notifications/test", { token, method: "POST" });
}

export function getDueReminders(token: string): Promise<DueReminder[]> {
  return request("/notifications/due", { token, cache: "no-store" });
}

export function acknowledgeScheduledReminder(
  token: string,
  scheduledId: string,
): Promise<ScheduledReminder> {
  return request(`/notifications/scheduled/${scheduledId}/acknowledge`, {
    token,
    method: "POST",
  });
}

export function disableReminderRule(token: string, ruleId: string): Promise<ReminderRule> {
  return request(`/notifications/rules/${ruleId}/disable`, {
    token,
    method: "POST",
  });
}

export type { ReminderSettingsPayload };

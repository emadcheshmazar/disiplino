import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

import {
  acknowledgeScheduledReminder,
  createPushSubscription,
  deletePushSubscription,
  disableReminderRule,
  updateNotificationSettings,
} from "@/features/notifications/api/notification-client";
import { loadProfileToken } from "@/features/identity/lib/profile-storage";

export const NATIVE_REMINDER_EVENT = "disiplino:native-reminder";

type NativeReminderDetail = {
  type: "reminder-due" | "reminder-open";
  reminder: Record<string, string>;
  scheduledId?: string;
};

function dispatchNativeReminder(detail: NativeReminderDetail): void {
  window.dispatchEvent(new CustomEvent(NATIVE_REMINDER_EVENT, { detail }));
}

function dataFromNotification(data: Record<string, unknown> | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!data) return result;
  for (const [key, value] of Object.entries(data)) {
    if (value == null) continue;
    result[key] = String(value);
  }
  return result;
}

/** Register an FCM device token with the same subscription API the PWA uses. */
export async function enableNativePush(token: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }

  let permission = await PushNotifications.checkPermissions();
  if (permission.receive === "prompt") {
    permission = await PushNotifications.requestPermissions();
  }
  if (permission.receive !== "granted") {
    return false;
  }

  await PushNotifications.register();

  const deviceToken = await new Promise<string | null>((resolve) => {
    const handle = PushNotifications.addListener("registration", (event) => {
      void handle.then((listener) => listener.remove());
      resolve(event.value);
    });
    const errorHandle = PushNotifications.addListener("registrationError", () => {
      void errorHandle.then((listener) => listener.remove());
      resolve(null);
    });
    window.setTimeout(() => resolve(null), 15_000);
  });

  if (!deviceToken) {
    return false;
  }

  await createPushSubscription(token, {
    provider: "fcm",
    endpoint: deviceToken,
    user_agent: navigator.userAgent.slice(0, 255),
  });
  await updateNotificationSettings(token, { push_enabled: true });
  return true;
}

export async function disableNativePush(token: string, endpoint: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  await deletePushSubscription(token, endpoint, "fcm");
  await updateNotificationSettings(token, { push_enabled: false });
}

export function isNativePushPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

let listenersWired = false;

/**
 * Bridge FCM delivery into the same in-app reminder card path the Service Worker uses.
 * Call once after the profile is ready on a native shell.
 */
export async function wireNativePushHandlers(): Promise<void> {
  if (!Capacitor.isNativePlatform() || listenersWired) {
    return;
  }
  listenersWired = true;

  await PushNotifications.addListener("pushNotificationReceived", (notification) => {
    const reminder = dataFromNotification(notification.data as Record<string, unknown> | undefined);
    if (!reminder.scheduled_id) return;
    dispatchNativeReminder({ type: "reminder-due", reminder });
  });

  await PushNotifications.addListener("pushNotificationActionPerformed", (event) => {
    const reminder = dataFromNotification(event.notification.data as Record<string, unknown> | undefined);
    const scheduledId = reminder.scheduled_id;
    const ruleId = reminder.rule_id;
    const actionId = event.actionId;

    void (async () => {
      const token = loadProfileToken();
      if (!token) return;

      if (actionId === "ack" && scheduledId) {
        try {
          await acknowledgeScheduledReminder(token, scheduledId);
        } catch {
          // Fall through to open the card if the network call fails.
        }
        return;
      }
      if (actionId === "disable" && ruleId) {
        try {
          await disableReminderRule(token, ruleId);
        } catch {
          // Same as ack: open the card as a fallback.
        }
        return;
      }

      if (scheduledId) {
        dispatchNativeReminder({
          type: "reminder-open",
          reminder,
          scheduledId,
        });
      }
    })();
  });
}

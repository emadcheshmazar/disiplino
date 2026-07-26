import {
  getNotificationSettings,
  updateNotificationSettings,
} from "@/features/notifications/api/notification-client";
import {
  isNativePushPlatform,
  wireNativePushHandlers,
} from "@/features/notifications/lib/native-push";
import {
  flushQueuedNotificationActions,
  registerServiceWorker,
  writeSwBridgeState,
} from "@/features/notifications/lib/sw-bridge";
import type { AppLocale } from "@/features/preferences/preferences-provider";

/** Wire the service worker bridge and keep timezone/locale in sync after login. */
export async function bootstrapNotifications(input: {
  token: string;
  locale: AppLocale;
}): Promise<void> {
  if (isNativePushPlatform()) {
    await wireNativePushHandlers();
  } else {
    await registerServiceWorker();
    await writeSwBridgeState({ token: input.token, locale: input.locale });
    await flushQueuedNotificationActions(input.token);
  }

  const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const settings = await getNotificationSettings(input.token);
    const patch: Parameters<typeof updateNotificationSettings>[1] = {};
    if (deviceTimezone && settings.timezone !== deviceTimezone) {
      patch.timezone = deviceTimezone;
    }
    if (settings.locale !== input.locale) {
      patch.locale = input.locale;
    }
    if (Object.keys(patch).length > 0) {
      await updateNotificationSettings(input.token, patch);
    }
  } catch {
    // Settings sync is best-effort; reminders still work with server defaults.
  }
}

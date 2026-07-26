"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { NotificationSettings } from "@/features/identity/types";
import {
  getNotificationSettings,
  sendTestNotification,
  updateNotificationSettings,
} from "@/features/notifications/api/notification-client";
import { ReminderField, type ReminderFieldValue } from "@/features/notifications/components/reminder-field";
import { usePushSubscription } from "@/features/notifications/lib/use-push-subscription";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

interface NotificationsPanelProps {
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

function timeInputValue(value: string): string {
  return value.slice(0, 5);
}

function toDayEndTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}

export function NotificationsPanel({ onNotice, onError }: Readonly<NotificationsPanelProps>) {
  const { t, locale } = useAppPreferences();
  const push = usePushSubscription();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [dayEndTime, setDayEndTime] = useState("22:00");
  const [timezone, setTimezone] = useState("Asia/Tehran");
  const [taskDefaults, setTaskDefaults] = useState<ReminderFieldValue>({
    enabled: true,
    offsetsMinutes: [30],
    silencedOffsets: [],
  });
  const [habitDefaults, setHabitDefaults] = useState<ReminderFieldValue>({
    enabled: true,
    offsetsMinutes: [30],
    silencedOffsets: [],
  });
  const [goalDefaults, setGoalDefaults] = useState<ReminderFieldValue>({
    enabled: true,
    offsetsMinutes: [10080],
    silencedOffsets: [],
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try {
      const next = await getNotificationSettings(token);
      setSettings(next);
      setDayEndTime(timeInputValue(next.day_end_time));
      setTimezone(next.timezone);
      setTaskDefaults({ enabled: true, offsetsMinutes: next.default_task_offsets, silencedOffsets: [] });
      setHabitDefaults({ enabled: true, offsetsMinutes: next.default_habit_offsets, silencedOffsets: [] });
      setGoalDefaults({ enabled: true, offsetsMinutes: next.default_goal_offsets, silencedOffsets: [] });
    } catch {
      onError(t("notificationsLoadError"));
    }
  }, [onError, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = loadProfileToken();
    if (!token) return;
    setIsSaving(true);
    try {
      const next = await updateNotificationSettings(token, {
        day_end_time: toDayEndTime(dayEndTime),
        timezone,
        locale,
        default_task_offsets: taskDefaults.offsetsMinutes,
        default_habit_offsets: habitDefaults.offsetsMinutes,
        default_goal_offsets: goalDefaults.offsetsMinutes,
      });
      setSettings(next);
      onNotice(t("notificationsSaved"));
    } catch {
      onError(t("notificationsSaveError"));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleEnablePush() {
    try {
      const ok = await push.enablePush();
      onNotice(ok ? t("pushEnabled") : t("pushEnableFailed"));
      await load();
    } catch {
      onError(t("pushEnableFailed"));
    }
  }

  async function handleDisablePush() {
    try {
      await push.disablePush();
      onNotice(t("pushDisabled"));
      await load();
    } catch {
      onError(t("notificationsSaveError"));
    }
  }

  async function handleTest() {
    const token = loadProfileToken();
    if (!token) return;
    setIsTesting(true);
    try {
      const result = await sendTestNotification(token);
      onNotice(
        result.delivered > 0
          ? t("testNotificationSent", { count: String(result.delivered) })
          : t("testNotificationEmpty"),
      );
    } catch {
      onError(t("testNotificationFailed"));
    } finally {
      setIsTesting(false);
    }
  }

  const statusLabel = (() => {
    switch (push.state) {
      case "subscribed":
      case "native-subscribed":
        return t("pushStatusSubscribed");
      case "denied":
        return t("pushStatusDenied");
      case "ios-uninstalled":
        return t("pushStatusIosUninstalled");
      case "unsupported":
        return t("pushStatusUnsupported");
      case "missing-vapid":
        return t("pushStatusMissingVapid");
      case "ready":
      case "native-ready":
        return t("pushStatusReady");
      default:
        return t("loadingApp");
    }
  })();

  return (
    <div className="notifications-panel">
      <section className="notifications-panel__block">
        <h3>{t("pushPermission")}</h3>
        <p className="field-hint">{statusLabel}</p>
        {push.state === "ios-uninstalled" ? (
          <ol className="ios-install-guide">
            <li>{t("iosInstallStep1")}</li>
            <li>{t("iosInstallStep2")}</li>
            <li>{t("iosInstallStep3")}</li>
          </ol>
        ) : null}
        {!push.isStandalone && !push.isIos && push.canInstall ? (
          <button className="secondary-button" type="button" onClick={() => void push.promptInstall()}>
            {t("installApp")}
          </button>
        ) : null}
        {push.state === "ready" ||
        push.state === "native-ready" ||
        push.state === "missing-vapid" ? (
          <button
            className="primary-button primary-button--compact"
            type="button"
            disabled={push.isBusy || push.state === "missing-vapid"}
            onClick={() => void handleEnablePush()}
          >
            {push.isBusy ? t("saving") : t("enablePush")}
          </button>
        ) : null}
        {push.state === "subscribed" || push.state === "native-subscribed" ? (
          <div className="notifications-panel__row">
            <button className="secondary-button" type="button" disabled={push.isBusy} onClick={() => void handleDisablePush()}>
              {t("disablePush")}
            </button>
            <button className="text-button text-button--primary" type="button" disabled={isTesting} onClick={() => void handleTest()}>
              {isTesting ? t("saving") : t("sendTestNotification")}
            </button>
          </div>
        ) : null}
      </section>

      <form className="notifications-panel__form" onSubmit={(event) => void save(event)}>
        <label>
          {t("dayEndTime")}
          <input type="time" value={dayEndTime} onChange={(event) => setDayEndTime(event.target.value)} />
        </label>
        <label>
          {t("timezone")}
          <input value={timezone} onChange={(event) => setTimezone(event.target.value)} maxLength={64} />
        </label>
        <ReminderField kind="task" value={taskDefaults} onChange={setTaskDefaults} />
        <p className="field-hint">{t("defaultTaskReminders")}</p>
        <ReminderField kind="habit" value={habitDefaults} onChange={setHabitDefaults} />
        <p className="field-hint">{t("defaultHabitReminders")}</p>
        <ReminderField kind="goal" value={goalDefaults} onChange={setGoalDefaults} />
        <p className="field-hint">{t("defaultGoalReminders")}</p>
        <button className="primary-button" type="submit" disabled={isSaving || !settings}>
          {isSaving ? t("saving") : t("save")}
        </button>
      </form>
    </div>
  );
}

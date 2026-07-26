"use client";

import { useCallback, useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { DueReminder } from "@/features/identity/types";
import {
  acknowledgeScheduledReminder,
  disableReminderRule,
  getDueReminders,
} from "@/features/notifications/api/notification-client";

const POLL_MS = 60_000;

interface PushPayloadReminder {
  kind?: string;
  title?: string;
  offset_minutes?: number;
  due_at?: string;
  scheduled_id?: string;
  rule_id?: string;
}

function payloadToDue(payload: PushPayloadReminder): DueReminder | null {
  if (!payload.scheduled_id || !payload.rule_id || !payload.title) {
    return null;
  }
  const itemType = payload.kind === "habit" || payload.kind === "goal" ? payload.kind : "task";
  return {
    scheduled_id: payload.scheduled_id,
    rule_id: payload.rule_id,
    item_type: itemType,
    item_id: "",
    title: payload.title,
    offset_minutes: payload.offset_minutes ?? 0,
    target_day: (payload.due_at ?? "").slice(0, 10),
    fire_at: payload.due_at ?? "",
    due_at: payload.due_at ?? "",
  };
}

export function useDueReminders() {
  const [reminders, setReminders] = useState<DueReminder[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const upsert = useCallback((reminder: DueReminder) => {
    setReminders((current) => {
      if (current.some((item) => item.scheduled_id === reminder.scheduled_id)) {
        return current;
      }
      return [reminder, ...current];
    });
    setActiveId((current) => current ?? reminder.scheduled_id);
  }, []);

  const remove = useCallback((scheduledId: string) => {
    setReminders((current) => current.filter((item) => item.scheduled_id !== scheduledId));
    setActiveId((current) => (current === scheduledId ? null : current));
  }, []);

  const refresh = useCallback(async () => {
    const token = loadProfileToken();
    if (!token || document.visibilityState !== "visible") return;
    try {
      const due = await getDueReminders(token);
      setReminders(due);
      setActiveId((current) => {
        if (current && due.some((item) => item.scheduled_id === current)) {
          return current;
        }
        return due[0]?.scheduled_id ?? null;
      });
    } catch {
      // Poll failures stay quiet; the next visible tick retries.
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const deepLinkId = params.get("reminder");

    const startTimer = window.setTimeout(() => {
      if (deepLinkId) {
        setActiveId(deepLinkId);
      }
      void refresh();
    }, 0);

    const interval = window.setInterval(() => {
      void refresh();
    }, POLL_MS);

    function onVisibility() {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }

    function onMessage(event: MessageEvent) {
      const data = event.data as { type?: string; reminder?: PushPayloadReminder; scheduledId?: string } | null;
      if (!data) return;
      if (data.type === "reminder-due" && data.reminder) {
        const due = payloadToDue(data.reminder);
        if (due) upsert(due);
        return;
      }
      if (data.type === "reminder-open") {
        if (data.reminder) {
          const due = payloadToDue(data.reminder);
          if (due) upsert(due);
        }
        if (data.scheduledId) {
          setActiveId(data.scheduledId);
        }
      }
    }

    document.addEventListener("visibilitychange", onVisibility);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [refresh, upsert]);

  useEffect(() => {
    if (!activeId) return;
    const known = reminders.some((item) => item.scheduled_id === activeId);
    if (known) return;
    const token = loadProfileToken();
    if (!token) return;
    void getDueReminders(token)
      .then((due) => {
        setReminders(due);
        if (!due.some((item) => item.scheduled_id === activeId) && due[0]) {
          setActiveId(due[0].scheduled_id);
        }
      })
      .catch(() => undefined);
  }, [activeId, reminders]);

  const active = reminders.find((item) => item.scheduled_id === activeId) ?? reminders[0] ?? null;

  async function acknowledge(reminder: DueReminder) {
    const token = loadProfileToken();
    if (!token) return;
    setIsBusy(true);
    try {
      await acknowledgeScheduledReminder(token, reminder.scheduled_id);
      remove(reminder.scheduled_id);
    } finally {
      setIsBusy(false);
    }
  }

  async function disable(reminder: DueReminder) {
    const token = loadProfileToken();
    if (!token) return;
    setIsBusy(true);
    try {
      await disableReminderRule(token, reminder.rule_id);
      remove(reminder.scheduled_id);
      const due = await getDueReminders(token);
      setReminders(due);
    } finally {
      setIsBusy(false);
    }
  }

  return {
    active,
    isBusy,
    acknowledge,
    disable,
    dismiss: remove,
    refresh,
  };
}

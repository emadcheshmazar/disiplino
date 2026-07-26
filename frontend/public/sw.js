/* Disiplino service worker — push delivery, in-app bridge, offline action queue.
   Translation catalog lives here so the backend never sends a finished sentence. */

const DB_NAME = "disiplino-sw";
const DB_VERSION = 1;
const STORE = "kv";
const QUEUE_STORE = "action-queue";

const COPY = {
  fa: {
    task: "یادآور تسک",
    habit: "یادآور عادت",
    goal: "یادآور هدف",
    atTime: "سر وقت",
    minutes: "{n} دقیقه قبل",
    hours: "{n} ساعت قبل",
    days: "{n} روز قبل",
    weeks: "{n} هفته قبل",
    months: "{n} ماه قبل",
    ack: "تایید",
    disable: "خاموش کردن",
  },
  en: {
    task: "Task reminder",
    habit: "Habit reminder",
    goal: "Goal reminder",
    atTime: "On time",
    minutes: "{n} min before",
    hours: "{n} hr before",
    days: "{n} day before",
    weeks: "{n} week before",
    months: "{n} month before",
    ack: "Acknowledge",
    disable: "Turn off",
  },
};

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: "id", autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function enqueueAction(action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    tx.objectStore(QUEUE_STORE).add({ ...action, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function formatOffset(minutes, locale) {
  const copy = COPY[locale] ?? COPY.fa;
  if (minutes === 0) return copy.atTime;
  if (minutes % 43200 === 0) return copy.months.replace("{n}", String(minutes / 43200));
  if (minutes % 10080 === 0) return copy.weeks.replace("{n}", String(minutes / 10080));
  if (minutes % 1440 === 0) return copy.days.replace("{n}", String(minutes / 1440));
  if (minutes % 60 === 0) return copy.hours.replace("{n}", String(minutes / 60));
  return copy.minutes.replace("{n}", String(minutes));
}

function buildNotificationText(payload, locale) {
  const copy = COPY[locale] ?? COPY.fa;
  const kindLabel = copy[payload.kind] ?? copy.task;
  const offsetLabel = formatOffset(payload.offset_minutes, locale);
  return {
    title: kindLabel,
    body: `${payload.title} — ${offsetLabel}`,
  };
}

async function postToApi(path, method) {
  const token = await idbGet("profileToken");
  const apiBaseUrl = await idbGet("apiBaseUrl");
  if (!token || !apiBaseUrl) {
    throw new Error("missing-auth");
  }
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "X-Disiplino-Profile-Token": token,
    },
  });
  if (!response.ok) {
    throw new Error(`http-${response.status}`);
  }
}

async function runNotificationAction(action, scheduledId, ruleId) {
  try {
    if (action === "ack") {
      await postToApi(`/notifications/scheduled/${scheduledId}/acknowledge`, "POST");
    } else if (action === "disable") {
      await postToApi(`/notifications/rules/${ruleId}/disable`, "POST");
    }
  } catch {
    await enqueueAction({
      type: action,
      scheduledId,
      ruleId,
    });
  }
}

async function visibleClients() {
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return clients.filter((client) => client.visibilityState === "visible");
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload;
      try {
        payload = event.data ? event.data.json() : null;
      } catch {
        payload = null;
      }
      if (!payload || !payload.scheduled_id) {
        return;
      }

      const locale = (await idbGet("locale")) === "en" ? "en" : "fa";
      const text = buildNotificationText(payload, locale);
      const openClients = await visibleClients();

      if (openClients.length > 0) {
        for (const client of openClients) {
          client.postMessage({
            type: "reminder-due",
            reminder: payload,
          });
        }
        return;
      }

      const options = {
        body: text.body,
        data: payload,
        tag: `reminder-${payload.scheduled_id}`,
        renotify: true,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
      };

      const maxActions =
        typeof Notification !== "undefined" && typeof Notification.maxActions === "number"
          ? Notification.maxActions
          : 0;
      if (maxActions >= 2) {
        const copy = COPY[locale] ?? COPY.fa;
        options.actions = [
          { action: "ack", title: copy.ack },
          { action: "disable", title: copy.disable },
        ];
      }

      await self.registration.showNotification(text.title, options);
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  const payload = event.notification.data || {};
  const scheduledId = payload.scheduled_id;
  const ruleId = payload.rule_id;
  event.notification.close();

  event.waitUntil(
    (async () => {
      if (event.action === "ack" && scheduledId) {
        await runNotificationAction("ack", scheduledId, ruleId);
        return;
      }
      if (event.action === "disable" && ruleId) {
        await runNotificationAction("disable", scheduledId, ruleId);
        return;
      }

      const targetUrl = scheduledId ? `/?reminder=${encodeURIComponent(scheduledId)}` : "/";
      const windowClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windowClients) {
        if ("focus" in client) {
          await client.focus();
          client.postMessage({
            type: "reminder-open",
            scheduledId,
            reminder: payload,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});

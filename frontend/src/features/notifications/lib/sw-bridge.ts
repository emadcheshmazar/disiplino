import { NOTIFICATIONS_API_BASE_URL } from "@/features/notifications/api/notification-client";
import {
  acknowledgeScheduledReminder,
  disableReminderRule,
} from "@/features/notifications/api/notification-client";
import type { AppLocale } from "@/features/preferences/preferences-provider";

const DB_NAME = "disiplino-sw";
const DB_VERSION = 1;
const STORE = "kv";
const QUEUE_STORE = "action-queue";

interface QueuedAction {
  id?: number;
  type: "ack" | "disable";
  scheduledId?: string;
  ruleId?: string;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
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
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed."));
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed."));
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed."));
  });
}

async function listQueuedActions(): Promise<QueuedAction[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readonly");
    const request = tx.objectStore(QUEUE_STORE).getAll();
    request.onsuccess = () => resolve((request.result as QueuedAction[]) ?? []);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed."));
  });
}

async function removeQueuedAction(id: number): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    tx.objectStore(QUEUE_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed."));
  });
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
  } catch {
    return null;
  }
}

export async function writeSwBridgeState(input: {
  token: string | null;
  locale: AppLocale;
}): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return;
  }
  await idbSet("apiBaseUrl", NOTIFICATIONS_API_BASE_URL);
  await idbSet("locale", input.locale);
  if (input.token) {
    await idbSet("profileToken", input.token);
  } else {
    await idbDelete("profileToken");
  }
}

export async function clearSwProfileToken(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return;
  }
  await idbDelete("profileToken");
}

export async function flushQueuedNotificationActions(token: string): Promise<void> {
  const queued = await listQueuedActions();
  for (const action of queued) {
    if (action.id == null) continue;
    try {
      if (action.type === "ack" && action.scheduledId) {
        await acknowledgeScheduledReminder(token, action.scheduledId);
      } else if (action.type === "disable" && action.ruleId) {
        await disableReminderRule(token, action.ruleId);
      }
      await removeQueuedAction(action.id);
    } catch {
      // Keep the rest of the queue for the next online pass.
      break;
    }
  }
}

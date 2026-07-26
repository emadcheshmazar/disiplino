"use client";

import { useCallback, useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import {
  createPushSubscription,
  deletePushSubscription,
  getVapidPublicKey,
  updateNotificationSettings,
} from "@/features/notifications/api/notification-client";
import {
  enableNativePush,
  isNativePushPlatform,
} from "@/features/notifications/lib/native-push";
import { registerServiceWorker } from "@/features/notifications/lib/sw-bridge";

export type PushSupportState =
  | "loading"
  | "unsupported"
  | "ios-uninstalled"
  | "denied"
  | "ready"
  | "subscribed"
  | "missing-vapid"
  | "native-ready"
  | "native-subscribed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = "standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return media || iosStandalone;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

function subscriptionKeys(subscription: PushSubscription): { p256dh: string; auth: string } | null {
  const p256dh = subscription.getKey("p256dh");
  const auth = subscription.getKey("auth");
  if (!p256dh || !auth) return null;
  const toBase64Url = (buffer: ArrayBuffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  return { p256dh: toBase64Url(p256dh), auth: toBase64Url(auth) };
}

export function usePushSubscription() {
  const [state, setState] = useState<PushSupportState>("loading");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (isNativePushPlatform()) {
      const token = loadProfileToken();
      setState(token ? "native-ready" : "unsupported");
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(isIosDevice() && !isStandaloneDisplay() ? "ios-uninstalled" : "unsupported");
      return;
    }
    if (isIosDevice() && !isStandaloneDisplay()) {
      setState("ios-uninstalled");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }

    const token = loadProfileToken();
    if (!token) {
      setState("ready");
      return;
    }

    const registration = await registerServiceWorker();
    const existing = await registration?.pushManager.getSubscription();
    if (existing) {
      setState("subscribed");
      return;
    }

    const vapid = await getVapidPublicKey(token);
    setState(vapid.public_key ? "ready" : "missing-vapid");
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);

    function onBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, [refresh]);

  const enablePush = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return false;
    setIsBusy(true);
    try {
      if (isNativePushPlatform()) {
        const ok = await enableNativePush(token);
        setState(ok ? "native-subscribed" : "denied");
        return ok;
      }
      const vapid = await getVapidPublicKey(token);
      if (!vapid.public_key) {
        setState("missing-vapid");
        return false;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "ready");
        return false;
      }
      const registration = await registerServiceWorker();
      if (!registration) {
        setState("unsupported");
        return false;
      }
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.public_key) as BufferSource,
      });
      const keys = subscriptionKeys(subscription);
      if (!keys) {
        await subscription.unsubscribe();
        return false;
      }
      await createPushSubscription(token, {
        endpoint: subscription.endpoint,
        p256dh_key: keys.p256dh,
        auth_key: keys.auth,
        user_agent: navigator.userAgent.slice(0, 255),
      });
      await updateNotificationSettings(token, { push_enabled: true });
      setState("subscribed");
      return true;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const disablePush = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    setIsBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await deletePushSubscription(token, subscription.endpoint);
        await subscription.unsubscribe();
      }
      await updateNotificationSettings(token, { push_enabled: false });
      setState("ready");
    } finally {
      setIsBusy(false);
    }
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    return choice.outcome === "accepted";
  }, [installPrompt]);

  return {
    state,
    isBusy,
    isIos: isIosDevice(),
    isStandalone: isStandaloneDisplay(),
    canInstall: Boolean(installPrompt),
    refresh,
    enablePush,
    disablePush,
    promptInstall,
  };
}

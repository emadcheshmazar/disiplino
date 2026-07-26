import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

async function isNative(): Promise<boolean> {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (await isNative()) {
    const result = await Preferences.get({ key });
    return result.value;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setSecureItem(key: string, value: string): Promise<boolean> {
  if (await isNative()) {
    await Preferences.set({ key, value });
    return true;
  }
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function removeSecureItem(key: string): Promise<void> {
  if (await isNative()) {
    await Preferences.remove({ key });
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}

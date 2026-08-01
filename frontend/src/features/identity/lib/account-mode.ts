import {
  getSecureItem,
  removeSecureItem,
  setSecureItem,
} from "@/features/identity/lib/secure-token-storage";

export type AccountMode = "local" | "online";

const ACCOUNT_MODE_KEY = "disiplino.account-mode.v1";
const ACCESS_TOKEN_KEY = "disiplino.access-token.v1";

/** Local-only session tokens never leave the device. */
export const LOCAL_TOKEN_PREFIX = "local.";

let memoryMode: AccountMode | null = null;

export function isLocalProfileToken(token: string | null | undefined): boolean {
  return Boolean(token?.startsWith(LOCAL_TOKEN_PREFIX));
}

export function getAccountModeSync(): AccountMode {
  if (memoryMode) return memoryMode;
  if (typeof window === "undefined") return "local";
  try {
    const stored = window.localStorage.getItem(ACCOUNT_MODE_KEY);
    if (stored === "online" || stored === "local") {
      memoryMode = stored;
      return stored;
    }
  } catch {
    // ignore
  }
  return "local";
}

export function isOnlineAccountSync(): boolean {
  return getAccountModeSync() === "online";
}

export async function ensureAccountModeLoaded(): Promise<AccountMode> {
  const stored = await getSecureItem(ACCOUNT_MODE_KEY);
  if (stored === "online" || stored === "local") {
    memoryMode = stored;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(ACCOUNT_MODE_KEY, stored);
      } catch {
        // ignore
      }
    }
    return stored;
  }
  // Infer from access token if mode was never written.
  const access = await getSecureItem(ACCESS_TOKEN_KEY);
  const inferred: AccountMode = access ? "online" : "local";
  await setAccountMode(inferred);
  return inferred;
}

export async function setAccountMode(mode: AccountMode): Promise<void> {
  memoryMode = mode;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACCOUNT_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }
  await setSecureItem(ACCOUNT_MODE_KEY, mode);
}

export async function clearAccountMode(): Promise<void> {
  memoryMode = "local";
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACCOUNT_MODE_KEY, "local");
    } catch {
      // ignore
    }
  }
  await removeSecureItem(ACCOUNT_MODE_KEY);
}

import {
  getSecureItem,
  removeSecureItem,
  setSecureItem,
} from "@/features/identity/lib/secure-token-storage";

const PROFILE_TOKEN_STORAGE_KEY = "disiplino.profile-token.v1";
const ACCESS_TOKEN_STORAGE_KEY = "disiplino.access-token.v1";
const REFRESH_TOKEN_STORAGE_KEY = "disiplino.refresh-token.v1";

let memoryProfileToken: string | null = null;
let memoryAccessToken: string | null = null;

/** Synchronous read used by existing UI; warm cache via ensureProfileTokenLoaded(). */
export function loadProfileToken(): string | null {
  if (memoryProfileToken) return memoryProfileToken;
  if (typeof window === "undefined") return null;
  try {
    const token = window.localStorage.getItem(PROFILE_TOKEN_STORAGE_KEY)?.trim();
    memoryProfileToken = token || null;
    return memoryProfileToken;
  } catch {
    return null;
  }
}

export async function ensureProfileTokenLoaded(): Promise<string | null> {
  const token = await getSecureItem(PROFILE_TOKEN_STORAGE_KEY);
  memoryProfileToken = token?.trim() || null;
  if (memoryProfileToken && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PROFILE_TOKEN_STORAGE_KEY, memoryProfileToken);
    } catch {
      // Best-effort mirror for sync callers.
    }
  }
  return memoryProfileToken;
}

export function saveProfileToken(token: string): boolean {
  memoryProfileToken = token;
  try {
    window.localStorage.setItem(PROFILE_TOKEN_STORAGE_KEY, token);
  } catch {
    return false;
  }
  void setSecureItem(PROFILE_TOKEN_STORAGE_KEY, token);
  return true;
}

export function clearProfileToken(): void {
  memoryProfileToken = null;
  try {
    window.localStorage.removeItem(PROFILE_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
  void removeSecureItem(PROFILE_TOKEN_STORAGE_KEY);
}

export function loadAccessToken(): string | null {
  if (memoryAccessToken) return memoryAccessToken;
  if (typeof window === "undefined") return null;
  try {
    const token = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)?.trim();
    memoryAccessToken = token || null;
    return memoryAccessToken;
  } catch {
    return null;
  }
}

export async function ensureAccessTokenLoaded(): Promise<string | null> {
  const token = await getSecureItem(ACCESS_TOKEN_STORAGE_KEY);
  memoryAccessToken = token?.trim() || null;
  if (memoryAccessToken && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, memoryAccessToken);
    } catch {
      // Best-effort mirror for sync callers.
    }
  }
  return memoryAccessToken;
}

export async function saveAuthTokens(input: {
  accessToken: string;
  refreshToken: string;
  profileToken?: string;
}): Promise<void> {
  memoryAccessToken = input.accessToken;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, input.accessToken);
    } catch {
      // ignore
    }
  }
  await setSecureItem(ACCESS_TOKEN_STORAGE_KEY, input.accessToken);
  await setSecureItem(REFRESH_TOKEN_STORAGE_KEY, input.refreshToken);
  if (input.profileToken) {
    saveProfileToken(input.profileToken);
  }
}

export async function loadRefreshToken(): Promise<string | null> {
  return getSecureItem(REFRESH_TOKEN_STORAGE_KEY);
}

export async function clearAuthTokens(): Promise<void> {
  clearProfileToken();
  memoryAccessToken = null;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  await removeSecureItem(ACCESS_TOKEN_STORAGE_KEY);
  await removeSecureItem(REFRESH_TOKEN_STORAGE_KEY);
  const { clearAccountMode } = await import("@/features/identity/lib/account-mode");
  await clearAccountMode();
}

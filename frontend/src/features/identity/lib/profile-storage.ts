const PROFILE_TOKEN_STORAGE_KEY = "disiplino.profile-token.v1";

export function loadProfileToken(): string | null {
  try {
    const token = window.localStorage.getItem(PROFILE_TOKEN_STORAGE_KEY)?.trim();
    return token || null;
  } catch {
    return null;
  }
}

export function saveProfileToken(token: string): boolean {
  try {
    window.localStorage.setItem(PROFILE_TOKEN_STORAGE_KEY, token);
    return true;
  } catch {
    return false;
  }
}

export function clearProfileToken(): void {
  try {
    window.localStorage.removeItem(PROFILE_TOKEN_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}

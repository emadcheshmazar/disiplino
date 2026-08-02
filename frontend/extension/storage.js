const KEYS = {
  profileToken: "disiplino.extension.profile-token.v1",
  accessToken: "disiplino.extension.access-token.v1",
  refreshToken: "disiplino.extension.refresh-token.v1",
  displayName: "disiplino.extension.display-name.v1",
  email: "disiplino.extension.email.v1",
};

export async function loadSession() {
  const data = await chrome.storage.local.get(Object.values(KEYS));
  const profileToken = data[KEYS.profileToken] ?? null;
  if (!profileToken) {
    return null;
  }
  return {
    profileToken,
    accessToken: data[KEYS.accessToken] ?? null,
    refreshToken: data[KEYS.refreshToken] ?? null,
    displayName: data[KEYS.displayName] ?? "",
    email: data[KEYS.email] ?? "",
  };
}

export async function saveSession(session) {
  await chrome.storage.local.set({
    [KEYS.profileToken]: session.profileToken,
    [KEYS.accessToken]: session.accessToken,
    [KEYS.refreshToken]: session.refreshToken,
    [KEYS.displayName]: session.displayName ?? "",
    [KEYS.email]: session.email ?? "",
  });
}

export async function clearSession() {
  await chrome.storage.local.remove(Object.values(KEYS));
}

"use client";

import { useEffect, useState } from "react";

import {
  NETWORK_FAILURE,
  ProfileApiError,
  getCurrentProfile,
} from "@/features/identity/api/profile-client";
import {
  AuthForms,
  type AuthSuccessResult,
} from "@/features/identity/components/auth-panel";
import {
  clearAccountMode,
  ensureAccountModeLoaded,
  isLocalProfileToken,
  setAccountMode,
} from "@/features/identity/lib/account-mode";
import {
  clearAuthTokens,
  ensureAccessTokenLoaded,
  ensureProfileTokenLoaded,
  loadAccessToken,
  loadProfileToken,
} from "@/features/identity/lib/profile-storage";
import type { Profile } from "@/features/identity/types";
import { clearSwProfileToken } from "@/features/notifications/lib/sw-bridge";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { clearDomainDb } from "@/features/storage/db";
import { clearOutbox } from "@/features/storage/outbox";
import {
  bootstrapLocalData,
  wireOnlineSync,
} from "@/features/storage/sync-engine";
import { TaskWorkspace } from "@/features/workspace/components/task-workspace";

type ScreenState =
  | { kind: "checking" }
  | { kind: "auth"; message: string | null }
  | { kind: "ready"; profile: Profile }
  | { kind: "connection-error" };

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      د
    </span>
  );
}

async function clearLocalSession() {
  await clearDomainDb();
  await clearOutbox();
  await clearSwProfileToken();
  await clearAuthTokens();
  await clearAccountMode();
}

export function IdentityExperience() {
  const { t } = useAppPreferences();
  const [screen, setScreen] = useState<ScreenState>({ kind: "checking" });

  async function restoreProfile() {
    await ensureAccountModeLoaded();
    await ensureProfileTokenLoaded();
    await ensureAccessTokenLoaded();
    const token = loadProfileToken();
    const accessToken = loadAccessToken();

    // App requires a registered account session (profile + access token).
    if (!token || !accessToken || isLocalProfileToken(token)) {
      await clearLocalSession();
      setScreen({ kind: "auth", message: null });
      return;
    }

    setScreen({ kind: "checking" });

    try {
      const profile = await getCurrentProfile(token);
      await setAccountMode("online");
      await bootstrapLocalData(token, profile);
      wireOnlineSync(loadProfileToken);
      setScreen({ kind: "ready", profile });
    } catch (error) {
      if (error instanceof ProfileApiError && error.status === 401) {
        await clearLocalSession();
        setScreen({ kind: "auth", message: null });
        return;
      }

      if (error instanceof ProfileApiError && error.status === NETWORK_FAILURE) {
        // Offline: allow cached account data if we already have a session.
        const { getLocalProfile } = await import(
          "@/features/storage/repositories/profile-repository"
        );
        const local = await getLocalProfile();
        if (local) {
          wireOnlineSync(loadProfileToken);
          setScreen({ kind: "ready", profile: local });
          return;
        }
      }

      setScreen({ kind: "connection-error" });
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void restoreProfile();
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  function handleAuthenticated(result: AuthSuccessResult) {
    setScreen({ kind: "ready", profile: result.profile });
  }

  if (screen.kind === "checking") {
    return (
      <main className="identity-shell identity-shell--loading" aria-busy="true">
        <div className="identity-loading" role="status">
          <BrandMark />
          <span>{t("loadingApp")}</span>
        </div>
      </main>
    );
  }

  if (screen.kind === "connection-error") {
    return (
      <main className="identity-shell">
        <section className="identity-card" aria-labelledby="connection-error-title">
          <BrandMark />
          <p className="identity-kicker">{t("appName")}</p>
          <h1 id="connection-error-title">{t("connectionTitle")}</h1>
          <p className="identity-description">{t("connectionDescription")}</p>
          <button className="primary-button" type="button" onClick={() => void restoreProfile()}>
            {t("retry")}
          </button>
        </section>
      </main>
    );
  }

  if (screen.kind === "ready") {
    return (
      <TaskWorkspace
        profile={screen.profile}
        onLoggedOut={() => setScreen({ kind: "auth", message: null })}
      />
    );
  }

  return (
    <main className="identity-shell">
      <section className="identity-card" aria-labelledby="auth-title">
        <BrandMark />
        <p className="identity-kicker">{t("appName")}</p>
        <h1 id="auth-title">{t("authTitle")}</h1>
        <p className="identity-description">{t("authDescription")}</p>

        {screen.message ? (
          <p className="identity-form__error" role="alert">
            {screen.message}
          </p>
        ) : null}

        <AuthForms
          onAuthenticated={handleAuthenticated}
          onError={(message) => setScreen({ kind: "auth", message })}
        />

        <p className="identity-privacy-note">{t("privacyNote")}</p>
      </section>
    </main>
  );
}

"use client";

import { FormEvent, useEffect, useId, useState } from "react";

import {
  NETWORK_FAILURE,
  ProfileApiError,
  getCurrentProfile,
} from "@/features/identity/api/profile-client";
import {
  ensureAccountModeLoaded,
  isLocalProfileToken,
  isOnlineAccountSync,
  setAccountMode,
} from "@/features/identity/lib/account-mode";
import {
  clearProfileToken,
  ensureProfileTokenLoaded,
  loadProfileToken,
  saveProfileToken,
} from "@/features/identity/lib/profile-storage";
import type { Profile } from "@/features/identity/types";
import { clearSwProfileToken } from "@/features/notifications/lib/sw-bridge";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { createLocalOnlyProfile } from "@/features/storage/lib/local-profile";
import { getLocalProfile } from "@/features/storage/repositories/profile-repository";
import {
  bootstrapLocalData,
  wireOnlineSync,
} from "@/features/storage/sync-engine";
import { TaskWorkspace } from "@/features/workspace/components/task-workspace";

type ScreenState =
  | { kind: "checking" }
  | { kind: "onboarding"; message: string | null }
  | { kind: "ready"; profile: Profile }
  | { kind: "connection-error" };

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      د
    </span>
  );
}

export function IdentityExperience() {
  const { t } = useAppPreferences();
  const [screen, setScreen] = useState<ScreenState>({ kind: "checking" });
  const [displayName, setDisplayName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nameInputId = useId();
  const nameHintId = useId();
  const nameErrorId = useId();

  async function restoreProfile() {
    await ensureAccountModeLoaded();
    await ensureProfileTokenLoaded();
    const token = loadProfileToken();

    if (!token) {
      setScreen({ kind: "onboarding", message: null });
      return;
    }

    setScreen({ kind: "checking" });

    // Local-only sessions never call the network.
    if (isLocalProfileToken(token) || !isOnlineAccountSync()) {
      const local = await getLocalProfile();
      if (local) {
        await bootstrapLocalData(token, local);
        setScreen({ kind: "ready", profile: local });
        return;
      }
      clearProfileToken();
      void clearSwProfileToken();
      await setAccountMode("local");
      setScreen({ kind: "onboarding", message: null });
      return;
    }

    try {
      const profile = await getCurrentProfile(token);
      await bootstrapLocalData(token, profile);
      wireOnlineSync(loadProfileToken);
      setScreen({ kind: "ready", profile });
    } catch (error) {
      if (error instanceof ProfileApiError && error.status === 401) {
        clearProfileToken();
        void clearSwProfileToken();
        await setAccountMode("local");
        setScreen({ kind: "onboarding", message: null });
        return;
      }

      if (error instanceof ProfileApiError && error.status === NETWORK_FAILURE) {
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedName = displayName.trim();

    if (!normalizedName) {
      setScreen({ kind: "onboarding", message: t("nameRequired") });
      return;
    }

    setIsSubmitting(true);
    setScreen({ kind: "onboarding", message: null });

    try {
      // Anonymous start is fully local — no server profile / outbox.
      const result = await createLocalOnlyProfile(normalizedName);
      await setAccountMode("local");
      const wasStored = saveProfileToken(result.token);

      if (!wasStored) {
        setScreen({ kind: "onboarding", message: t("storageError") });
        return;
      }

      await bootstrapLocalData(result.token, result.profile);
      setScreen({ kind: "ready", profile: result.profile });
    } catch {
      setScreen({
        kind: "onboarding",
        message: t("storageError"),
      });
    } finally {
      setIsSubmitting(false);
    }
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
        onLoggedOut={() => setScreen({ kind: "onboarding", message: null })}
      />
    );
  }

  return (
    <main className="identity-shell">
      <section className="identity-card" aria-labelledby="onboarding-title">
        <BrandMark />
        <p className="identity-kicker">{t("appName")}</p>
        <h1 id="onboarding-title">{t("onboardingTitle")}</h1>
        <p className="identity-description">{t("onboardingDescription")}</p>

        <form className="identity-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor={nameInputId}>{t("nameLabel")}</label>
          <input
            id={nameInputId}
            name="display-name"
            type="text"
            autoComplete="name"
            autoFocus
            maxLength={60}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            aria-describedby={screen.message ? `${nameHintId} ${nameErrorId}` : nameHintId}
            aria-invalid={Boolean(screen.message)}
            placeholder={t("namePlaceholder")}
          />
          <p id={nameHintId} className="identity-form__hint">
            {t("nameHint")}
          </p>
          {screen.message ? (
            <p id={nameErrorId} className="identity-form__error" role="alert">
              {screen.message}
            </p>
          ) : null}
          <button className="primary-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? t("starting") : t("start")}
          </button>
        </form>

        <p className="identity-privacy-note">{t("privacyNote")}</p>
      </section>
    </main>
  );
}

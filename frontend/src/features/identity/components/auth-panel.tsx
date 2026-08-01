"use client";

import { FormEvent, useState } from "react";

import { loginAccount, registerAccount } from "@/features/identity/api/auth-client";
import { ProfileApiError } from "@/features/identity/api/profile-client";
import {
  clearAccountMode,
  isLocalProfileToken,
  setAccountMode,
} from "@/features/identity/lib/account-mode";
import {
  clearAuthTokens,
  loadProfileToken,
  saveAuthTokens,
  saveProfileToken,
} from "@/features/identity/lib/profile-storage";
import type { Profile } from "@/features/identity/types";
import { clearSwProfileToken } from "@/features/notifications/lib/sw-bridge";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { clearDomainDb } from "@/features/storage/db";
import { migrateLocalDataToServer } from "@/features/storage/migrate-local-to-server";
import { clearOutbox } from "@/features/storage/outbox";
import {
  bootstrapLocalData,
  pullSnapshot,
  wireOnlineSync,
} from "@/features/storage/sync-engine";

interface AuthPanelProps {
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
  onLoggedOut?: () => void;
}

export function AuthPanel({
  profile,
  onProfileChange,
  onNotice,
  onError,
  onLoggedOut,
}: Readonly<AuthPanelProps>) {
  const { t, locale } = useAppPreferences();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) return;
    setIsBusy(true);
    try {
      if (mode === "register") {
        const existingToken = loadProfileToken();
        let profileToken = existingToken;
        let nextProfile = profile;

        // Local-only data must be uploaded to a server profile before register.
        if (!existingToken || isLocalProfileToken(existingToken)) {
          const migrated = await migrateLocalDataToServer(profile.display_name);
          profileToken = migrated.profileToken;
          nextProfile = migrated.profile;
          saveProfileToken(profileToken);
        }

        const result = await registerAccount({
          email: email.trim(),
          password,
          display_name: nextProfile.display_name,
          profileToken,
        });
        await saveAuthTokens({
          accessToken: result.access_token,
          refreshToken: result.refresh_token,
          profileToken: result.profile_token,
        });
        await setAccountMode("online");
        await clearOutbox();
        await bootstrapLocalData(result.profile_token, result.profile);
        await pullSnapshot(result.profile_token);
        wireOnlineSync(loadProfileToken);
        onProfileChange(result.profile);
        onNotice(
          locale === "fa"
            ? "حساب ساخته شد و داده‌ها همگام شدند."
            : "Account created and data synced.",
        );
      } else {
        const result = await loginAccount({
          email: email.trim(),
          password,
        });
        // Login replaces local anonymous data with the account's server state.
        await clearDomainDb();
        await clearOutbox();
        await saveAuthTokens({
          accessToken: result.access_token,
          refreshToken: result.refresh_token,
          profileToken: result.profile_token,
        });
        await setAccountMode("online");
        await bootstrapLocalData(result.profile_token, result.profile);
        await pullSnapshot(result.profile_token);
        wireOnlineSync(loadProfileToken);
        onProfileChange(result.profile);
        onNotice(locale === "fa" ? "وارد شدی." : "Signed in.");
      }
      setPassword("");
    } catch (error) {
      onError(
        error instanceof ProfileApiError
          ? error.message
          : locale === "fa"
            ? "ورود انجام نشد."
            : "Sign-in failed.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function logout() {
    setIsBusy(true);
    try {
      await clearDomainDb();
      await clearOutbox();
      await clearSwProfileToken();
      await clearAuthTokens();
      await clearAccountMode();
      onLoggedOut?.();
      onNotice(locale === "fa" ? "خارج شدی." : "Signed out.");
    } catch {
      onError(t("connectionError"));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="auth-panel" aria-label={locale === "fa" ? "حساب کاربری" : "Account"}>
      <h3>{locale === "fa" ? "حساب کاربری" : "Account"}</h3>
      <p className="identity-form__hint">
        {locale === "fa"
          ? "بدون حساب همه چیز فقط روی همین دستگاه است. با ثبت‌نام، داده‌ها به سرور می‌روند و از دسکتاپ هم دیده می‌شوند."
          : "Without an account everything stays on this device. Register to sync to the server and see tasks on desktop."}
      </p>
      <div className="segmented-control" role="group">
        <button
          type="button"
          className={mode === "login" ? "is-selected" : undefined}
          aria-pressed={mode === "login"}
          onClick={() => setMode("login")}
        >
          {locale === "fa" ? "ورود" : "Sign in"}
        </button>
        <button
          type="button"
          className={mode === "register" ? "is-selected" : undefined}
          aria-pressed={mode === "register"}
          onClick={() => setMode("register")}
        >
          {locale === "fa" ? "ثبت‌نام" : "Register"}
        </button>
      </div>
      <form className="identity-form" onSubmit={(event) => void submit(event)}>
        <label>
          {locale === "fa" ? "ایمیل" : "Email"}
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label>
          {locale === "fa" ? "رمز" : "Password"}
          <input
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            required
          />
        </label>
        <button className="primary-button primary-button--compact" type="submit" disabled={isBusy}>
          {isBusy
            ? t("saving")
            : mode === "login"
              ? locale === "fa"
                ? "ورود"
                : "Sign in"
              : locale === "fa"
                ? "ثبت‌نام"
                : "Create account"}
        </button>
      </form>
      <button
        className="text-button text-button--danger"
        type="button"
        disabled={isBusy}
        onClick={() => void logout()}
      >
        {locale === "fa" ? "خروج و پاک‌کردن دادهٔ محلی" : "Sign out & clear local data"}
      </button>
    </section>
  );
}

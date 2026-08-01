"use client";

import { FormEvent, useState } from "react";

import { loginAccount, registerAccount } from "@/features/identity/api/auth-client";
import { ProfileApiError } from "@/features/identity/api/profile-client";
import {
  clearAccountMode,
  setAccountMode,
} from "@/features/identity/lib/account-mode";
import {
  clearAuthTokens,
  loadProfileToken,
  saveAuthTokens,
} from "@/features/identity/lib/profile-storage";
import type { Profile } from "@/features/identity/types";
import { clearSwProfileToken } from "@/features/notifications/lib/sw-bridge";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { clearDomainDb } from "@/features/storage/db";
import { clearOutbox } from "@/features/storage/outbox";
import {
  bootstrapLocalData,
  pullSnapshot,
  wireOnlineSync,
} from "@/features/storage/sync-engine";

export interface AuthSuccessResult {
  profile: Profile;
  profileToken: string;
}

interface AuthFormsProps {
  onAuthenticated: (result: AuthSuccessResult) => void;
  onError: (message: string) => void;
  /** Optional notice after success (gate usually navigates away immediately). */
  onNotice?: (message: string) => void;
}

export function AuthForms({
  onAuthenticated,
  onError,
  onNotice,
}: Readonly<AuthFormsProps>) {
  const { t, locale } = useAppPreferences();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === "register" && !displayName.trim()) {
      onError(t("nameRequired"));
      return;
    }

    setIsBusy(true);
    try {
      if (mode === "register") {
        const result = await registerAccount({
          email: email.trim(),
          password,
          display_name: displayName.trim(),
        });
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
        onAuthenticated({
          profile: result.profile,
          profileToken: result.profile_token,
        });
        onNotice?.(
          locale === "fa"
            ? "حساب ساخته شد و وارد شدی."
            : "Account created and signed in.",
        );
      } else {
        const result = await loginAccount({
          email: email.trim(),
          password,
        });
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
        onAuthenticated({
          profile: result.profile,
          profileToken: result.profile_token,
        });
        onNotice?.(locale === "fa" ? "وارد شدی." : "Signed in.");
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

  return (
    <section className="auth-panel" aria-label={locale === "fa" ? "ورود" : "Sign in"}>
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
        {mode === "register" ? (
          <label>
            {t("nameLabel")}
            <input
              type="text"
              autoComplete="name"
              maxLength={60}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder={t("namePlaceholder")}
              required
            />
          </label>
        ) : null}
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
        <button className="primary-button" type="submit" disabled={isBusy}>
          {isBusy
            ? t("saving")
            : mode === "login"
              ? locale === "fa"
                ? "ورود"
                : "Sign in"
              : locale === "fa"
                ? "ثبت‌نام و ورود"
                : "Create account & sign in"}
        </button>
      </form>
    </section>
  );
}

interface LogoutButtonProps {
  onLoggedOut: () => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
}

export function LogoutButton({
  onLoggedOut,
  onNotice,
  onError,
}: Readonly<LogoutButtonProps>) {
  const { t, locale } = useAppPreferences();
  const [isBusy, setIsBusy] = useState(false);

  async function logout() {
    setIsBusy(true);
    try {
      await clearDomainDb();
      await clearOutbox();
      await clearSwProfileToken();
      await clearAuthTokens();
      await clearAccountMode();
      onLoggedOut();
      onNotice?.(locale === "fa" ? "خارج شدی." : "Signed out.");
    } catch {
      onError?.(t("connectionError"));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <button
      className="text-button text-button--danger"
      type="button"
      disabled={isBusy}
      onClick={() => void logout()}
    >
      {locale === "fa" ? "خروج" : "Sign out"}
    </button>
  );
}

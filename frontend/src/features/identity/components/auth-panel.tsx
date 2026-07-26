"use client";

import { FormEvent, useState } from "react";

import { loginAccount, registerAccount } from "@/features/identity/api/auth-client";
import { ProfileApiError } from "@/features/identity/api/profile-client";
import {
  clearAuthTokens,
  loadProfileToken,
  saveAuthTokens,
} from "@/features/identity/lib/profile-storage";
import type { Profile } from "@/features/identity/types";
import { clearSwProfileToken } from "@/features/notifications/lib/sw-bridge";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { clearDomainDb } from "@/features/storage/db";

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
      const result =
        mode === "login"
          ? await loginAccount({ email: email.trim(), password })
          : await registerAccount({
              email: email.trim(),
              password,
              display_name: profile.display_name,
              profileToken: loadProfileToken(),
            });
      await saveAuthTokens({
        accessToken: result.access_token,
        refreshToken: result.refresh_token,
        profileToken: result.profile_token,
      });
      onProfileChange(result.profile);
      onNotice(mode === "login" ? (locale === "fa" ? "وارد شدی." : "Signed in.") : locale === "fa" ? "حساب ساخته شد." : "Account created.");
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
      await clearSwProfileToken();
      await clearAuthTokens();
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
          ? "می‌توانی ناشناس بمانی یا با ایمیل یک حساب بسازی."
          : "Stay anonymous, or create an email account."}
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
          {isBusy ? t("saving") : mode === "login" ? (locale === "fa" ? "ورود" : "Sign in") : locale === "fa" ? "ثبت‌نام" : "Create account"}
        </button>
      </form>
      <button className="text-button text-button--danger" type="button" disabled={isBusy} onClick={() => void logout()}>
        {locale === "fa" ? "خروج و پاک‌کردن دادهٔ محلی" : "Sign out & clear local data"}
      </button>
    </section>
  );
}

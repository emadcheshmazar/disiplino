"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { updateCurrentProfile } from "@/features/identity/api/profile-client";
import { LogoutButton } from "@/features/identity/components/auth-panel";
import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { Profile, Task } from "@/features/identity/types";
import {
  createTask,
  deleteTask,
  getArchivedTasks,
  getInboxTasks,
  unarchiveTask,
} from "@/features/tasks/api/task-client";
import { NotificationsPanel } from "@/features/notifications/components/notifications-panel";
import {
  type AppLocale,
  type ThemePreference,
  useAppPreferences,
} from "@/features/preferences/preferences-provider";
import { useSyncStatus } from "@/features/storage/lib/use-sync-status";
import { getSyncStatus } from "@/features/storage/sync-engine";

interface ProfilePageProps {
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
  onConvertBacklogItem: (task: Task) => void;
  /** Bumped by the workspace after a backlog item became a task. */
  backlogRevision: number;
  onLoggedOut?: () => void;
  /** Reload workspace lists after a server pull. */
  onRefetched?: () => void | Promise<void>;
}

type ProfilePanel = "settings" | "notifications" | "archive" | "backlog";

function ArchivePanel({ onNotice, onError }: Readonly<{ onNotice: (message: string) => void; onError: (message: string) => void }>) {
  const { t } = useAppPreferences();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try {
      setTasks(await getArchivedTasks(token));
    } catch {
      onError(t("taskLoadError"));
    } finally {
      setIsLoading(false);
    }
  }, [onError, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function restore(task: Task) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      await unarchiveTask(token, task.id);
      onNotice(t("taskRestored"));
      await load();
    } catch {
      onError(t("taskLoadError"));
    }
  }

  if (isLoading) return <p className="workspace-loading">{t("loadingTasks")}</p>;
  if (!tasks.length) return <p className="workspace-empty">{t("emptyArchive")}</p>;

  return (
    <ul className="mini-list">
      {tasks.map((task) => (
        <li key={task.id}>
          <div className="mini-list__text">
            <strong>{task.title}</strong>
            {task.description ? <span>{task.description}</span> : null}
          </div>
          <button className="text-button" type="button" onClick={() => void restore(task)}>{t("restoreTask")}</button>
        </li>
      ))}
    </ul>
  );
}

interface BacklogPanelProps {
  revision: number;
  onConvert: (task: Task) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

function BacklogPanel({ revision, onConvert, onNotice, onError }: Readonly<BacklogPanelProps>) {
  const { t } = useAppPreferences();
  const [items, setItems] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try {
      setItems(await getInboxTasks(token));
    } catch {
      onError(t("taskLoadError"));
    } finally {
      setIsLoading(false);
    }
  }, [onError, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load, revision]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = loadProfileToken();
    if (!token || !title.trim()) return;
    setIsSaving(true);
    try {
      await createTask(token, {
        title: title.trim(),
        placement: "inbox",
        description: description.trim() || null,
      });
      setTitle("");
      setDescription("");
      onNotice(t("backlogSaved"));
      await load();
    } catch {
      onError(t("taskLoadError"));
    } finally {
      setIsSaving(false);
    }
  }

  async function remove(task: Task) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      await deleteTask(token, task.id);
      await load();
    } catch {
      onError(t("taskLoadError"));
    }
  }

  return (
    <div className="backlog-panel">
      <form className="backlog-form" onSubmit={(event) => void add(event)}>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t("backlogTitlePlaceholder")} maxLength={160} aria-label={t("backlogTitlePlaceholder")} />
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder={t("backlogNotePlaceholder")} maxLength={2000} aria-label={t("backlogNotePlaceholder")} />
        <button className="primary-button primary-button--compact" type="submit" disabled={isSaving || !title.trim()}>{isSaving ? t("saving") : t("addToBacklog")}</button>
      </form>
      {isLoading ? <p className="workspace-loading">{t("loadingTasks")}</p> : null}
      {!isLoading && !items.length ? <p className="workspace-empty">{t("emptyBacklog")}</p> : null}
      {items.length ? (
        <ul className="mini-list">
          {items.map((item) => (
            <li key={item.id}>
              <div className="mini-list__text">
                <strong>{item.title}</strong>
                {item.description ? <span>{item.description}</span> : null}
              </div>
              <button className="text-button text-button--primary" type="button" onClick={() => onConvert(item)}>{t("convertToTask")}</button>
              <button className="text-button text-button--danger" type="button" onClick={() => void remove(item)} aria-label={t("delete")}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SyncRefreshPanel({
  onNotice,
  onError,
  onRefetched,
}: Readonly<{
  onNotice: (message: string) => void;
  onError: (message: string) => void;
  onRefetched?: () => void | Promise<void>;
}>) {
  const { t, locale } = useAppPreferences();
  const { isSyncing, lastSyncedAt, lastError, runSync } = useSyncStatus();

  async function handleRefresh() {
    try {
      await runSync();
      const status = await getSyncStatus();
      await onRefetched?.();
      if (status.lastError) {
        onError(t("syncFailed"));
        return;
      }
      onNotice(t("syncDone"));
    } catch {
      onError(t("syncFailed"));
    }
  }

  const lastSyncedLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : null;

  return (
    <section className="sync-refresh-panel" aria-label={t("syncTitle")}>
      <h3>{t("syncTitle")}</h3>
      <p className="identity-form__hint">{t("syncDescription")}</p>
      {lastSyncedLabel ? (
        <p className="identity-form__hint">
          {t("lastSynced").replace("{time}", lastSyncedLabel)}
        </p>
      ) : null}
      {lastError ? (
        <p className="identity-form__error" role="alert">
          {lastError}
        </p>
      ) : null}
      <button
        className="primary-button primary-button--compact"
        type="button"
        disabled={isSyncing}
        onClick={() => void handleRefresh()}
      >
        {isSyncing ? t("syncing") : t("syncNow")}
      </button>
    </section>
  );
}

export function ProfilePage({
  profile,
  onProfileChange,
  onNotice,
  onError,
  onConvertBacklogItem,
  backlogRevision,
  onLoggedOut,
  onRefetched,
}: Readonly<ProfilePageProps>) {
  const { locale, setLocale, setTheme, t, theme } = useAppPreferences();
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [isSaving, setIsSaving] = useState(false);
  const [openPanel, setOpenPanel] = useState<ProfilePanel | null>("settings");

  const languageOptions: ReadonlyArray<{ value: AppLocale; label: string }> = [
    { value: "fa", label: t("persian") },
    { value: "en", label: t("english") },
  ];
  const themeOptions: ReadonlyArray<{ value: ThemePreference; label: string }> = [
    { value: "system", label: t("system") },
    { value: "light", label: t("light") },
    { value: "dark", label: t("dark") },
  ];

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = loadProfileToken();
    const nextName = displayName.trim();
    if (!token || !nextName) return;
    setIsSaving(true);
    try {
      onProfileChange(await updateCurrentProfile(token, nextName));
      onNotice(t("profileSaved"));
    } catch {
      onError(t("connectionError"));
    } finally {
      setIsSaving(false);
    }
  }

  function togglePanel(panel: ProfilePanel) {
    setOpenPanel((current) => (current === panel ? null : panel));
  }

  return (
    <section className="profile-page" aria-labelledby="profile-title">
      <h2 className="visually-hidden" id="profile-title">{t("profile")}</h2>
      <form className="profile-form" onSubmit={(event) => void saveName(event)}>
        <label>{t("nameLabel")}<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} autoComplete="name" /></label>
        <button className="primary-button" type="submit" disabled={isSaving || !displayName.trim()}>{isSaving ? t("saving") : t("save")}</button>
      </form>

      <div className="profile-panels">
        <section className="profile-panel">
          <button className="profile-panel__toggle" type="button" aria-expanded={openPanel === "settings"} onClick={() => togglePanel("settings")}>
            <span>
              <strong>{t("settings")}</strong>
              <small>{t("settingsDescription")}</small>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5" /></svg>
          </button>
          {openPanel === "settings" ? (
            <div className="profile-panel__body profile-settings">
              <section>
                <h3>{t("language")}</h3>
                <div className="segmented-control" role="group" aria-label={t("language")}>
                  {languageOptions.map((option) => (
                    <button key={option.value} className={option.value === locale ? "is-selected" : undefined} type="button" aria-pressed={option.value === locale} onClick={() => setLocale(option.value)}>{option.label}</button>
                  ))}
                </div>
              </section>
              <section>
                <h3>{t("theme")}</h3>
                <div className="segmented-control" role="group" aria-label={t("theme")}>
                  {themeOptions.map((option) => (
                    <button key={option.value} className={option.value === theme ? "is-selected" : undefined} type="button" aria-pressed={option.value === theme} onClick={() => setTheme(option.value)}>{option.label}</button>
                  ))}
                </div>
              </section>
              <SyncRefreshPanel
                onNotice={onNotice}
                onError={onError}
                onRefetched={onRefetched}
              />
              <section aria-label={t("accountSection")}>
                <h3>{t("accountSection")}</h3>
                <p className="identity-form__hint">{t("accountLogoutHint")}</p>
                {onLoggedOut ? (
                  <LogoutButton
                    onLoggedOut={onLoggedOut}
                    onNotice={onNotice}
                    onError={onError}
                  />
                ) : null}
              </section>
            </div>
          ) : null}
        </section>

        <section className="profile-panel">
          <button className="profile-panel__toggle" type="button" aria-expanded={openPanel === "notifications"} onClick={() => togglePanel("notifications")}>
            <span>
              <strong>{t("notifications")}</strong>
              <small>{t("notificationsDescription")}</small>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5" /></svg>
          </button>
          {openPanel === "notifications" ? (
            <div className="profile-panel__body">
              <NotificationsPanel onNotice={onNotice} onError={onError} />
            </div>
          ) : null}
        </section>

        <section className="profile-panel">
          <button className="profile-panel__toggle" type="button" aria-expanded={openPanel === "backlog"} onClick={() => togglePanel("backlog")}>
            <span>
              <strong>{t("backlog")}</strong>
              <small>{t("backlogDescription")}</small>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5" /></svg>
          </button>
          {openPanel === "backlog" ? (
            <div className="profile-panel__body">
              <BacklogPanel revision={backlogRevision} onConvert={onConvertBacklogItem} onNotice={onNotice} onError={onError} />
            </div>
          ) : null}
        </section>

        <section className="profile-panel">
          <button className="profile-panel__toggle" type="button" aria-expanded={openPanel === "archive"} onClick={() => togglePanel("archive")}>
            <span>
              <strong>{t("archive")}</strong>
              <small>{t("archiveDescription")}</small>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5" /></svg>
          </button>
          {openPanel === "archive" ? (
            <div className="profile-panel__body">
              <ArchivePanel onNotice={onNotice} onError={onError} />
            </div>
          ) : null}
        </section>
      </div>
    </section>
  );
}

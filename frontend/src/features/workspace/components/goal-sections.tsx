"use client";

/* eslint-disable @next/next/no-img-element */

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { JalaliDatePicker } from "@/features/calendar/components/jalali-date-picker";
import { formatJalaliShort, daysUntil, todayIsoDay } from "@/features/calendar/lib/jalali";
import {
  completeGoal,
  createGoal,
  deleteGoal,
  deleteGoalImage,
  getGoals,
  reopenGoal,
  updateGoal,
  uploadGoalImage,
  type GoalInput,
} from "@/features/goals/api/goal-client";
import { useGoalImages } from "@/features/goals/lib/use-goal-images";
import { ProfileApiError } from "@/features/identity/api/profile-client";
import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { Goal, Habit, Task } from "@/features/identity/types";
import { ImageCropper } from "@/features/media/components/image-cropper";
import { UnsupportedImageError } from "@/features/media/image-file";
import {
  ReminderField,
  reminderValueFromRules,
  toReminderPayload,
  type ReminderFieldValue,
} from "@/features/notifications/components/reminder-field";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

interface GoalsSectionProps {
  tasks: Task[];
  habits: Habit[];
  todayOnly?: boolean;
  onError: (message?: string) => void;
  onNotice?: (message: string) => void;
}

/** The one form serves both a new goal and an existing one. */
interface GoalDraft {
  /** Absent while creating. */
  goal?: Goal;
  title: string;
  targetDate: string;
  link: string;
  /** Already cropped and ready to send, so saving does no image work. */
  cover: string | null;
  reminders: ReminderFieldValue;
}

const EMPTY_DRAFT: GoalDraft = {
  title: "",
  targetDate: "",
  link: "",
  cover: null,
  reminders: reminderValueFromRules(undefined, "goal"),
};

function draftOf(goal: Goal): GoalDraft {
  const [action] = goal.actions;
  return {
    goal,
    title: goal.title,
    targetDate: goal.target_date,
    link: action ? `${action.item_type}:${action.item_id}` : "",
    cover: null,
    reminders: reminderValueFromRules(goal.reminders, "goal"),
  };
}

/** Only blame the picked image when the image is what the upload rejected. */
function imageErrorKey(error: unknown): "networkError" | "goalImageError" | "goalImageSaveError" {
  if (error instanceof ProfileApiError && error.isNetworkFailure) return "networkError";
  if (error instanceof UnsupportedImageError) return "goalImageError";
  if (error instanceof ProfileApiError && error.status === 422) return "goalImageError";
  return "goalImageSaveError";
}

function GoalCard({
  goal,
  imageUrl,
  onEdit,
  onComplete,
  onReopen,
  onDelete,
  onPickImage,
  onRemoveImage,
}: Readonly<{
  goal: Goal;
  imageUrl?: string;
  onEdit: () => void;
  onComplete: () => void;
  onReopen: () => void;
  onDelete: () => void;
  onPickImage: (file: File) => void;
  onRemoveImage: () => void;
}>) {
  const { locale, t } = useAppPreferences();
  const remaining = daysUntil(goal.target_date);
  const countdown =
    remaining === 0 ? t("dueToday") : remaining > 0 ? t("daysLeft", { count: String(remaining) }) : t("overdueBy", { count: String(Math.abs(remaining)) });
  const isCompleted = goal.status === "completed";

  return (
    <li className={`goal-card ${isCompleted ? "goal-card--completed" : ""}`}>
      <div className="goal-card__media">
        {imageUrl ? <img src={imageUrl} alt="" /> : <span className="goal-card__placeholder" aria-hidden="true" />}
        <span className="goal-card__scrim" aria-hidden="true" />
        <div className="goal-card__text">
          <strong>{goal.title}</strong>
          <span>{formatJalaliShort(goal.target_date, locale)}</span>
          <small>{isCompleted ? t("completed") : countdown}</small>
        </div>
        <div className="goal-card__tools">
          <button className="goal-card__tool" type="button" onClick={onEdit} aria-label={t("editGoal")} title={t("editGoal")}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 19.5h4l9-9-4-4-9 9v4Z" />
              <path d="m14.5 5.5 4 4" />
            </svg>
          </button>
          <label className="goal-card__tool" title={goal.has_image ? t("changeGoalCover") : t("goalCover")}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
              <circle cx="9" cy="10" r="1.6" />
              <path d="m4.5 17 4.5-4 3.5 3 3-2.5 4 3.5" />
            </svg>
            <span className="visually-hidden">{goal.has_image ? t("changeGoalCover") : t("goalCover")}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onPickImage(file);
              }}
            />
          </label>
          {goal.has_image ? (
            <button className="goal-card__tool" type="button" onClick={onRemoveImage} aria-label={t("removeGoalCover")} title={t("removeGoalCover")}>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="m7 7 10 10M17 7 7 17" />
              </svg>
            </button>
          ) : null}
          <button
            className="goal-card__tool"
            type="button"
            onClick={isCompleted ? onReopen : onComplete}
            aria-label={isCompleted ? t("reopenGoal") : t("completeGoalAction")}
            title={isCompleted ? t("reopenGoal") : t("completeGoalAction")}
          >
            {isCompleted ? (
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 10a8 8 0 1 1 2.5 5.8" />
                <path d="M4 5v5h5" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 12.5 4 4L18 8" />
              </svg>
            )}
          </button>
          <button className="goal-card__tool goal-card__tool--danger" type="button" onClick={onDelete} aria-label={t("delete")} title={t("delete")}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 7h14M9.5 7V5.5h5V7M7 7l.8 12h8.4L17 7" />
            </svg>
          </button>
        </div>
      </div>
    </li>
  );
}

export function GoalsSection({ tasks, habits, todayOnly = false, onError, onNotice }: Readonly<GoalsSectionProps>) {
  const { t } = useAppPreferences();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingCover, setPendingCover] = useState<{ goalId: string | null; file: File } | null>(null);
  const imageUrls = useGoalImages(goals);
  const formRef = useRef<HTMLFormElement>(null);
  const editingGoalId = draft?.goal?.id;

  function editDraft(change: Partial<GoalDraft>) {
    setDraft((current) => (current ? { ...current, ...change } : current));
  }

  // The form sits above the grid, so editing a card further down would otherwise
  // look like nothing happened.
  useEffect(() => {
    if (editingGoalId) formRef.current?.scrollIntoView({ block: "center" });
  }, [editingGoalId]);

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try {
      setGoals(await getGoals(token, todayOnly));
    } catch {
      onError();
    }
  }, [onError, todayOnly]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = loadProfileToken();
    if (!token || !draft?.title.trim() || !draft.targetDate) return;
    const [type, id] = draft.link.split(":");
    const input: GoalInput = {
      title: draft.title.trim(),
      target_date: draft.targetDate,
      actions: type === "task" || type === "habit" ? [{ item_type: type, item_id: id }] : [],
      reminders: toReminderPayload(draft.reminders),
    };
    setIsSaving(true);
    try {
      const goal = draft.goal
        ? await updateGoal(token, draft.goal.id, input)
        : await createGoal(token, input);
      if (draft.cover) {
        try {
          await uploadGoalImage(token, goal.id, draft.cover);
        } catch (error) {
          onError(t(imageErrorKey(error)));
        }
      }
      onNotice?.(t(draft.goal ? "goalUpdated" : "goalSaved"));
      setDraft(null);
      await load();
    } catch {
      onError(t("goalSaveError"));
    } finally {
      setIsSaving(false);
    }
  }

  async function runGoalAction(action: (token: string) => Promise<unknown>, notice?: string) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      await action(token);
      if (notice) onNotice?.(notice);
      await load();
    } catch {
      onError(t("goalSaveError"));
    }
  }

  /** A cropped cover: for a saved goal it is uploaded, for a new one it waits. */
  async function applyCroppedCover(goalId: string | null, dataUrl: string) {
    setPendingCover(null);
    if (goalId === null) {
      editDraft({ cover: dataUrl });
      return;
    }
    const token = loadProfileToken();
    if (!token) return;
    try {
      await uploadGoalImage(token, goalId, dataUrl);
      onNotice?.(t("goalImageSaved"));
      await load();
    } catch (error) {
      onError(t(imageErrorKey(error)));
    }
  }

  const linkOptions = [
    ...tasks.map((task) => ({
      value: `task:${task.id}`,
      label: `${task.kind === "recurring" ? t("recurringTask") : t("tasks")}: ${task.title}`,
    })),
    ...habits.map((habit) => ({ value: `habit:${habit.id}`, label: `${t("habits")}: ${habit.title}` })),
  ];
  // An action linked earlier may not be among today's items; keep it selectable
  // so editing a goal never drops a link the user cannot even see.
  if (draft?.link && !linkOptions.some((option) => option.value === draft.link)) {
    linkOptions.unshift({ value: draft.link, label: t("linkedActionKept") });
  }

  return (
    <section className="goals-page" aria-labelledby="goals-title">
      <div className="page-actions">
        <h2 className="visually-hidden" id="goals-title">{t("goals")}</h2>
        <button
          className="primary-button primary-button--compact"
          type="button"
          onClick={() => setDraft((current) => (current ? null : { ...EMPTY_DRAFT }))}
        >
          {draft ? t("cancel") : t("newGoal")}
        </button>
      </div>
      {draft ? (
        <form className="goal-form" ref={formRef} onSubmit={(event) => void save(event)}>
          <h3 className="goal-form__title">{draft.goal ? t("editGoal") : t("newGoal")}</h3>
          <label>{t("goalTitle")}<input value={draft.title} onChange={(event) => editDraft({ title: event.target.value })} maxLength={160} autoFocus /></label>
          <JalaliDatePicker
            label={t("goalTargetDate")}
            value={draft.targetDate}
            onChange={(isoDay) => editDraft({ targetDate: isoDay })}
            minIsoDay={draft.goal && draft.goal.target_date < todayIsoDay() ? draft.goal.target_date : todayIsoDay()}
          />
          <label>{draft.goal?.has_image ? t("changeGoalCover") : t("goalCover")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) setPendingCover({ goalId: null, file });
              }}
            />
          </label>
          {draft.cover ? <img className="goal-form__preview" src={draft.cover} alt="" /> : null}
          <label>{t("noLinkedAction")}
            <select value={draft.link} onChange={(event) => editDraft({ link: event.target.value })}>
              <option value="">{t("noLinkedAction")}</option>
              {linkOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <ReminderField
            kind="goal"
            value={draft.reminders}
            onChange={(reminders) => editDraft({ reminders })}
            disabled={isSaving}
          />
          <button className="primary-button" type="submit" disabled={isSaving || !draft.title.trim() || !draft.targetDate}>
            {isSaving ? t("saving") : t("saveGoal")}
          </button>
        </form>
      ) : null}
      {goals.length ? (
        <ul className="goal-grid">
          {goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              imageUrl={imageUrls[goal.id]}
              onEdit={() => setDraft(draftOf(goal))}
              onComplete={() => void runGoalAction((token) => completeGoal(token, goal.id), t("goalCompleted"))}
              onReopen={() => void runGoalAction((token) => reopenGoal(token, goal.id), t("goalReopened"))}
              onDelete={() => void runGoalAction((token) => deleteGoal(token, goal.id), t("goalDeleted"))}
              onPickImage={(file) => setPendingCover({ goalId: goal.id, file })}
              onRemoveImage={() => void runGoalAction((token) => deleteGoalImage(token, goal.id))}
            />
          ))}
        </ul>
      ) : (
        <p className="workspace-empty">{t("emptyGoals")}</p>
      )}
      {pendingCover ? (
        <ImageCropper
          file={pendingCover.file}
          onCancel={() => setPendingCover(null)}
          onCropped={(dataUrl) => applyCroppedCover(pendingCover.goalId, dataUrl)}
          onUnreadable={() => {
            setPendingCover(null);
            onError(t("goalImageError"));
          }}
        />
      ) : null}
    </section>
  );
}

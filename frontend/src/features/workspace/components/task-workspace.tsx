"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { Habit, Label, Profile, Subtask, Task, TaskPriority } from "@/features/identity/types";
import { getHabits } from "@/features/habits/api/habit-client";
import {
  archiveTask,
  completeTask,
  createLabel,
  createSubtask,
  createTask,
  deleteSubtask,
  deleteTask,
  getLabels,
  getReviewTasks,
  getTodayTasks,
  planTaskToday,
  postponeTask,
  promoteSubtaskToTask,
  resolveReviewTask,
  rolloverTasks,
  uncompleteTask,
  undoDeleteTask,
  updateSubtask,
  updateTask,
} from "@/features/tasks/api/task-client";
import { PRIORITY_ORDER } from "@/features/tasks/lib/priority";
import { useTaskImages } from "@/features/tasks/lib/use-task-images";
import { ProfileApiError } from "@/features/identity/api/profile-client";
import { ReminderCard } from "@/features/notifications/components/reminder-card";
import {
  ReminderField,
  reminderValueFromRules,
  toReminderPayload,
  type ReminderFieldValue,
} from "@/features/notifications/components/reminder-field";
import { bootstrapNotifications } from "@/features/notifications/lib/bootstrap-notifications";
import { useDueReminders } from "@/features/notifications/lib/use-due-reminders";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { useConfirmDialog } from "@/features/ui/components/confirm-dialog";
import { JalaliDatePicker } from "@/features/calendar/components/jalali-date-picker";
import { formatJalaliDay, formatJalaliShort, todayIsoDay } from "@/features/calendar/lib/jalali";
import { addDaysIso } from "@/features/storage/lib/date-iso";
import { CalendarHistory } from "@/features/workspace/components/calendar-history";
import { GoalsSection } from "@/features/workspace/components/goal-sections";
import { HabitsPage } from "@/features/workspace/components/habits-page";
import { ProfilePage } from "@/features/workspace/components/profile-page";
import { TaskPhotoField } from "@/features/workspace/components/task-photo-field";
import { ToastStack, useToasts } from "@/features/workspace/components/toast-stack";
import { TodayPage } from "@/features/workspace/components/today-page";
import { WeekdayPicker } from "@/features/workspace/components/weekday-picker";

type WorkspaceView = "today" | "calendar" | "goals" | "habits" | "profile";

interface TaskDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  labelIds: string[];
  recurrenceSchedule: "daily" | "weekly" | null;
  recurrenceWeekdays: number[];
  /** Gregorian ISO day the task belongs to; recurring tasks start today. */
  day: string;
  dueTime: string;
  reminders: ReminderFieldValue;
}

function taskDraft(task: Task | undefined, day: string): TaskDraft {
  return {
    title: task?.title ?? "",
    description: task?.description ?? "",
    priority: task?.priority ?? "normal",
    labelIds: task?.labels.map((label) => label.id) ?? [],
    recurrenceSchedule: task?.recurrence_schedule ?? null,
    recurrenceWeekdays: task?.recurrence_weekdays ?? [],
    day: task?.occurrence_day ?? day,
    dueTime: task?.due_time?.slice(0, 5) ?? "",
    reminders: reminderValueFromRules(task?.reminders, "task"),
  };
}

function PriorityIcon({ priority }: Readonly<{ priority: TaskPriority }>) {
  if (priority === "frog") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.5 15c0-4.1 3.4-7.5 7.5-7.5s7.5 3.4 7.5 7.5c0 2.3-2.1 3.5-7.5 3.5S4.5 17.3 4.5 15Z" />
        <circle cx="9" cy="8" r="1.9" />
        <circle cx="15" cy="8" r="1.9" />
        <path d="M9.5 14.5c1.6 1.1 3.4 1.1 5 0" />
      </svg>
    );
  }
  if (priority === "important") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3.5c3 3.4 5.5 5.7 5.5 9.1A5.5 5.5 0 0 1 12 18a5.5 5.5 0 0 1-5.5-5.4c0-3.4 2.5-5.7 5.5-9.1Z" />
        <path d="M12 14.5c1-.9 1.6-1.7 1.6-2.6 0-1-.7-1.7-1.6-2.6-.9.9-1.6 1.6-1.6 2.6 0 .9.6 1.7 1.6 2.6Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 8.5v4l2.5 1.5" />
    </svg>
  );
}

function TomorrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3.5v3M16 3.5v3M4 10h16M12 14h4" />
    </svg>
  );
}

interface TaskRowProps {
  task: Task;
  isToday: boolean;
  isBusy: boolean;
  imageUrl?: string;
  onAction: (task: Task) => void;
  onUncheck: (task: Task) => void;
  onDetails: (task: Task) => void;
  onArchive: (task: Task) => void;
  onMoveTomorrow?: (task: Task) => void;
  onDelete: (task: Task) => void;
}

function TaskRow({ task, isToday, isBusy, imageUrl, onAction, onUncheck, onDetails, onArchive, onMoveTomorrow, onDelete }: Readonly<TaskRowProps>) {
  const { t } = useAppPreferences();
  const isCompleted = (task.occurrence_status ?? task.status) === "completed";
  const checkLabel = isCompleted ? t("uncheck") : isToday ? t("complete") : t("planToday");

  return (
    <li className={`task-row ${isCompleted ? "task-row--completed" : ""}`}>
      <button
        className={`task-check ${isCompleted ? "is-completed" : ""}`}
        type="button"
        onClick={() => (isCompleted ? onUncheck(task) : onAction(task))}
        disabled={isBusy}
        aria-label={checkLabel}
        aria-pressed={isCompleted}
      >
        {isCompleted ? "✓" : ""}
      </button>
      <button className="task-row__content" type="button" onClick={() => onDetails(task)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a token-protected data URL, not an optimizable asset */}
        {imageUrl ? <img className="task-row__photo" src={imageUrl} alt="" /> : null}
        <span className="task-row__text">
          <span className="task-row__title">{task.title}</span>
          <span className="task-row__meta">
            {task.due_time ? <span className="task-row__time">{task.due_time.slice(0, 5)}</span> : null}
            {task.recurrence_schedule ? <span className="task-row__repeat">{t(task.recurrence_schedule === "daily" ? "repeatDaily" : "repeatWeekly")}</span> : null}
            {task.labels.map((label) => (
              <span key={label.id} className="task-label" style={{ "--label-color": label.color } as React.CSSProperties}>
                {label.title}
              </span>
            ))}
          </span>
          {task.subtask_total_count > 0 ? (
            <span className="task-progress" aria-label={t("progress", { completed: String(task.subtask_completed_count), total: String(task.subtask_total_count) })}>
              <span className="task-progress__track"><span style={{ width: `${task.subtask_progress_percent}%` }} /></span>
              {t("progress", { completed: String(task.subtask_completed_count), total: String(task.subtask_total_count) })}
            </span>
          ) : null}
        </span>
      </button>
      <div className="task-row__actions">
        {isToday && !isCompleted && onMoveTomorrow ? (
          <button className="task-row__icon" type="button" onClick={() => onMoveTomorrow(task)} disabled={isBusy} aria-label={t("moveToTomorrow")} title={t("moveToTomorrow")}>
            <TomorrowIcon />
          </button>
        ) : null}
        <button className="task-row__icon" type="button" onClick={() => onDetails(task)} disabled={isBusy} aria-label={t("details")}>⋯</button>
        <button className="task-row__icon" type="button" onClick={() => onArchive(task)} disabled={isBusy} aria-label={t("archiveTask")} title={t("archiveTask")}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="5" width="16" height="4" rx="1.4" />
            <path d="M5.5 9v9.5h13V9M10 12.5h4" />
          </svg>
        </button>
        <button className="task-row__icon task-row__icon--danger" type="button" onClick={() => onDelete(task)} disabled={isBusy} aria-label={t("delete")}>×</button>
      </div>
    </li>
  );
}

interface TaskGroupsProps {
  tasks: Task[];
  isBusy: boolean;
  onComplete: (task: Task) => void;
  onUncheck: (task: Task) => void;
  onDetails: (task: Task) => void;
  onArchive: (task: Task) => void;
  onMoveTomorrow: (task: Task) => void;
  onDelete: (task: Task) => void;
}

/** Today is read frog first, then important, then the rest. */
function TaskGroups({ tasks, isBusy, onComplete, onUncheck, onDetails, onArchive, onMoveTomorrow, onDelete }: Readonly<TaskGroupsProps>) {
  const { t } = useAppPreferences();
  const imageUrls = useTaskImages(tasks);
  return (
    <div className="task-groups">
      {PRIORITY_ORDER.map((priority) => {
        const group = tasks.filter((task) => task.priority === priority);
        if (!group.length) return null;
        return (
          <section key={priority} className={`task-group task-group--${priority}`}>
            <h3 className="task-group__heading">
              <span className="task-group__icon"><PriorityIcon priority={priority} /></span>
              <span>{t(priority)}</span>
              <small>{group.length}</small>
            </h3>
            <ul className="task-list">
              {group.map((task) => (
                <TaskRow
                  key={task.occurrence_id ?? task.id}
                  task={task}
                  isToday
                  isBusy={isBusy}
                  imageUrl={imageUrls[task.id]}
                  onAction={onComplete}
                  onUncheck={onUncheck}
                  onDetails={onDetails}
                  onArchive={onArchive}
                  onMoveTomorrow={onMoveTomorrow}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

interface TaskDetailsSheetProps {
  task?: Task;
  /** A backlog item being turned into a real task. */
  backlogItem?: Task;
  today: string;
  labels: Label[];
  isBusy: boolean;
  onClose: () => void;
  onSave: (draft: TaskDraft, subtasks: string[]) => Promise<void>;
  onTaskChange: (task: Task) => void;
  onPromoteSubtask?: (task: Task, subtask: Subtask) => void;
  onMoveTomorrow?: (task: Task) => void;
  onLabelsChange: () => Promise<void>;
  onError: (message: string) => void;
}

function TaskDetailsSheet({ task, backlogItem, today, labels, isBusy, onClose, onSave, onTaskChange, onPromoteSubtask, onMoveTomorrow, onLabelsChange, onError }: Readonly<TaskDetailsSheetProps>) {
  const { locale, t } = useAppPreferences();
  const [draft, setDraft] = useState(() => taskDraft(task ?? backlogItem, today));
  const [newSubtask, setNewSubtask] = useState("");
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [newLabelTitle, setNewLabelTitle] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#7C5CFC");
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(Boolean(task));
  const isRecurring = draft.recurrenceSchedule !== null;
  const canMoveTomorrow =
    Boolean(task && onMoveTomorrow) &&
    (task?.occurrence_status ?? task?.status) !== "completed" &&
    (task?.occurrence_day ?? today) === today;

  function toggleLabel(labelId: string) {
    setDraft((current) => ({ ...current, labelIds: current.labelIds.includes(labelId) ? current.labelIds.filter((id) => id !== labelId) : [...current.labelIds, labelId] }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim()) return;
    await onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim() }, draftSubtasks);
  }

  async function handleAddLabel() {
    const token = loadProfileToken();
    if (!token || !newLabelTitle.trim()) return;
    const label = await createLabel(token, { title: newLabelTitle.trim(), color: newLabelColor });
    setDraft((current) => ({ ...current, labelIds: [...current.labelIds, label.id] }));
    setNewLabelTitle("");
    await onLabelsChange();
  }

  async function changeSubtask(subtask: Subtask, isCompleted: boolean) {
    const token = loadProfileToken();
    if (!token || !task) return;
    onTaskChange(await updateSubtask(token, task.id, subtask.id, { is_completed: isCompleted }));
  }

  async function addExistingSubtask() {
    const token = loadProfileToken();
    if (!token || !task || !newSubtask.trim()) return;
    onTaskChange(await createSubtask(token, task.id, newSubtask.trim()));
    setNewSubtask("");
  }

  async function removeExistingSubtask(subtask: Subtask) {
    const token = loadProfileToken();
    if (!token || !task) return;
    onTaskChange(await deleteSubtask(token, task.id, subtask.id));
  }

  return <div className="sheet-backdrop" role="presentation"><section className="task-sheet" role="dialog" aria-modal="true" aria-labelledby="task-sheet-title">
    <div className="task-sheet__header"><div><p>{backlogItem ? t("backlog") : t("today")}</p><h2 id="task-sheet-title">{task ? t("editTask") : t("newTask")}</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label={t("close")}>×</button></div>
    <form className={`task-details-form ${isAdvancedOpen ? "" : "task-details-form--compact"}`} onSubmit={(event) => void handleSave(event)}>
      <label>{t("addTaskPlaceholder")}<input value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} maxLength={160} autoFocus /></label>
      {!task ? <button className="task-advanced-toggle" type="button" aria-expanded={isAdvancedOpen} onClick={() => setIsAdvancedOpen((current) => !current)}><span>{t("moreDetails")}</span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5" /></svg></button> : null}
      {isAdvancedOpen ? <div className="task-advanced-fields">
      <label>{t("description")}<textarea value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} placeholder={t("descriptionPlaceholder")} maxLength={2000} /></label>
      {task ? <TaskPhotoField task={task} onTaskChange={onTaskChange} onError={onError} /> : null}
      {!task ? <fieldset><legend>{t("repeat")}</legend>
        <div className="segmented-control">
          <button type="button" className={!draft.recurrenceSchedule ? "is-selected" : undefined} onClick={() => setDraft((current) => ({ ...current, recurrenceSchedule: null, recurrenceWeekdays: [] }))}>{t("repeatOnce")}</button>
          <button type="button" className={draft.recurrenceSchedule === "daily" ? "is-selected" : undefined} onClick={() => setDraft((current) => ({ ...current, recurrenceSchedule: "daily", recurrenceWeekdays: [], day: today }))}>{t("repeatDaily")}</button>
          <button type="button" className={draft.recurrenceSchedule === "weekly" ? "is-selected" : undefined} onClick={() => setDraft((current) => ({ ...current, recurrenceSchedule: "weekly", day: today }))}>{t("repeatWeekly")}</button>
        </div>
        {draft.recurrenceSchedule === "weekly" ? <WeekdayPicker label={t("selectedDays")} value={draft.recurrenceWeekdays} onChange={(weekdays) => setDraft((current) => ({ ...current, recurrenceWeekdays: weekdays }))} /> : null}
        {isRecurring ? <p className="field-hint">{draft.recurrenceSchedule === "daily" ? t("dailyHint") : t("weeklyHint")}</p> : null}
      </fieldset> : null}
      <div className="schedule-row">
        {task ? <p className="field-hint">{`${t("taskDate")}: ${formatJalaliShort(draft.day, locale)}`}</p> : null}
        {!task && !isRecurring ? <JalaliDatePicker label={t("taskDate")} value={draft.day} onChange={(day) => setDraft((current) => ({ ...current, day }))} minIsoDay={today} /> : null}
        <label className="time-field">{t("taskTime")}<input type="time" value={draft.dueTime} onChange={(event) => setDraft((current) => ({ ...current, dueTime: event.target.value }))} /></label>
      </div>
      <ReminderField kind="task" value={draft.reminders} onChange={(reminders) => setDraft((current) => ({ ...current, reminders }))} disabled={isBusy} />
      <fieldset><legend>{t("priority")}</legend><div className="priority-options">{PRIORITY_ORDER.map((priority) => <button key={priority} type="button" className={draft.priority === priority ? "is-selected" : undefined} onClick={() => setDraft((current) => ({ ...current, priority }))}><PriorityIcon priority={priority} />{t(priority)}</button>)}</div></fieldset>
      <fieldset><legend>{t("labels")}</legend><div className="label-picker">{labels.map((label) => <button key={label.id} type="button" className={draft.labelIds.includes(label.id) ? "is-selected" : undefined} onClick={() => toggleLabel(label.id)}><span style={{ background: label.color }} />{label.title}</button>)}</div>
        <div className="inline-add-form"><input value={newLabelTitle} onChange={(event) => setNewLabelTitle(event.target.value)} placeholder={t("labelNamePlaceholder")} maxLength={48} /><input className="color-input" value={newLabelColor} onChange={(event) => setNewLabelColor(event.target.value)} aria-label={t("labelColor")} type="color" /><button type="button" onClick={() => void handleAddLabel()} disabled={!newLabelTitle.trim() || isBusy}>{t("addLabel")}</button></div>
      </fieldset>
      {isRecurring && !task ? null : (
        <fieldset>
          <legend>{t("subtasks")}</legend>
          {task ? (
            <>
              <ul className="subtask-list">
                {task.subtasks.map((subtask) => (
                  <li key={subtask.id}>
                    <button
                      className={`subtask-check ${subtask.completed_at ? "is-completed" : ""}`}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void changeSubtask(subtask, !subtask.completed_at)}
                    >
                      {subtask.completed_at ? "✓" : ""}
                    </button>
                    <span>{subtask.title}</span>
                    {onPromoteSubtask ? (
                      <button
                        className="text-button"
                        type="button"
                        disabled={isBusy}
                        onClick={() => onPromoteSubtask(task, subtask)}
                      >
                        {t("promoteSubtask")}
                      </button>
                    ) : null}
                    <button
                      className="text-button text-button--danger"
                      type="button"
                      disabled={isBusy}
                      onClick={() => void removeExistingSubtask(subtask)}
                      aria-label={t("delete")}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="inline-add-form">
                <input
                  value={newSubtask}
                  onChange={(event) => setNewSubtask(event.target.value)}
                  placeholder={t("subtaskPlaceholder")}
                  maxLength={160}
                />
                <button type="button" onClick={() => void addExistingSubtask()} disabled={!newSubtask.trim() || isBusy}>
                  {t("addSubtask")}
                </button>
              </div>
            </>
          ) : (
            <>
              <ul className="subtask-list">
                {draftSubtasks.map((title, index) => (
                  <li key={`${title}-${index}`}>
                    <span>{title}</span>
                    <button
                      className="text-button text-button--danger"
                      type="button"
                      onClick={() => setDraftSubtasks((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                      aria-label={t("delete")}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="inline-add-form">
                <input
                  value={newSubtask}
                  onChange={(event) => setNewSubtask(event.target.value)}
                  placeholder={t("subtaskPlaceholder")}
                  maxLength={160}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newSubtask.trim()) {
                      setDraftSubtasks((current) => [...current, newSubtask.trim()]);
                      setNewSubtask("");
                    }
                  }}
                  disabled={!newSubtask.trim()}
                >
                  {t("addSubtask")}
                </button>
              </div>
            </>
          )}
        </fieldset>
      )}
      </div> : null}
      {isAdvancedOpen && !isRecurring && draft.day && draft.day !== today ? <p className="field-hint field-hint--accent">{t("scheduledFor", { date: formatJalaliShort(draft.day, locale) })}</p> : null}
      <div className="task-sheet__footer">
        {canMoveTomorrow && task && onMoveTomorrow ? (
          <button className="secondary-button" type="button" disabled={isBusy} onClick={() => onMoveTomorrow(task)}>
            {t("moveToTomorrow")}
          </button>
        ) : null}
        <button className="secondary-button" type="button" onClick={onClose}>{t("cancel")}</button>
        <button className="primary-button" type="submit" disabled={isBusy || !draft.title.trim()}>{isBusy ? t("saving") : t("save")}</button>
      </div>
    </form>
  </section></div>;
}

export function TaskWorkspace({
  profile,
  onLoggedOut,
}: Readonly<{ profile: Profile; onLoggedOut?: () => void }>) {
  const { locale, t } = useAppPreferences();
  const [currentProfile, setCurrentProfile] = useState(profile);
  const [activeView, setActiveView] = useState<WorkspaceView>("today");
  const [todayTasks, setTodayTasks] = useState<Task[]>([]);
  const [reviewTasks, setReviewTasks] = useState<Task[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | undefined>();
  const [backlogItem, setBacklogItem] = useState<Task | undefined>();
  const [backlogRevision, setBacklogRevision] = useState(0);
  const [isNewDetailsOpen, setIsNewDetailsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { toasts, showToast, dismissToast } = useToasts();
  const { confirm, dialog: confirmDialog } = useConfirmDialog();
  const dueReminders = useDueReminders();
  const today = useMemo(() => todayIsoDay(), []);
  const dateLabel = useMemo(() => formatJalaliDay(today, locale), [locale, today]);

  const notify = useCallback((message: string) => showToast({ tone: "success", message }), [showToast]);
  const notifyError = useCallback((message: string) => showToast({ tone: "error", message, durationMs: 7000 }), [showToast]);
  const notifyTaskLoadError = useCallback(() => notifyError(t("taskLoadError")), [notifyError, t]);
  const notifyHabitError = useCallback(() => notifyError(t("habitLoadError")), [notifyError, t]);
  const notifyGoalError = useCallback((message?: string) => notifyError(message ?? t("goalSaveError")), [notifyError, t]);
  const notifyJournalError = useCallback((message?: string) => notifyError(message ?? t("journalSaveError")), [notifyError, t]);

  const refreshWorkspace = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) { setErrorMessage(t("taskLoadError")); setIsLoading(false); return; }
    setIsLoading(true); setErrorMessage(null);
    try {
      await rolloverTasks(token, today);
      const [nextTodayTasks, nextReviewTasks, nextLabels, nextHabits] = await Promise.all([getTodayTasks(token, today), getReviewTasks(token), getLabels(token), getHabits(token)]);
      setTodayTasks(nextTodayTasks); setReviewTasks(nextReviewTasks); setLabels(nextLabels); setHabits(nextHabits);
    } catch { setErrorMessage(t("taskLoadError")); } finally { setIsLoading(false); }
  }, [t, today]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshWorkspace(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshWorkspace]);

  useEffect(() => {
    const token = loadProfileToken();
    if (!token) return;
    const timer = window.setTimeout(() => {
      void bootstrapNotifications({ token, locale });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [locale]);

  async function runTaskAction(action: () => Promise<void>) { setIsMutating(true); try { await action(); } catch (error) { notifyError(error instanceof ProfileApiError && error.status === 401 ? t("connectionError") : t("taskLoadError")); } finally { setIsMutating(false); } }
  function replaceTask(updatedTask: Task) { setTodayTasks((current) => current.map((task) => task.id === updatedTask.id ? updatedTask : task)); setReviewTasks((current) => current.map((task) => task.id === updatedTask.id ? updatedTask : task)); setSelectedTask(updatedTask); }
  function removeTask(taskId: string) { setTodayTasks((current) => current.filter((task) => task.id !== taskId)); setReviewTasks((current) => current.filter((task) => task.id !== taskId)); }
  function closeSheet() { setSelectedTask(undefined); setBacklogItem(undefined); setIsNewDetailsOpen(false); }

  async function handleComplete(task: Task) { const token = loadProfileToken(); if (!token) return; await runTaskAction(async () => { await completeTask(token, task.id, today, task.occurrence_id); notify(t("taskCompletedToast")); await refreshWorkspace(); }); }
  async function handleUncheck(task: Task) { const token = loadProfileToken(); if (!token) return; await runTaskAction(async () => { await uncompleteTask(token, task.id, today, task.occurrence_id); notify(t("taskReopened")); await refreshWorkspace(); }); }
  async function handlePlanToday(task: Task) { const token = loadProfileToken(); if (!token) return; await runTaskAction(async () => { await planTaskToday(token, task.id, today, task.occurrence_id); await refreshWorkspace(); }); }
  async function handleResolveReview(task: Task, resolution: "not_completed" | "not_needed") { const token = loadProfileToken(); if (!token) return; await runTaskAction(async () => { await resolveReviewTask(token, task.id, resolution, task.occurrence_id); await refreshWorkspace(); }); }
  async function handleArchive(task: Task) {
    const token = loadProfileToken();
    if (!token) return;
    await runTaskAction(async () => {
      await archiveTask(token, task.id);
      removeTask(task.id);
      setSelectedTask(undefined);
      showToast({ tone: "info", message: t("taskArchived") });
    });
  }
  async function handleMoveTomorrow(task: Task) {
    const accepted = await confirm({
      title: t("moveToTomorrow"),
      description: t("moveToTomorrowConfirm"),
      confirmLabel: t("moveToTomorrow"),
    });
    if (!accepted) return;
    const token = loadProfileToken();
    if (!token) return;
    const tomorrow = addDaysIso(today, 1);
    await runTaskAction(async () => {
      await postponeTask(token, task.id, today, tomorrow, task.occurrence_id);
      removeTask(task.id);
      setSelectedTask(undefined);
      notify(t("taskMovedToTomorrow"));
    });
  }
  async function handlePromoteSubtask(task: Task, subtask: Subtask) {
    const accepted = await confirm({
      title: t("promoteSubtask"),
      description: t("promoteSubtaskConfirm"),
      confirmLabel: t("promoteSubtask"),
    });
    if (!accepted) return;
    const token = loadProfileToken();
    if (!token) return;
    await runTaskAction(async () => {
      await promoteSubtaskToTask(token, task.id, subtask.id, today);
      notify(t("subtaskPromoted"));
      closeSheet();
      await refreshWorkspace();
    });
  }
  async function handleDelete(task: Task) {
    const token = loadProfileToken();
    if (!token) return;
    await runTaskAction(async () => {
      await deleteTask(token, task.id);
      removeTask(task.id);
      setSelectedTask(undefined);
      showToast({ tone: "info", message: t("deleted"), durationMs: 5000, action: { label: t("undo"), onAction: () => void handleUndo(task.id) } });
    });
  }
  async function handleUndo(taskId: string) { const token = loadProfileToken(); if (!token) return; await runTaskAction(async () => { await undoDeleteTask(token, taskId); await refreshWorkspace(); }); }

  async function saveDetails(draft: TaskDraft, subtasks: string[]) {
    const token = loadProfileToken();
    if (!token) return;
    await runTaskAction(async () => {
      if (selectedTask) {
        replaceTask(await updateTask(token, selectedTask.id, {
          title: draft.title,
          description: draft.description || null,
          priority: draft.priority,
          label_ids: draft.labelIds,
          due_time: draft.dueTime || null,
          reminders: toReminderPayload(draft.reminders),
        }));
        closeSheet();
        return;
      }
      const isRecurring = draft.recurrenceSchedule !== null;
      const day = isRecurring ? today : draft.day || today;
      const task = await createTask(token, {
        title: draft.title,
        description: draft.description || null,
        priority: draft.priority,
        label_ids: draft.labelIds,
        subtasks: isRecurring ? [] : subtasks,
        placement: "today",
        day,
        recurrence_schedule: draft.recurrenceSchedule ?? undefined,
        recurrence_weekdays: draft.recurrenceWeekdays,
        due_time: draft.dueTime || null,
        reminders: toReminderPayload(draft.reminders),
      });
      if (backlogItem) {
        await deleteTask(token, backlogItem.id);
        setBacklogRevision((current) => current + 1);
      }
      if (day === today) {
        setTodayTasks((current) => [...current, task]);
        notify(t("taskCreatedToday"));
      } else {
        notify(t("taskCreatedOnDay", { date: formatJalaliShort(day, locale) }));
      }
      closeSheet();
    });
  }

  const isToday = activeView === "today";
  const isCalendar = activeView === "calendar";
  const isGoals = activeView === "goals";
  const isHabits = activeView === "habits";
  const isProfile = activeView === "profile";
  const openDetails = selectedTask !== undefined || backlogItem !== undefined || isNewDetailsOpen;
  const pageTitles: Record<WorkspaceView, { title: string; description: string }> = {
    today: { title: t("todayTitle"), description: dateLabel },
    habits: { title: t("habits"), description: t("habitsPageDescription") },
    goals: { title: t("goals"), description: t("goalsDescription") },
    calendar: { title: t("calendar"), description: t("calendarPageDescription") },
    profile: { title: t("profile"), description: t("profileDescription") },
  };
  const page = pageTitles[activeView];
  return <main className="workspace-shell"><header className="workspace-header"><div><p className="workspace-brand">{t("appName")}</p><h1>{page.title}</h1><p>{page.description}</p></div><button className={`profile-button ${isProfile ? "is-active" : ""}`} type="button" aria-label={t("profile")} aria-current={isProfile ? "page" : undefined} onClick={() => setActiveView("profile")}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.5" /><path d="M5.5 20c.6-4 3-6 6.5-6s5.9 2 6.5 6" /></svg></button></header>
    <nav className="workspace-bottom-nav" aria-label={t("appName")}>
      <button className={isToday ? "is-active" : undefined} type="button" aria-label={t("today")} aria-current={isToday ? "page" : undefined} onClick={() => setActiveView("today")}>
        <svg className="workspace-bottom-nav__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m4 11 8-7 8 7" /><path d="M6.5 9.5V20h11V9.5M9.5 20v-6h5v6" /></svg>
      </button>
      <button className={isHabits ? "is-active" : undefined} type="button" aria-label={t("habits")} aria-current={isHabits ? "page" : undefined} onClick={() => setActiveView("habits")}>
        <svg className="workspace-bottom-nav__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20c4.8-2.4 7-6 7-10.5C15.7 9.2 13.3 7.4 12 4c-1.3 3.4-3.7 5.2-7 5.5C5 14 7.2 17.6 12 20Z" /><path d="M12 20v-8M12 15l3-3M12 16l-2.5-2.5" /></svg>
      </button>
      <button className="workspace-bottom-nav__add" type="button" aria-label={t("add")} onClick={() => { setSelectedTask(undefined); setBacklogItem(undefined); setIsNewDetailsOpen(true); }}>
        <svg className="workspace-bottom-nav__fab-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 6v12M6 12h12" /></svg>
      </button>
      <button className={isGoals ? "is-active" : undefined} type="button" aria-label={t("goals")} aria-current={isGoals ? "page" : undefined} onClick={() => setActiveView("goals")}>
        <svg className="workspace-bottom-nav__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /><path d="m15 9 4-4M16.5 5H19v2.5" /></svg>
      </button>
      <button className={isCalendar ? "is-active" : undefined} type="button" aria-label={t("calendar")} aria-current={isCalendar ? "page" : undefined} onClick={() => setActiveView("calendar")}>
        <svg className="workspace-bottom-nav__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M8 3.5v4M16 3.5v4M4 10h16" /><path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01" /></svg>
      </button>
    </nav>
    {isToday && reviewTasks.length > 0 ? <section className="review-card" aria-labelledby="review-title"><h2 id="review-title">{t("reviewTitle")}</h2><p>{t("reviewDescription")}</p><ul className="review-list">{reviewTasks.map((task) => <li key={task.occurrence_id ?? task.id}><span>{task.title}</span><div className="review-actions"><button type="button" disabled={isMutating} onClick={() => void handlePlanToday(task)}>{t("planToday")}</button><button type="button" disabled={isMutating} onClick={() => void handleResolveReview(task, "not_completed")}>{t("notCompleted")}</button><button type="button" disabled={isMutating} onClick={() => void handleResolveReview(task, "not_needed")}>{t("notNeeded")}</button><button type="button" disabled={isMutating} onClick={() => void handleDelete(task)}>{t("delete")}</button></div></li>)}</ul></section> : null}
    {errorMessage ? <div className="workspace-error" role="alert"><span>{errorMessage}</span><button type="button" onClick={() => void refreshWorkspace()}>{t("retry")}</button></div> : null}
    {isCalendar ? <CalendarHistory onError={notifyTaskLoadError} />
      : isHabits ? <HabitsPage day={today} onError={notifyHabitError} />
      : isGoals ? <GoalsSection tasks={todayTasks} habits={habits} onError={notifyGoalError} onNotice={notify} />
      : isProfile ? <ProfilePage profile={currentProfile} onProfileChange={setCurrentProfile} onNotice={notify} onError={notifyError} backlogRevision={backlogRevision} onConvertBacklogItem={(item) => { setSelectedTask(undefined); setIsNewDetailsOpen(false); setBacklogItem(item); }} onLoggedOut={onLoggedOut} onRefetched={refreshWorkspace} />
      : <TodayPage day={today} isLoading={isLoading} tasks={todayTasks} onError={notifyHabitError} onJournalError={notifyJournalError} onNotice={notify}>
        <TaskGroups tasks={todayTasks} isBusy={isMutating} onComplete={handleComplete} onUncheck={handleUncheck} onDetails={setSelectedTask} onArchive={handleArchive} onMoveTomorrow={handleMoveTomorrow} onDelete={handleDelete} />
      </TodayPage>}
    <ToastStack toasts={toasts} onDismiss={dismissToast} />
    {dueReminders.active ? (
      <div className="reminder-card-stack">
        <ReminderCard
          reminder={dueReminders.active}
          isBusy={dueReminders.isBusy}
          onAcknowledge={(reminder) => void dueReminders.acknowledge(reminder)}
          onDisable={(reminder) => void dueReminders.disable(reminder)}
          onDismiss={(reminder) => dueReminders.dismiss(reminder.scheduled_id)}
        />
      </div>
    ) : null}
    {openDetails ? <TaskDetailsSheet key={selectedTask?.id ?? backlogItem?.id ?? "new"} task={selectedTask} backlogItem={backlogItem} today={today} labels={labels} isBusy={isMutating} onClose={closeSheet} onSave={saveDetails} onTaskChange={replaceTask} onPromoteSubtask={handlePromoteSubtask} onMoveTomorrow={handleMoveTomorrow} onLabelsChange={async () => { const token = loadProfileToken(); if (token) setLabels(await getLabels(token)); }} onError={notifyError} /> : null}
    {confirmDialog}
  </main>;
}

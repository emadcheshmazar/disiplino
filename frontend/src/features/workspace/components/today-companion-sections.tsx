"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { HabitSchedule, HabitToday } from "@/features/identity/types";
import { createHabit, getTodayHabits, recordHabit } from "@/features/habits/api/habit-client";
import {
  ReminderField,
  reminderValueFromRules,
  toReminderPayload,
  type ReminderFieldValue,
} from "@/features/notifications/components/reminder-field";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { HabitManager } from "@/features/workspace/components/habit-manager";
import { WeekdayPicker } from "@/features/workspace/components/weekday-picker";

/** Shared day checklist so Today and the Habits page log habits the same way. */
export function useTodayHabits(day: string, onError: () => void) {
  const [habits, setHabits] = useState<HabitToday[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try { setHabits(await getTodayHabits(token, day)); } catch { onError(); }
  }, [day, onError]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const toggle = useCallback(async (habit: HabitToday) => {
    const token = loadProfileToken();
    if (!token) return;
    const value = values[habit.id] ?? habit.value ?? "";
    try {
      const next = await recordHabit(token, habit.id, { day, is_completed: !habit.is_completed, value: habit.minimum_value ? value : undefined });
      setHabits((current) => current.map((item) => (item.id === next.id ? next : item)));
    } catch { onError(); }
  }, [day, onError, values]);

  const saveValue = useCallback(async (habit: HabitToday) => {
    const token = loadProfileToken();
    if (!token) return;
    const value = values[habit.id] ?? "";
    if (!value) return;
    try {
      const next = await recordHabit(token, habit.id, { day, is_completed: true, value });
      setHabits((current) => current.map((item) => (item.id === next.id ? next : item)));
    } catch { onError(); }
  }, [day, onError, values]);

  return { habits, values, setValues, load, toggle, saveValue };
}

interface HabitChecklistProps {
  habits: HabitToday[];
  values: Record<string, string>;
  onValueChange: (habitId: string, value: string) => void;
  onToggle: (habit: HabitToday) => void;
  onSaveValue: (habit: HabitToday) => void;
}

function completionPercent(value: string | null | undefined, minimum: string | null): number {
  const target = Number(minimum);
  const current = Number(value);
  if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(current) || current <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

export function HabitChecklist({ habits, values, onValueChange, onToggle, onSaveValue }: Readonly<HabitChecklistProps>) {
  const { t } = useAppPreferences();
  return (
    <ul className="habit-list">
      {habits.map((habit) => {
        const isMeasured = Boolean(habit.minimum_value);
        const draftValue = values[habit.id] ?? habit.value ?? "";
        const percent = isMeasured ? completionPercent(draftValue, habit.minimum_value) : habit.is_completed ? 100 : 0;
        return (
          <li key={habit.id} className={isMeasured ? "habit-list__item--measured" : undefined}>
            <button
              className={`task-check ${habit.is_completed ? "is-completed" : ""}`}
              type="button"
              onClick={() => onToggle(habit)}
              disabled={isMeasured}
              aria-pressed={habit.is_completed}
              aria-label={habit.is_completed ? t("uncheck") : t("complete")}
            >
              {habit.is_completed ? "✓" : ""}
            </button>
            <div className="habit-list__content">
              <strong>{habit.title}</strong>
              <span>{t("streak", { count: String(habit.streak) })}</span>
              {isMeasured ? (
                <div className="habit-progress">
                  <span className="habit-progress__track">
                    <span className={`habit-progress__fill ${habit.is_completed ? "is-complete" : ""}`} style={{ width: `${percent}%` }} />
                  </span>
                  <span className="habit-progress__label">
                    {t("habitProgress", {
                      percent: String(percent),
                      value: draftValue === "" ? "0" : String(draftValue),
                      minimum: String(habit.minimum_value),
                      unit: habit.unit ?? "",
                    })}
                  </span>
                </div>
              ) : null}
            </div>
            {isMeasured ? (
              <div className="habit-value">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={values[habit.id] ?? habit.value ?? ""}
                  onChange={(event) => onValueChange(habit.id, event.target.value)}
                  placeholder={t("value")}
                  aria-label={t("value")}
                />
                <button type="button" onClick={() => onSaveValue(habit)}>{t("submitValue")}</button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function HabitSection({ day, onError }: Readonly<{ day: string; onError: () => void }>) {
  const { t } = useAppPreferences();
  const { habits, values, setValues, load, toggle, saveValue } = useTodayHabits(day, onError);
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState<HabitSchedule>("daily");
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [minimum, setMinimum] = useState("");
  const [unit, setUnit] = useState("");
  const [reminders, setReminders] = useState<ReminderFieldValue>(() => reminderValueFromRules(undefined, "habit"));
  const [isManaging, setIsManaging] = useState(false);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = loadProfileToken();
    if (!token || !title.trim()) return;
    try {
      await createHabit(token, {
        title: title.trim(),
        schedule,
        weekdays: schedule === "weekly" ? selectedDays : [],
        minimum_value: minimum || undefined,
        unit: unit || undefined,
        reminders: toReminderPayload(reminders),
      });
      setTitle("");
      setMinimum("");
      setUnit("");
      setSelectedDays([]);
      setReminders(reminderValueFromRules(undefined, "habit"));
      setIsCreating(false);
      await load();
    } catch { onError(); }
  }

  return <section className="habits-page" aria-labelledby="habits-title">
    <h2 className="visually-hidden" id="habits-title">{t("habits")}</h2>
    <div className="page-actions"><button className="secondary-button primary-button--compact" type="button" onClick={() => setIsManaging((current) => !current)}>{t("manageHabits")}</button><button className="primary-button primary-button--compact" type="button" onClick={() => setIsCreating((current) => !current)}>{t("addHabit")}</button></div>
    {isCreating ? (
      <form className="habit-form" onSubmit={(event) => void create(event)}>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t("habitPlaceholder")} maxLength={120} autoFocus />
        <div className="segmented-control">
          <button type="button" className={schedule === "daily" ? "is-selected" : undefined} onClick={() => setSchedule("daily")}>{t("daily")}</button>
          <button type="button" className={schedule === "weekly" ? "is-selected" : undefined} onClick={() => setSchedule("weekly")}>{t("selectedDays")}</button>
        </div>
        {schedule === "weekly" ? <WeekdayPicker label={t("selectedDays")} value={selectedDays} onChange={setSelectedDays} /> : null}
        <div className="measurement-inputs">
          <input type="number" min="0" step="0.1" value={minimum} onChange={(event) => setMinimum(event.target.value)} placeholder={t("minimum")} />
          <input value={unit} onChange={(event) => setUnit(event.target.value)} placeholder={t("unit")} maxLength={24} />
        </div>
        <ReminderField kind="habit" value={reminders} onChange={setReminders} />
        <button className="secondary-button" type="submit" disabled={!title.trim() || (schedule === "weekly" && selectedDays.length === 0)}>{t("saveHabit")}</button>
      </form>
    ) : null}
    {habits.length ? <HabitChecklist habits={habits} values={values} onValueChange={(habitId, value) => setValues((current) => ({ ...current, [habitId]: value }))} onToggle={(habit) => void toggle(habit)} onSaveValue={(habit) => void saveValue(habit)} /> : <p className="workspace-empty">{t("noHabitsToday")}</p>}
    {isManaging ? <HabitManager day={day} onChanged={() => void load()} onClose={() => setIsManaging(false)} onError={onError} /> : null}
  </section>;
}


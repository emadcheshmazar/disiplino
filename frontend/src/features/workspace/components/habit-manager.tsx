"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { Habit, HabitHeatmap, HabitSchedule } from "@/features/identity/types";
import {
  archiveHabit,
  getHabitHeatmap,
  getHabits,
  updateHabit,
} from "@/features/habits/api/habit-client";
import {
  ReminderField,
  reminderValueFromRules,
  toReminderPayload,
  type ReminderFieldValue,
} from "@/features/notifications/components/reminder-field";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { WeekdayPicker } from "@/features/workspace/components/weekday-picker";

interface HabitManagerProps {
  day: string;
  onChanged: () => void;
  onClose: () => void;
  onError: () => void;
}

export function HabitManager({ day, onChanged, onClose, onError }: Readonly<HabitManagerProps>) {
  const { t } = useAppPreferences();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [heatmap, setHeatmap] = useState<HabitHeatmap | null>(null);
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState<HabitSchedule>("daily");
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [minimum, setMinimum] = useState("");
  const [unit, setUnit] = useState("");
  const [reminders, setReminders] = useState<ReminderFieldValue>(() => reminderValueFromRules(undefined, "habit"));

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try {
      setHabits(await getHabits(token));
    } catch {
      onError();
    }
  }, [onError]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function beginEditing(habit: Habit) {
    const token = loadProfileToken();
    if (!token) return;
    setEditingHabit(habit);
    setTitle(habit.title);
    setSchedule(habit.schedule);
    setSelectedDays(habit.weekdays);
    setMinimum(habit.minimum_value ?? "");
    setUnit(habit.unit ?? "");
    setReminders(reminderValueFromRules(habit.reminders, "habit"));
    try {
      setHeatmap(await getHabitHeatmap(token, habit.id, day));
    } catch {
      onError();
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = loadProfileToken();
    if (!token || !editingHabit || !title.trim()) return;
    try {
      await updateHabit(token, editingHabit.id, {
        title: title.trim(),
        schedule,
        weekdays: schedule === "weekly" ? selectedDays : [],
        minimum_value: minimum || null,
        unit: minimum ? unit || null : null,
        reminders: toReminderPayload(reminders),
      });
      setEditingHabit(null);
      setHeatmap(null);
      await load();
      onChanged();
    } catch {
      onError();
    }
  }

  async function archive(habitId: string) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      await archiveHabit(token, habitId);
      if (editingHabit?.id === habitId) {
        setEditingHabit(null);
        setHeatmap(null);
      }
      await load();
      onChanged();
    } catch {
      onError();
    }
  }

  return (
    <section className="habit-manager" aria-labelledby="habit-manager-title">
      <div className="workspace-card__heading">
        <h3 id="habit-manager-title">{t("manageHabits")}</h3>
        <button className="text-button" type="button" onClick={onClose}>{t("close")}</button>
      </div>
      {habits.length ? (
        <ul className="habit-manager__list">
          {habits.map((habit) => (
            <li key={habit.id}>
              <strong>{habit.title}</strong>
              <div>
                <button type="button" onClick={() => void beginEditing(habit)}>{t("editHabit")}</button>
                <button type="button" onClick={() => void archive(habit.id)}>{t("archiveHabit")}</button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="empty-copy">{t("noHabits")}</p>}
      {editingHabit ? (
        <form className="habit-form habit-manager__form" onSubmit={(event) => void save(event)}>
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} aria-label={t("habitName")} />
          <div className="segmented-control">
            <button type="button" className={schedule === "daily" ? "is-selected" : undefined} onClick={() => setSchedule("daily")}>{t("daily")}</button>
            <button type="button" className={schedule === "weekly" ? "is-selected" : undefined} onClick={() => setSchedule("weekly")}>{t("selectedDays")}</button>
          </div>
          {schedule === "weekly" ? (
            <WeekdayPicker label={t("selectedDays")} value={selectedDays} onChange={setSelectedDays} />
          ) : null}
          <div className="measurement-inputs">
            <input type="number" min="0" step="0.1" value={minimum} onChange={(event) => setMinimum(event.target.value)} placeholder={t("minimum")} />
            <input value={unit} onChange={(event) => setUnit(event.target.value)} placeholder={t("unit")} maxLength={24} />
          </div>
          <ReminderField kind="habit" value={reminders} onChange={setReminders} />
          <button className="secondary-button" type="submit" disabled={!title.trim() || (schedule === "weekly" && selectedDays.length === 0)}>{t("save")}</button>
        </form>
      ) : null}
      {heatmap ? (
        <div className="habit-heatmap" aria-label={t("heatmap")}>
          <h4>{t("heatmap")}</h4>
          <div>{heatmap.days.map((item) => <span key={item.day} className={item.is_completed ? "is-completed" : item.is_scheduled ? "is-scheduled" : undefined} title={item.day} />)}</div>
        </div>
      ) : null}
    </section>
  );
}

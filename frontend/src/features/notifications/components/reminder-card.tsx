"use client";

import type { DueReminder } from "@/features/identity/types";
import { useAppPreferences, type TranslationKey } from "@/features/preferences/preferences-provider";

interface ReminderCardProps {
  reminder: DueReminder;
  isBusy?: boolean;
  onAcknowledge: (reminder: DueReminder) => void;
  onDisable: (reminder: DueReminder) => void;
  onDismiss?: (reminder: DueReminder) => void;
}

const KIND_KEYS: Record<DueReminder["item_type"], TranslationKey> = {
  task: "reminderKindTask",
  habit: "reminderKindHabit",
  goal: "reminderKindGoal",
};

export function ReminderCard({
  reminder,
  isBusy = false,
  onAcknowledge,
  onDisable,
  onDismiss,
}: Readonly<ReminderCardProps>) {
  const { t } = useAppPreferences();

  return (
    <article className="reminder-card" role="alertdialog" aria-labelledby={`reminder-${reminder.scheduled_id}-title`}>
      <div className="reminder-card__text">
        <p className="reminder-card__kind">{t(KIND_KEYS[reminder.item_type])}</p>
        <h2 id={`reminder-${reminder.scheduled_id}-title`}>{reminder.title}</h2>
      </div>
      <div className="reminder-card__actions">
        <button
          className="primary-button primary-button--compact"
          type="button"
          disabled={isBusy}
          onClick={() => onAcknowledge(reminder)}
        >
          {t("reminderAcknowledge")}
        </button>
        <button
          className="secondary-button"
          type="button"
          disabled={isBusy}
          onClick={() => onDisable(reminder)}
        >
          {t("reminderDisable")}
        </button>
        {onDismiss ? (
          <button className="text-button" type="button" disabled={isBusy} onClick={() => onDismiss(reminder)}>
            {t("close")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

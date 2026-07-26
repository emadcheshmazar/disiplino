"use client";

import type { ReminderRule, ReminderSettingsPayload } from "@/features/identity/types";
import {
  MAX_REMINDER_OFFSETS,
  defaultOffsets,
  suggestedOffsets,
  type ReminderItemKind,
} from "@/features/notifications/lib/reminder-offsets";
import { useAppPreferences, type TranslationKey } from "@/features/preferences/preferences-provider";

export interface ReminderFieldValue {
  enabled: boolean;
  /** Offsets the user wants running; these are what the API receives. */
  offsetsMinutes: number[];
  /** Rules silenced from a notification — shown muted until re-selected or dropped on save. */
  silencedOffsets: number[];
}

interface ReminderFieldProps {
  kind: ReminderItemKind;
  value: ReminderFieldValue;
  onChange: (value: ReminderFieldValue) => void;
  disabled?: boolean;
}

const OFFSET_LABEL_KEYS: Record<number, TranslationKey> = {
  0: "reminderOffsetAtTime",
  5: "reminderOffset5m",
  10: "reminderOffset10m",
  15: "reminderOffset15m",
  30: "reminderOffset30m",
  60: "reminderOffset1h",
  120: "reminderOffset2h",
  180: "reminderOffset3h",
  360: "reminderOffset6h",
  720: "reminderOffset12h",
  1440: "reminderOffset1d",
  4320: "reminderOffset3d",
  10080: "reminderOffset1w",
  20160: "reminderOffset2w",
  43200: "reminderOffset1mo",
  86400: "reminderOffset2mo",
  129600: "reminderOffset3mo",
};

export function reminderValueFromRules(rules: ReminderRule[] | undefined, kind: ReminderItemKind): ReminderFieldValue {
  if (!rules?.length) {
    return {
      enabled: true,
      offsetsMinutes: defaultOffsets(kind),
      silencedOffsets: [],
    };
  }
  const enabledOffsets = rules.filter((rule) => rule.is_enabled).map((rule) => rule.offset_minutes);
  const silencedOffsets = rules.filter((rule) => !rule.is_enabled).map((rule) => rule.offset_minutes);
  // Item-level mute keeps every offset selected but turns the switch off.
  if (enabledOffsets.length === 0) {
    return {
      enabled: false,
      offsetsMinutes: rules.map((rule) => rule.offset_minutes),
      silencedOffsets: [],
    };
  }
  return {
    enabled: true,
    offsetsMinutes: enabledOffsets,
    silencedOffsets,
  };
}

export function toReminderPayload(value: ReminderFieldValue): ReminderSettingsPayload {
  return {
    enabled: value.enabled,
    offsets_minutes: value.offsetsMinutes,
  };
}

export function ReminderField({ kind, value, onChange, disabled = false }: Readonly<ReminderFieldProps>) {
  const { t } = useAppPreferences();
  const options = suggestedOffsets(kind);
  const activeCount = value.offsetsMinutes.filter((offset) => !value.silencedOffsets.includes(offset)).length;

  function toggleOffset(offset: number) {
    const isSilenced = value.silencedOffsets.includes(offset);
    const isPresent = value.offsetsMinutes.includes(offset);

    if (isSilenced) {
      if (value.offsetsMinutes.length >= MAX_REMINDER_OFFSETS) {
        return;
      }
      onChange({
        ...value,
        enabled: true,
        offsetsMinutes: [...value.offsetsMinutes, offset].sort((left, right) => left - right),
        silencedOffsets: value.silencedOffsets.filter((item) => item !== offset),
      });
      return;
    }

    if (isPresent) {
      onChange({
        ...value,
        offsetsMinutes: value.offsetsMinutes.filter((item) => item !== offset),
        silencedOffsets: value.silencedOffsets.filter((item) => item !== offset),
      });
      return;
    }

    if (value.offsetsMinutes.length >= MAX_REMINDER_OFFSETS) {
      return;
    }

    onChange({
      ...value,
      enabled: true,
      offsetsMinutes: [...value.offsetsMinutes, offset].sort((left, right) => left - right),
    });
  }

  return (
    <fieldset className="reminder-field" disabled={disabled}>
      <legend>{t("reminders")}</legend>
      <label className="reminder-field__switch">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(event) => onChange({ ...value, enabled: event.target.checked })}
        />
        <span>{t("remindersEnabled")}</span>
      </label>
      {value.enabled ? (
        <>
          <div className="reminder-chips" role="group" aria-label={t("reminderOffsets")}>
            {options.map((offset) => {
              const isSilenced = value.silencedOffsets.includes(offset);
              const isSelected = value.offsetsMinutes.includes(offset) && !isSilenced;
              const labelKey = OFFSET_LABEL_KEYS[offset];
              const label = labelKey ? t(labelKey) : String(offset);
              const atCap = !isSelected && !isSilenced && value.offsetsMinutes.length >= MAX_REMINDER_OFFSETS;
              return (
                <button
                  key={offset}
                  type="button"
                  className={isSelected ? "is-selected" : isSilenced ? "is-silenced" : undefined}
                  aria-pressed={isSelected || isSilenced}
                  disabled={atCap}
                  onClick={() => toggleOffset(offset)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="field-hint">
            {t("reminderOffsetHint", { count: String(activeCount), max: String(MAX_REMINDER_OFFSETS) })}
          </p>
        </>
      ) : null}
    </fieldset>
  );
}

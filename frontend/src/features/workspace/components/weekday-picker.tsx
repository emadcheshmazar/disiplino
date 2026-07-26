"use client";

import { WEEKDAY_OPTIONS } from "@/features/calendar/lib/jalali";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

interface WeekdayPickerProps {
  /** Selected weekdays as the API indexes them, where 0 is Monday. */
  value: number[];
  onChange: (weekdays: number[]) => void;
  label: string;
}

/** Weekdays in Jalali reading order, starting on Saturday. */
export function WeekdayPicker({ value, onChange, label }: Readonly<WeekdayPickerProps>) {
  const { locale } = useAppPreferences();
  return (
    <div className="weekday-picker" role="group" aria-label={label}>
      {WEEKDAY_OPTIONS.map((weekday) => (
        <button
          key={weekday.index}
          type="button"
          className={value.includes(weekday.index) ? "is-selected" : undefined}
          aria-pressed={value.includes(weekday.index)}
          onClick={() =>
            onChange(
              value.includes(weekday.index)
                ? value.filter((item) => item !== weekday.index)
                : [...value, weekday.index],
            )
          }
        >
          {locale === "fa" ? weekday.fa : weekday.en}
        </button>
      ))}
    </div>
  );
}

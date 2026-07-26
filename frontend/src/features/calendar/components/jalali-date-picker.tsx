"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  currentJalaliMonth,
  formatJalaliShort,
  formatNumber,
  jalaliLeadingBlankCount,
  jalaliMonthDays,
  jalaliMonthLabel,
  jalaliMonthOf,
  jalaliWeekdayNames,
  shiftJalaliMonth,
  todayIsoDay,
} from "@/features/calendar/lib/jalali";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

interface JalaliDatePickerProps {
  /** Gregorian ISO day the API speaks, or an empty string when nothing is chosen. */
  value: string;
  onChange: (isoDay: string) => void;
  label: string;
  /** Days before this ISO day cannot be chosen. */
  minIsoDay?: string;
  isClearable?: boolean;
}

export function JalaliDatePicker({ value, onChange, label, minIsoDay, isClearable = false }: Readonly<JalaliDatePickerProps>) {
  const { locale, t } = useAppPreferences();
  const [isOpen, setIsOpen] = useState(false);
  const [month, setMonth] = useState(() => (value ? jalaliMonthOf(value) : currentJalaliMonth()));
  const containerRef = useRef<HTMLDivElement>(null);

  const days = useMemo(() => jalaliMonthDays(month), [month]);
  const leadingBlanks = useMemo(() => jalaliLeadingBlankCount(month), [month]);
  const weekdayNames = jalaliWeekdayNames(locale);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  function select(isoDay: string) {
    onChange(isoDay);
    setIsOpen(false);
  }

  return (
    <div className="date-picker" ref={containerRef}>
      <span className="date-picker__label">{label}</span>
      <div className="date-picker__controls">
        <button
          className="date-picker__trigger"
          type="button"
          aria-expanded={isOpen}
          onClick={() => {
            setMonth(value ? jalaliMonthOf(value) : currentJalaliMonth());
            setIsOpen((current) => !current);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
            <path d="M8 3.5v4M16 3.5v4M4 10h16" />
          </svg>
          <span>{value ? formatJalaliShort(value, locale) : t("pickDate")}</span>
        </button>
        {isClearable && value ? (
          <button className="date-picker__clear" type="button" onClick={() => onChange("")} aria-label={t("clearDate")}>
            ×
          </button>
        ) : null}
      </div>
      {isOpen ? (
        <div className="date-picker__panel" role="dialog" aria-label={label}>
          <div className="date-picker__header">
            <button type="button" className="icon-button" aria-label={t("previousMonth")} onClick={() => setMonth((current) => shiftJalaliMonth(current, -1))}>‹</button>
            <strong>{jalaliMonthLabel(month, locale)}</strong>
            <button type="button" className="icon-button" aria-label={t("nextMonth")} onClick={() => setMonth((current) => shiftJalaliMonth(current, 1))}>›</button>
          </div>
          <div className="date-picker__weekdays" aria-hidden="true">
            {weekdayNames.map((name, index) => <span key={`${name}-${index}`}>{name}</span>)}
          </div>
          <div className="date-picker__grid">
            {Array.from({ length: leadingBlanks }).map((_, index) => <span key={`empty-${index}`} />)}
            {days.map((day) => (
              <button
                key={day.isoDay}
                type="button"
                className={`date-picker__day ${day.isoDay === value ? "is-selected" : ""} ${day.isToday ? "is-today" : ""}`}
                disabled={minIsoDay !== undefined && day.isoDay < minIsoDay}
                onClick={() => select(day.isoDay)}
              >
                {formatNumber(day.dayOfMonth, locale)}
              </button>
            ))}
          </div>
          <button className="date-picker__today" type="button" onClick={() => select(todayIsoDay())}>{t("today")}</button>
        </div>
      ) : null}
    </div>
  );
}

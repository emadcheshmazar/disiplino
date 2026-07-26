import { jalaaliMonthLength, toGregorian, toJalaali } from "jalaali-js";

import type { AppLocale } from "@/features/preferences/preferences-provider";

export interface JalaliMonth {
  year: number;
  month: number;
}

export interface JalaliMonthDay {
  /** Gregorian ISO day the API speaks, for example 2026-07-25. */
  isoDay: string;
  dayOfMonth: number;
  isToday: boolean;
}

const MONTH_NAMES: Record<AppLocale, readonly string[]> = {
  fa: [
    "فروردین",
    "اردیبهشت",
    "خرداد",
    "تیر",
    "مرداد",
    "شهریور",
    "مهر",
    "آبان",
    "آذر",
    "دی",
    "بهمن",
    "اسفند",
  ],
  en: [
    "Farvardin",
    "Ordibehesht",
    "Khordad",
    "Tir",
    "Mordad",
    "Shahrivar",
    "Mehr",
    "Aban",
    "Azar",
    "Dey",
    "Bahman",
    "Esfand",
  ],
};

/** The Jalali week starts on Saturday. */
const WEEKDAY_NAMES: Record<AppLocale, readonly string[]> = {
  fa: ["ش", "ی", "د", "س", "چ", "پ", "ج"],
  en: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"],
};

/**
 * Weekdays in Jalali reading order, carrying the index the API speaks
 * (0 = Monday, like Python's `date.weekday()`).
 */
export const WEEKDAY_OPTIONS: ReadonlyArray<{ index: number; fa: string; en: string }> = [
  { index: 5, fa: "شنبه", en: "Sat" },
  { index: 6, fa: "یکشنبه", en: "Sun" },
  { index: 0, fa: "دوشنبه", en: "Mon" },
  { index: 1, fa: "سه‌شنبه", en: "Tue" },
  { index: 2, fa: "چهارشنبه", en: "Wed" },
  { index: 3, fa: "پنجشنبه", en: "Thu" },
  { index: 4, fa: "جمعه", en: "Fri" },
];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function toIsoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromIsoDay(isoDay: string): Date {
  const [year, month, day] = isoDay.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function currentJalaliMonth(): JalaliMonth {
  const { jy, jm } = toJalaali(new Date());
  return { year: jy, month: jm };
}

export function jalaliMonthOf(isoDay: string): JalaliMonth {
  const { jy, jm } = toJalaali(fromIsoDay(isoDay));
  return { year: jy, month: jm };
}

export function shiftJalaliMonth(month: JalaliMonth, offset: number): JalaliMonth {
  const zeroBased = month.year * 12 + (month.month - 1) + offset;
  return { year: Math.floor(zeroBased / 12), month: (zeroBased % 12) + 1 };
}

export function jalaliMonthDays(month: JalaliMonth): JalaliMonthDay[] {
  const today = toIsoDay(new Date());
  const length = jalaaliMonthLength(month.year, month.month);
  return Array.from({ length }, (_, index) => {
    const { gy, gm, gd } = toGregorian(month.year, month.month, index + 1);
    const isoDay = `${gy}-${pad(gm)}-${pad(gd)}`;
    return { isoDay, dayOfMonth: index + 1, isToday: isoDay === today };
  });
}

/** Empty cells before the first day so the grid keeps Saturday as its first column. */
export function jalaliLeadingBlankCount(month: JalaliMonth): number {
  const { gy, gm, gd } = toGregorian(month.year, month.month, 1);
  return (new Date(gy, gm - 1, gd).getDay() + 1) % 7;
}

export function jalaliMonthLabel(month: JalaliMonth, locale: AppLocale): string {
  return `${MONTH_NAMES[locale][month.month - 1]} ${formatNumber(month.year, locale)}`;
}

export function jalaliWeekdayNames(locale: AppLocale): readonly string[] {
  return WEEKDAY_NAMES[locale];
}

export function formatNumber(value: number, locale: AppLocale): string {
  return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
    useGrouping: false,
  }).format(value);
}

export function todayIsoDay(): string {
  return toIsoDay(new Date());
}

/** A compact Jalali date, for example «۴ مرداد ۱۴۰۵», without the weekday. */
export function formatJalaliShort(isoDay: string, locale: AppLocale): string {
  const { jy, jm, jd } = toJalaali(fromIsoDay(isoDay));
  return `${formatNumber(jd, locale)} ${MONTH_NAMES[locale][jm - 1]} ${formatNumber(jy, locale)}`;
}

export function formatJalaliDay(isoDay: string, locale: AppLocale): string {
  const date = fromIsoDay(isoDay);
  const { jy, jm, jd } = toJalaali(date);
  const weekday = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", {
    weekday: "long",
  }).format(date);
  const day = `${formatNumber(jd, locale)} ${MONTH_NAMES[locale][jm - 1]} ${formatNumber(jy, locale)}`;
  return locale === "fa" ? `${weekday}، ${day}` : `${weekday}, ${day}`;
}

export function daysUntil(isoDay: string): number {
  const target = fromIsoDay(isoDay).getTime();
  const today = fromIsoDay(toIsoDay(new Date())).getTime();
  return Math.round((target - today) / 86_400_000);
}

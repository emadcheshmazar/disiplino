"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useState } from "react";

import { getCalendarDay, getCalendarRange } from "@/features/calendar/api/calendar-client";
import {
  currentJalaliMonth,
  formatJalaliDay,
  formatNumber,
  jalaliLeadingBlankCount,
  jalaliMonthDays,
  jalaliMonthLabel,
  jalaliWeekdayNames,
  shiftJalaliMonth,
} from "@/features/calendar/lib/jalali";
import { useJournalPhotos } from "@/features/daily-journal/lib/use-journal-photos";
import { useGoalImages } from "@/features/goals/lib/use-goal-images";
import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { CalendarDayDetail, CalendarDaySummary } from "@/features/identity/types";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

type CalendarFilter = "tasks" | "habits" | "goals" | "journal";

const ALL_FILTERS: readonly CalendarFilter[] = ["tasks", "habits", "goals", "journal"];

export function CalendarHistory({ onError }: Readonly<{ onError: () => void }>) {
  const { locale, t } = useAppPreferences();
  const [month, setMonth] = useState(currentJalaliMonth);
  const [summaries, setSummaries] = useState<Record<string, CalendarDaySummary>>({});
  const [filters, setFilters] = useState<readonly CalendarFilter[]>(ALL_FILTERS);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [detail, setDetail] = useState<CalendarDayDetail | null>(null);

  const days = useMemo(() => jalaliMonthDays(month), [month]);
  const leadingBlanks = useMemo(() => jalaliLeadingBlankCount(month), [month]);
  const weekdayNames = jalaliWeekdayNames(locale);
  const isVisible = (filter: CalendarFilter) => filters.includes(filter);
  const monthGoals = useMemo(
    () => Object.values(summaries).flatMap((summary) => summary.goals),
    [summaries],
  );
  const monthPhotoIds = useMemo(
    () =>
      Object.values(summaries)
        .map((summary) => summary.journal_photo_id)
        .filter((photoId): photoId is string => photoId !== null),
    [summaries],
  );
  const goalImageUrls = useGoalImages(monthGoals);
  /* A hidden journal is not downloaded: a month of covers is real bandwidth. */
  const journalPhotoUrls = useJournalPhotos([
    ...(isVisible("journal") ? monthPhotoIds : []),
    ...(detail?.journal?.photo_ids ?? []),
  ]);

  const loadMonth = useCallback(async () => {
    const token = loadProfileToken();
    if (!token || !days.length) return;
    try {
      const range = await getCalendarRange(token, days[0].isoDay, days[days.length - 1].isoDay);
      setSummaries(Object.fromEntries(range.days.map((day) => [day.day, day])));
    } catch {
      onError();
    }
  }, [days, onError]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadMonth(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadMonth]);

  async function selectDay(day: string) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      setSelectedDay(day);
      setDetail(await getCalendarDay(token, day));
    } catch {
      onError();
    }
  }

  function toggleFilter(filter: CalendarFilter) {
    setFilters((current) => (current.includes(filter) ? current.filter((item) => item !== filter) : [...current, filter]));
  }

  return (
    <section className="calendar-page" aria-labelledby="calendar-title">
      <h2 className="visually-hidden" id="calendar-title">{t("calendar")}</h2>
      <div className="calendar-header">
        <button type="button" className="icon-button" aria-label={t("previousMonth")} onClick={() => setMonth((current) => shiftJalaliMonth(current, -1))}>‹</button>
        <strong>{jalaliMonthLabel(month, locale)}</strong>
        <button type="button" className="icon-button" aria-label={t("nextMonth")} onClick={() => setMonth((current) => shiftJalaliMonth(current, 1))}>›</button>
      </div>
      <div className="calendar-filters" role="group" aria-label={t("calendarFilters")}>
        {ALL_FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            className={`calendar-filter calendar-filter--${filter} ${isVisible(filter) ? "is-selected" : ""}`}
            aria-pressed={isVisible(filter)}
            onClick={() => toggleFilter(filter)}
          >
            {filter === "tasks" ? t("tasks") : filter === "habits" ? t("habits") : filter === "goals" ? t("goalsOnCalendar") : t("journalOnCalendar")}
          </button>
        ))}
      </div>
      <div className="calendar-weekdays" aria-hidden="true">
        {weekdayNames.map((name, index) => <span key={`${name}-${index}`}>{name}</span>)}
      </div>
      <div className="calendar-grid" role="grid">
        {Array.from({ length: leadingBlanks }).map((_, index) => <span key={`empty-${index}`} className="calendar-cell calendar-cell--empty" />)}
        {days.map((day) => {
          const summary = summaries[day.isoDay];
          const goals = isVisible("goals") ? summary?.goals ?? [] : [];
          const goalWithImage = goals.find((goal) => goal.has_image && goalImageUrls[goal.id]);
          const journalPhotoId = isVisible("journal") ? summary?.journal_photo_id : null;
          /* A goal owns the day it is due, so its cover wins over the day's own. */
          const cover = goalWithImage
            ? { url: goalImageUrls[goalWithImage.id], tone: "goal" }
            : journalPhotoId && journalPhotoUrls[journalPhotoId]
              ? { url: journalPhotoUrls[journalPhotoId], tone: "journal" }
              : null;
          return (
            <button
              key={day.isoDay}
              type="button"
              className={`calendar-cell ${selectedDay === day.isoDay ? "is-selected" : ""} ${day.isToday ? "is-today" : ""} ${goals.length ? "has-goal" : ""} ${cover ? `has-cover has-cover--${cover.tone}` : ""}`}
              onClick={() => void selectDay(day.isoDay)}
              aria-label={formatJalaliDay(day.isoDay, locale)}
            >
              {cover ? (
                <>
                  <img className="calendar-cell__image" src={cover.url} alt="" />
                  <span className="calendar-cell__scrim" aria-hidden="true" />
                </>
              ) : null}
              <strong>{formatNumber(day.dayOfMonth, locale)}</strong>
              <span className="calendar-markers">
                {isVisible("tasks") && summary?.task_count ? <i className="marker marker--task" /> : null}
                {isVisible("habits") && summary?.scheduled_habit_count ? <i className="marker marker--habit" /> : null}
                {goals.length ? <i className="marker marker--goal" /> : null}
                {isVisible("journal") && summary?.has_journal ? <i className="marker marker--journal" /> : null}
              </span>
              {goals.length ? <span className="calendar-cell__goal">{goals[0].title}</span> : null}
            </button>
          );
        })}
      </div>
      {detail ? (
        <section className="history-detail" aria-labelledby="history-title">
          <h3 id="history-title">{formatJalaliDay(detail.day, locale)}</h3>
          {isVisible("tasks") ? (
            <div>
              <h4>{t("tasks")}</h4>
              {detail.tasks.length ? (
                <ul>
                  {detail.tasks.map((task) => (
                    <li key={task.id} className={task.is_planned ? "is-planned" : ""}>
                      <span className={task.status === "completed" ? "history-check is-completed" : "history-check"}>{task.status === "completed" ? "✓" : ""}</span>
                      {task.title}
                      {task.is_planned ? <small>{t("plannedTask")}</small> : null}
                    </li>
                  ))}
                </ul>
              ) : <p>{t("noTasks")}</p>}
            </div>
          ) : null}
          {isVisible("habits") ? (
            <div>
              <h4>{t("habits")}</h4>
              {detail.habits.length ? (
                <ul>{detail.habits.map((habit) => <li key={habit.id}><span className={habit.is_completed ? "history-check is-completed" : "history-check"}>{habit.is_completed ? "✓" : ""}</span>{habit.title}{habit.value ? <small>{habit.value} {habit.unit}</small> : null}</li>)}</ul>
              ) : <p>{t("noHabits")}</p>}
            </div>
          ) : null}
          {isVisible("goals") && detail.goals.length ? (
            <div>
              <h4>{t("goalsOnCalendar")}</h4>
              <ul>{detail.goals.map((goal) => <li key={goal.id}><span className={goal.is_completed ? "history-check is-completed" : "history-check"}>{goal.is_completed ? "✓" : ""}</span>{goal.title}</li>)}</ul>
            </div>
          ) : null}
          {isVisible("journal") ? (
            <div className="history-journal">
              <h4>{t("journal")}</h4>
              {detail.journal?.photo_ids.length ? (
                <div className="history-photos">
                  {detail.journal.photo_ids.map((photoId) =>
                    journalPhotoUrls[photoId] ? <img key={photoId} src={journalPhotoUrls[photoId]} alt="" /> : null,
                  )}
                </div>
              ) : null}
              {detail.journal?.note ? (
                <p className="history-journal__note">{detail.journal.note}</p>
              ) : (
                <p>{t("noJournal")}</p>
              )}
            </div>
          ) : null}
        </section>
      ) : null}
    </section>
  );
}

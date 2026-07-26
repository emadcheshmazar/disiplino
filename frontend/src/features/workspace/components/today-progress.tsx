"use client";

import { formatNumber } from "@/features/calendar/lib/jalali";
import type { Task } from "@/features/identity/types";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { PRIORITY_ORDER } from "@/features/tasks/lib/priority";

const RADIUS = 39;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function isCompleted(task: Task): boolean {
  return (task.occurrence_status ?? task.status) === "completed";
}

function segmentKey(task: Task): string {
  return task.occurrence_id ?? task.id;
}

/** When the day was ticked; an unknown tick sorts last, next to its equals. */
function tickedAt(task: Task): number {
  const parsed = task.occurrence_closed_at ? Date.parse(task.occurrence_closed_at) : Number.NaN;
  return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}

function inTickOrder(tasks: Task[]): Task[] {
  return tasks.filter(isCompleted).sort((first, second) => tickedAt(first) - tickedAt(second));
}

function byPriority(first: Task, second: Task): number {
  return PRIORITY_ORDER.indexOf(first.priority) - PRIORITY_ORDER.indexOf(second.priority);
}

/**
 * Today's ring: one arc per ticked task, coloured by its priority.
 *
 * While the day is unfinished the arcs sit in the order they were ticked, so the
 * ring reads as a timeline. Once everything is done the ring is a summary
 * instead, so equal colours slide together into one block each.
 */
export function TodayProgress({ tasks }: Readonly<{ tasks: Task[] }>) {
  const { locale, t } = useAppPreferences();
  const total = tasks.length;
  const done = inTickOrder(tasks);
  const isComplete = total > 0 && done.length === total;
  const percent = total ? Math.round((done.length / total) * 100) : 0;
  const progressLabel = t("progress", { completed: String(done.length), total: String(total) });
  const segmentLength = total ? CIRCUMFERENCE / total : 0;

  /* Only the arc offsets change when the ring regroups. Reordering the elements
     themselves would move DOM nodes and cut the transition short. */
  const slots = new Map<string, number>();
  (isComplete ? [...done].sort(byPriority) : done).forEach((task, index) => {
    slots.set(segmentKey(task), index);
  });

  return (
    <section className="today-progress" aria-labelledby="today-progress-title">
      <div className="today-progress__chart">
        <svg viewBox="0 0 96 96" role="img" aria-label={progressLabel}>
          <circle className="today-progress__track" cx="48" cy="48" r={RADIUS} />
          {done.map((task) => (
            <circle
              key={segmentKey(task)}
              className={`today-progress__segment today-progress__segment--${task.priority}`}
              cx="48"
              cy="48"
              r={RADIUS}
              strokeDasharray={`${segmentLength} ${CIRCUMFERENCE - segmentLength}`}
              strokeDashoffset={-(slots.get(segmentKey(task)) ?? 0) * segmentLength}
            />
          ))}
        </svg>
        <strong>{t("percentValue", { percent: formatNumber(percent, locale) })}</strong>
      </div>
      <div className="today-progress__text">
        <h2 id="today-progress-title">{t("todayProgressTitle")}</h2>
        <p>{progressLabel}</p>
      </div>
    </section>
  );
}

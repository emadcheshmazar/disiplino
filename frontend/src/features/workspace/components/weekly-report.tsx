"use client";

import { useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { WeeklyReport } from "@/features/identity/types";
import { getWeeklyReport } from "@/features/reports/api/report-client";

export function WeeklyReportSection({ day, onError }: Readonly<{ day: string; onError: () => void }>) {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  useEffect(() => { const token = loadProfileToken(); if (token) void getWeeklyReport(token, day).then(setReport).catch(onError); }, [day, onError]);
  return <section className="workspace-card report-card"><div className="workspace-card__heading"><div><h2>Weekly review</h2><p>A short look at the last seven days.</p></div></div>{report ? <div className="report-grid"><p><strong>{report.completed_task_count}/{report.task_count}</strong> tasks completed</p><p><strong>{report.completed_habit_count}/{report.habit_log_count}</strong> habit logs completed</p><p><strong>{report.journal_day_count}</strong> journal days</p></div> : null}</section>;
}

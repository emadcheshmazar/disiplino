import { PROFILE_TOKEN_HEADER, ProfileApiError } from "@/features/identity/api/profile-client";
import type { CalendarDayDetail, CalendarMonth } from "@/features/identity/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

async function calendarRequest<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store", headers: { Accept: "application/json", [PROFILE_TOKEN_HEADER]: token } });
  if (!response.ok) throw new ProfileApiError("Calendar request failed.", response.status);
  return (await response.json()) as T;
}

export function getCalendarMonth(token: string, month: string): Promise<CalendarMonth> {
  return calendarRequest(`/calendar/month?month=${encodeURIComponent(month)}`, token);
}

export function getCalendarRange(token: string, start: string, end: string): Promise<CalendarMonth> {
  return calendarRequest(`/calendar/range?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, token);
}

export function getCalendarDay(token: string, day: string): Promise<CalendarDayDetail> {
  return calendarRequest(`/calendar/days/${encodeURIComponent(day)}`, token);
}

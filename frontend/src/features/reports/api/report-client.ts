import { PROFILE_TOKEN_HEADER } from "@/features/identity/api/profile-client";
import type { WeeklyReport } from "@/features/identity/types";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";
export async function getWeeklyReport(token: string, until: string): Promise<WeeklyReport> {
  const response = await fetch(`${baseUrl}/reports/weekly?until=${encodeURIComponent(until)}`, { cache: "no-store", headers: { Accept: "application/json", [PROFILE_TOKEN_HEADER]: token } });
  if (!response.ok) throw new Error("Report request failed.");
  return response.json() as Promise<WeeklyReport>;
}

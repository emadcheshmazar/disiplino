import { PROFILE_TOKEN_HEADER, ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";
import type { DailyEntry, DailyPhoto } from "@/features/identity/types";
import { readTokenProtectedImage } from "@/features/media/image-request";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

async function journalRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await sendRequest(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: "application/json", [PROFILE_TOKEN_HEADER]: token, ...options.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new ProfileApiError(body.detail ?? "Journal request failed.", response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function getDailyEntry(token: string, day: string): Promise<DailyEntry> {
  return journalRequest(`/daily-entries/${day}`, token, { cache: "no-store" });
}

export function updateDailyNote(token: string, day: string, note: string): Promise<DailyEntry> {
  return journalRequest(`/daily-entries/${day}`, token, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
}

export function uploadDailyPhoto(token: string, day: string, dataUrl: string): Promise<DailyPhoto> {
  return journalRequest(`/daily-entries/${day}/photos`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data_url: dataUrl }) });
}

export function getDailyPhotoDataUrl(token: string, photoId: string): Promise<string> {
  return readTokenProtectedImage(`${API_BASE_URL}/daily-entries/photos/${photoId}/file`, token);
}

export function deleteDailyPhoto(token: string, photoId: string): Promise<void> {
  return journalRequest(`/daily-entries/photos/${photoId}`, token, { method: "DELETE" });
}

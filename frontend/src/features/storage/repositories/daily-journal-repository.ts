import type { DailyEntry, DailyPhoto } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import { nowIso } from "@/features/storage/lib/date-iso";
import { requireActiveProfileId } from "@/features/storage/lib/session";
import { enqueueOutbox } from "@/features/storage/outbox";
import type { DailyEntryRecord, DailyPhotoRecord } from "@/features/storage/types";

async function hydrateEntry(entry: DailyEntryRecord): Promise<DailyEntry> {
  const photos = await getDomainDb()
    .dailyPhotos.where("entry_id")
    .equals(entry.id)
    .filter((row) => !row.deleted_at)
    .toArray();
  return {
    day: entry.day,
    note: entry.note,
    photos: photos.map((photo) => ({
      id: photo.id,
      content_type: photo.content_type,
      created_at: photo.created_at,
    })),
  };
}

async function getOrCreateEntry(profileId: string, day: string): Promise<DailyEntryRecord> {
  const db = getDomainDb();
  let entry = await db.dailyEntries.where("[profile_id+day]").equals([profileId, day]).first();
  if (!entry || entry.deleted_at) {
    entry = {
      id: crypto.randomUUID(),
      profile_id: profileId,
      day,
      note: null,
      updated_at: nowIso(),
      deleted_at: null,
    };
    await db.dailyEntries.put(entry);
  }
  return entry;
}

export async function getDailyEntry(_token: string, day: string): Promise<DailyEntry> {
  const profileId = await requireActiveProfileId();
  const entry = await getOrCreateEntry(profileId, day);
  return hydrateEntry(entry);
}

export async function updateDailyNote(
  _token: string,
  day: string,
  note: string,
): Promise<DailyEntry> {
  const profileId = await requireActiveProfileId();
  const entry = await getOrCreateEntry(profileId, day);
  entry.note = note;
  entry.updated_at = nowIso();
  await getDomainDb().dailyEntries.put(entry);
  await enqueueOutbox({
    action: "journal.updateNote",
    path: `/daily-entries/${day}`,
    method: "PATCH",
    body: { note },
    entityType: "daily_entry",
    entityId: entry.id,
  });
  return hydrateEntry(entry);
}

export async function uploadDailyPhoto(
  _token: string,
  day: string,
  dataUrl: string,
): Promise<DailyPhoto> {
  const profileId = await requireActiveProfileId();
  const entry = await getOrCreateEntry(profileId, day);
  const id = crypto.randomUUID();
  const [meta, raw] = dataUrl.split(",", 2);
  const contentType = meta.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const stamp = nowIso();
  const photo: DailyPhotoRecord = {
    id,
    entry_id: entry.id,
    profile_id: profileId,
    content_type: contentType,
    created_at: stamp,
    deleted_at: null,
  };
  const db = getDomainDb();
  await db.dailyPhotos.put(photo);
  await db.imageBlobs.put({
    id: crypto.randomUUID(),
    kind: "daily_photo",
    ownerId: id,
    blob: new Blob([bytes], { type: contentType }),
    contentType,
  });
  await enqueueOutbox({
    action: "journal.uploadPhoto",
    path: `/daily-entries/${day}/photos`,
    method: "POST",
    body: { id, data_url: dataUrl },
    entityType: "daily_photo",
    entityId: id,
  });
  return { id, content_type: contentType, created_at: stamp };
}

export async function getDailyPhotoDataUrl(_token: string, photoId: string): Promise<string> {
  const blob = (
    await getDomainDb().imageBlobs.where("ownerId").equals(photoId).toArray()
  ).find((row) => row.kind === "daily_photo");
  if (!blob) throw new Error("Daily photo was not found.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob.blob);
  });
}

export async function deleteDailyPhoto(_token: string, photoId: string): Promise<void> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const photo = await db.dailyPhotos.get(photoId);
  if (!photo || photo.profile_id !== profileId) throw new Error("Daily photo was not found.");
  photo.deleted_at = nowIso();
  await db.dailyPhotos.put(photo);
  await enqueueOutbox({
    action: "journal.deletePhoto",
    path: `/daily-entries/photos/${photoId}`,
    method: "DELETE",
    entityType: "daily_photo",
    entityId: photoId,
  });
}

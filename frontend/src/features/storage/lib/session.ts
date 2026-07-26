import { getDomainDb } from "@/features/storage/db";
import type { Profile } from "@/features/identity/types";

const PROFILE_ID_KEY = "activeProfileId";
const LAST_SYNCED_KEY = "lastSyncedAt";
const HYDRATED_KEY = "hydrated";

export async function setActiveProfile(profile: Profile): Promise<void> {
  const db = getDomainDb();
  await db.profiles.put(profile);
  await db.syncMeta.put({ key: PROFILE_ID_KEY, value: profile.id });
}

export async function getActiveProfileId(): Promise<string | null> {
  const row = await getDomainDb().syncMeta.get(PROFILE_ID_KEY);
  return row?.value ?? null;
}

export async function requireActiveProfileId(): Promise<string> {
  const profileId = await getActiveProfileId();
  if (!profileId) {
    throw new Error("No active local profile. Bootstrap sync first.");
  }
  return profileId;
}

export async function getActiveProfile(): Promise<Profile | null> {
  const profileId = await getActiveProfileId();
  if (!profileId) return null;
  return (await getDomainDb().profiles.get(profileId)) ?? null;
}

export async function setLastSyncedAt(iso: string): Promise<void> {
  await getDomainDb().syncMeta.put({ key: LAST_SYNCED_KEY, value: iso });
}

export async function getLastSyncedAt(): Promise<string | null> {
  const row = await getDomainDb().syncMeta.get(LAST_SYNCED_KEY);
  return row?.value ?? null;
}

export async function markHydrated(): Promise<void> {
  await getDomainDb().syncMeta.put({ key: HYDRATED_KEY, value: "1" });
}

export async function isLocalEmpty(): Promise<boolean> {
  const db = getDomainDb();
  const [taskCount, habitCount, meta] = await Promise.all([
    db.tasks.count(),
    db.habits.count(),
    db.syncMeta.get(LAST_SYNCED_KEY),
  ]);
  return taskCount === 0 && habitCount === 0 && !meta?.value;
}

import type { Profile } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import { nowIso } from "@/features/storage/lib/date-iso";
import {
  getActiveProfile,
  requireActiveProfileId,
  setActiveProfile,
} from "@/features/storage/lib/session";
import { enqueueOutbox } from "@/features/storage/outbox";

export async function getLocalProfile(): Promise<Profile | null> {
  return getActiveProfile();
}

export async function upsertLocalProfile(profile: Profile): Promise<Profile> {
  await setActiveProfile(profile);
  return profile;
}

export async function updateLocalProfileDisplayName(displayName: string): Promise<Profile> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const profile = await db.profiles.get(profileId);
  if (!profile) throw new Error("Profile was not found locally.");
  profile.display_name = displayName;
  profile.updated_at = nowIso();
  await db.profiles.put(profile);
  await enqueueOutbox({
    action: "profile.update",
    path: "/profiles/me",
    method: "PATCH",
    body: { display_name: displayName },
    entityType: "profile",
    entityId: profileId,
  });
  return profile;
}

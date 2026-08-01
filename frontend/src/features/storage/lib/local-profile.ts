import type { BootstrapProfileResponse, Profile } from "@/features/identity/types";
import { LOCAL_TOKEN_PREFIX } from "@/features/identity/lib/account-mode";
import { setActiveProfile } from "@/features/storage/lib/session";

export async function createLocalOnlyProfile(
  displayName: string,
): Promise<BootstrapProfileResponse> {
  const stamp = new Date().toISOString();
  const profile: Profile = {
    id: crypto.randomUUID(),
    display_name: displayName.trim(),
    created_at: stamp,
    updated_at: stamp,
  };
  const token = `${LOCAL_TOKEN_PREFIX}${crypto.randomUUID().replaceAll("-", "")}`;
  await setActiveProfile(profile);
  return { profile, token };
}

import { PROFILE_TOKEN_HEADER, ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";

/**
 * Reads a photo that needs the profile token, as a data URL.
 *
 * A data URL, not an object URL: the caller never has to revoke it, so a photo
 * cannot disappear from the screen while it is still being rendered.
 */
export async function readTokenProtectedImage(url: string, token: string): Promise<string> {
  const response = await sendRequest(url, {
    headers: { [PROFILE_TOKEN_HEADER]: token },
    cache: "no-store",
  });
  if (!response.ok) throw new ProfileApiError("Image request failed.", response.status);
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new ProfileApiError("Image could not be read.", 0));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

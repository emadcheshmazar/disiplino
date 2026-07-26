import type { BootstrapProfileResponse, Profile } from "@/features/identity/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

export const PROFILE_TOKEN_HEADER = "X-Disiplino-Profile-Token";

/** The request never reached the server, so there is no HTTP status to report. */
export const NETWORK_FAILURE = 0;

export class ProfileApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ProfileApiError";
  }

  get isNetworkFailure(): boolean {
    return this.status === NETWORK_FAILURE;
  }
}

interface ApiErrorBody {
  detail?: string;
}

/**
 * A rejected `fetch` means the browser never got an answer — offline, blocked by
 * CORS, or the API is down. Reporting that as a normal failure would blame the
 * request itself, so it is turned into an error the caller can tell apart.
 */
export async function sendRequest(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw new ProfileApiError(
      error instanceof Error ? error.message : "The server could not be reached.",
      NETWORK_FAILURE,
    );
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await sendRequest(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...init.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new ProfileApiError(body.detail ?? "درخواست انجام نشد.", response.status);
  }

  return (await response.json()) as T;
}

export function bootstrapProfile(displayName: string): Promise<BootstrapProfileResponse> {
  return request<BootstrapProfileResponse>("/profiles/bootstrap", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ display_name: displayName }),
  });
}

export function getCurrentProfile(token: string): Promise<Profile> {
  return request<Profile>("/profiles/me", {
    cache: "no-store",
    headers: { [PROFILE_TOKEN_HEADER]: token },
  });
}

export function updateCurrentProfile(token: string, displayName: string): Promise<Profile> {
  return request<Profile>("/profiles/me", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      [PROFILE_TOKEN_HEADER]: token,
    },
    body: JSON.stringify({ display_name: displayName }),
  });
}

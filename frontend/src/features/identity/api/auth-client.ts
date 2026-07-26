import { ProfileApiError, sendRequest } from "@/features/identity/api/profile-client";
import type { Profile } from "@/features/identity/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

export interface AuthTokensResponse {
  access_token: string;
  refresh_token: string;
  profile: Profile;
  profile_token: string;
}

interface ApiErrorBody {
  detail?: string;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await sendRequest(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new ProfileApiError(body.detail ?? "Auth request failed.", response.status);
  }
  return (await response.json()) as T;
}

export function registerAccount(input: {
  email: string;
  password: string;
  display_name?: string;
  profileToken?: string | null;
}): Promise<AuthTokensResponse> {
  return request<AuthTokensResponse>("/auth/register", {
    method: "POST",
    headers: input.profileToken
      ? { "X-Disiplino-Profile-Token": input.profileToken }
      : undefined,
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      display_name: input.display_name,
    }),
  });
}

export function loginAccount(input: {
  email: string;
  password: string;
}): Promise<AuthTokensResponse> {
  return request<AuthTokensResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function refreshAccount(refreshToken: string): Promise<AuthTokensResponse> {
  return request<AuthTokensResponse>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
}

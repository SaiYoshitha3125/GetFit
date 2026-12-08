import { Capacitor } from "@capacitor/core";
import type { AuthResponse } from "../types/api";

const API_OVERRIDE_KEY = "getfit_api_base_url";
const ACCESS_KEY = "getfit_access_token";
const REFRESH_KEY = "getfit_refresh_token";

/**
 * Resolve the backend API origin:
 * 1. Explicit runtime override saved in localStorage (optional Settings override)
 * 2. Build-time VITE_API_BASE_URL (e.g. production HTTPS API or LAN IP)
 * 3. Inside Capacitor Android native app -> default to Android Emulator host loopback (10.0.2.2:8000)
 * 4. Standard web/PWA -> relative path "" (proxied by Vite in dev or same-origin in prod)
 */
export function getApiBaseUrl(): string {
  const override = typeof localStorage !== "undefined" ? localStorage.getItem(API_OVERRIDE_KEY) : null;
  if (override && override.trim()) {
    return override.trim().replace(/\/+$/, "");
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }
  if (Capacitor.isNativePlatform()) {
    return "http://10.0.2.2:8000";
  }
  return "";
}

export function setApiBaseUrlOverride(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, "");
  if (cleaned) {
    localStorage.setItem(API_OVERRIDE_KEY, cleaned);
  } else {
    localStorage.removeItem(API_OVERRIDE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredTokens(): { access: string | null; refresh: string | null } {
  return {
    access: localStorage.getItem(ACCESS_KEY),
    refresh: localStorage.getItem(REFRESH_KEY),
  };
}

export function storeTokens(access: string, refresh: string): void {
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function tryRefreshToken(): Promise<string | null> {
  const { refresh } = getStoredTokens();
  if (!refresh) return null;
  try {
    const resp = await fetch(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!resp.ok) {
      clearTokens();
      return null;
    }
    const data = (await resp.json()) as AuthResponse;
    storeTokens(data.access_token, data.refresh_token);
    return data.access_token;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  const { access } = getStoredTokens();
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (access) {
    headers.set("Authorization", `Bearer ${access}`);
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, { ...options, headers });
  } catch {
    throw new ApiError("Network unavailable. Your log will be saved offline and synced later.", 0);
  }

  if (response.status === 401 && retryOnUnauthorized) {
    const freshToken = await tryRefreshToken();
    if (freshToken) {
      headers.set("Authorization", `Bearer ${freshToken}`);
      return apiFetch<T>(path, { ...options, headers }, false);
    }
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new ApiError(detail, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function generateClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0;
    return v.toString(16);
  });
}

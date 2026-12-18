import { Capacitor } from "@capacitor/core";
import type { AuthResponse } from "../types/api";
import { handleLocalApiRequest } from "./localEngine";

const API_OVERRIDE_KEY = "getfit_api_base_url";
const ACCESS_KEY = "getfit_access_token";
const REFRESH_KEY = "getfit_refresh_token";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * Returns the explicit remote backend URL if configured via Settings or VITE_API_BASE_URL.
 * Empty string means either relative web proxy or standalone on-device mode.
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
  return "";
}

/**
 * True when GetFit runs completely on-device without needing a remote FastAPI server:
 * - Inside the native Android APK when no remote API Server URL is configured
 * - On static HTTPS hosts (e.g. Vercel / Netlify) when no VITE_API_BASE_URL is configured
 * - Or when logged in with the local on-device session token
 */
export function isStandaloneLocalMode(): boolean {
  const remoteUrl = getApiBaseUrl();
  if (remoteUrl) return false;
  if (Capacitor.isNativePlatform()) return true;
  if (typeof localStorage !== "undefined" && localStorage.getItem(ACCESS_KEY) === "local-offline-token") {
    return true;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return true;
    }
  }
  return false;
}

export function setApiBaseUrlOverride(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, "");
  if (cleaned) {
    localStorage.setItem(API_OVERRIDE_KEY, cleaned);
  } else {
    localStorage.removeItem(API_OVERRIDE_KEY);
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
  if (!refresh || refresh === "local-offline-refresh") return null;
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
  // Fast zero-network path: standalone on-device mode or browser offline.
  if (isStandaloneLocalMode() || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return handleLocalApiRequest<T>(path, options);
  }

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
    // Seamless offline resilience: if no backend is reachable, run on-device instead of failing!
    return handleLocalApiRequest<T>(path, options);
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
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    // Static hosts rewrite unknown /api paths to index.html; fall back seamlessly to local engine.
    return handleLocalApiRequest<T>(path, options);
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

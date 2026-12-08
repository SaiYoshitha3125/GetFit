import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiFetch, clearTokens, getStoredTokens, storeTokens } from "../lib/api";
import { handleLocalApiRequest } from "../lib/localEngine";
import type { AuthResponse, User } from "../types/api";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  startOffline: (name?: string) => Promise<void>;
  logout: () => void;
  setUser: (user: User) => void;
  refreshUser: () => Promise<void>;
}

const USER_CACHE_KEY = "getfit_user_cache";
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem(USER_CACHE_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const setUser = useCallback((nextUser: User) => {
    setUserState(nextUser);
    localStorage.setItem(USER_CACHE_KEY, JSON.stringify(nextUser));
  }, []);

  const refreshUser = useCallback(async () => {
    const { access } = getStoredTokens();
    if (!access) {
      setUserState(null);
      localStorage.removeItem(USER_CACHE_KEY);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<User>("/api/v1/auth/me");
      setUser(me);
    } catch (err) {
      // Keep cached user if offline (status === 0); otherwise clear invalid session.
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        clearTokens();
        localStorage.removeItem(USER_CACHE_KEY);
        setUserState(null);
      }
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<AuthResponse>(
      "/api/v1/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false
    );
    storeTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const register = async (email: string, password: string, name: string) => {
    const data = await apiFetch<AuthResponse>(
      "/api/v1/auth/register",
      { method: "POST", body: JSON.stringify({ email, password, name }) },
      false
    );
    storeTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const startOffline = async (name = "Athlete") => {
    const data = await handleLocalApiRequest<AuthResponse>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: "offline@getfit.app", name }),
    });
    storeTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const logout = () => {
    clearTokens();
    localStorage.removeItem(USER_CACHE_KEY);
    setUserState(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, startOffline, logout, setUser, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

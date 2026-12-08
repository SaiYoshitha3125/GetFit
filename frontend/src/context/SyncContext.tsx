import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getPendingCount } from "../lib/db";
import { flushOfflineQueue } from "../lib/sync";

interface SyncContextValue {
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
  lastSyncedAt: string | null;
  refreshPendingCount: () => Promise<void>;
  syncNow: () => Promise<boolean>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshPendingCount = useCallback(async () => {
    try {
      const count = await getPendingCount();
      setPendingCount(count);
    } catch {
      // Ignore IndexedDB unavailability in restricted environments
    }
  }, []);

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (!navigator.onLine) return false;
    setSyncing(true);
    try {
      const res = await flushOfflineQueue();
      await refreshPendingCount();
      if (res) {
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        window.dispatchEvent(new CustomEvent("getfit:synced"));
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      setSyncing(false);
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    void refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshPendingCount, syncNow]);

  return (
    <SyncContext.Provider
      value={{ isOnline, pendingCount, syncing, lastSyncedAt, refreshPendingCount, syncNow }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync must be used inside SyncProvider");
  return ctx;
}

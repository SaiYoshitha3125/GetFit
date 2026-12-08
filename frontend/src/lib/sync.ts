import { apiFetch } from "./api";
import { clearAllPendingQueues, getAllPendingQueues } from "./db";

export interface SyncResult {
  synced_food_logs: number;
  synced_water_logs: number;
  synced_weight_logs: number;
  synced_workouts: number;
}

/**
 * Flush all offline-queued logs to /api/v1/sync in a single idempotent request.
 * Only clears IndexedDB queues after the backend confirms persistence.
 */
export async function flushOfflineQueue(): Promise<SyncResult | null> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return null;
  }

  const pending = await getAllPendingQueues();
  const total =
    pending.food_logs.length +
    pending.water_logs.length +
    pending.weight_logs.length +
    pending.workouts.length;
  if (total === 0) {
    return null;
  }

  const result = await apiFetch<SyncResult>("/api/v1/sync", {
    method: "POST",
    body: JSON.stringify(pending),
  });

  await clearAllPendingQueues();
  return result;
}

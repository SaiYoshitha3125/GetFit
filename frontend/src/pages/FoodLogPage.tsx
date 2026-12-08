import { useCallback, useEffect, useState } from "react";
import { Camera, Plus, Trash2, Utensils } from "lucide-react";
import { useSync } from "../context/SyncContext";
import { apiFetch, isStandaloneLocalMode } from "../lib/api";
import { getQueuedFoodLogs } from "../lib/db";
import { todayIsoDate } from "../lib/goalCalculator";
import type { FoodLog } from "../types/api";
import { Button, Card, EmptyState, ErrorBanner, LoadingSkeleton } from "../components/ui/Primitives";

interface FoodLogPageProps {
  refreshSignal: number;
  onOpenQuickLog: () => void;
  onOpenPhotoMeal: () => void;
  onChanged: () => void;
}

export function FoodLogPage({
  refreshSignal,
  onOpenQuickLog,
  onOpenPhotoMeal,
  onChanged,
}: FoodLogPageProps) {
  const { isOnline } = useSync();
  const [selectedDate, setSelectedDate] = useState(todayIsoDate);
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const queued = await getQueuedFoodLogs(selectedDate);
      const pendingItems: FoodLog[] = queued.map((q) => ({
        id: q.client_id,
        client_id: q.client_id,
        food_id: q.food_id,
        food_name: q.food_name,
        servings: q.servings,
        protein_g: q.protein_g,
        calories: q.calories,
        carbs_g: q.carbs_g,
        fat_g: q.fat_g,
        meal_type: q.meal_type,
        source: q.source,
        logged_date: q.logged_date,
        logged_at: q.created_at,
        pending_sync: true,
      }));

      if (!isOnline && !isStandaloneLocalMode()) {
        setLogs(pendingItems);
        return;
      }

      const remote = await apiFetch<FoodLog[]>(`/api/v1/food-logs?date=${selectedDate}`);
      const remoteClientIds = new Set(remote.map((r) => r.client_id).filter(Boolean));
      const merged = [
        ...pendingItems.filter((p) => !remoteClientIds.has(p.client_id)),
        ...remote,
      ];
      setLogs(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load food logs.");
    } finally {
      setLoading(false);
    }
  }, [isOnline, selectedDate]);

  useEffect(() => {
    void loadLogs();
    const onSynced = () => void loadLogs();
    window.addEventListener("getfit:synced", onSynced);
    return () => window.removeEventListener("getfit:synced", onSynced);
  }, [loadLogs, refreshSignal]);

  const handleDelete = async (log: FoodLog) => {
    if (log.pending_sync) return;
    try {
      await apiFetch(`/api/v1/food-logs/${log.id}`, { method: "DELETE" });
      setLogs((prev) => prev.filter((item) => item.id !== log.id));
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete log.");
    }
  };

  const totalProtein = Math.round(logs.reduce((acc, item) => acc + item.protein_g, 0) * 10) / 10;
  const totalCalories = Math.round(logs.reduce((acc, item) => acc + item.calories, 0));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black tracking-tight">Food Log</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {totalProtein}g protein · {totalCalories} kcal logged
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPhotoMeal}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
          >
            <Camera className="w-4 h-4" /> Snap
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadLogs()} />}

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Utensils className="w-10 h-10" />}
          title="No meals logged yet"
          description="Log your first high-protein meal in 2 taps using favorites, search, or the barcode scanner."
          action={
            <Button onClick={onOpenQuickLog}>
              <Plus className="w-4 h-4" /> Log First Food
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {logs.map((item) => (
            <Card key={item.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm truncate">{item.food_name}</span>
                  {item.pending_sync && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      Queued
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                  {item.meal_type} · {item.servings}x · {Math.round(item.calories)} kcal ·{" "}
                  {item.carbs_g}g C · {item.fat_g}g F
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black text-sm">
                  {item.protein_g}g P
                </span>
                {!item.pending_sync && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label={`Delete ${item.food_name}`}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

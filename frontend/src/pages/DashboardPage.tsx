import { useCallback, useEffect, useState } from "react";
import { Droplets, Flame, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSync } from "../context/SyncContext";
import { apiFetch, generateClientId, isStandaloneLocalMode } from "../lib/api";
import {
  cacheDashboard,
  enqueueWaterLog,
  getCachedDashboard,
  getQueuedFoodLogs,
  getQueuedWaterLogs,
} from "../lib/db";
import { todayIsoDate } from "../lib/goalCalculator";
import type { DashboardData } from "../types/api";
import { SegmentedProteinBar } from "../components/dashboard/SegmentedProteinBar";
import { SevenDayChart } from "../components/dashboard/SevenDayChart";
import { AdaptiveGoalCard } from "../components/dashboard/AdaptiveGoalCard";
import { ProteinGapCard } from "../components/food/ProteinGapCard";
import { Card, ErrorBanner, LoadingSkeleton } from "../components/ui/Primitives";

interface DashboardPageProps {
  refreshSignal: number;
  onOpenQuickLog: () => void;
  onOpenPhotoMeal: () => void;
  onLogged: () => void;
}

export function DashboardPage({
  refreshSignal,
  onOpenQuickLog,
  onOpenPhotoMeal,
  onLogged,
}: DashboardPageProps) {
  const { user } = useAuth();
  const { isOnline, refreshPendingCount } = useSync();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addingWater, setAddingWater] = useState(false);

  const loadDashboard = useCallback(async () => {
    const today = todayIsoDate();
    setError(null);

    const mergeOfflineDelta = async (base: DashboardData): Promise<DashboardData> => {
      const [queuedFood, queuedWater] = await Promise.all([
        getQueuedFoodLogs(today),
        getQueuedWaterLogs(today),
      ]);
      const addP = queuedFood.reduce((sum, item) => sum + item.protein_g, 0);
      const addCal = queuedFood.reduce((sum, item) => sum + item.calories, 0);
      const addC = queuedFood.reduce((sum, item) => sum + item.carbs_g, 0);
      const addF = queuedFood.reduce((sum, item) => sum + item.fat_g, 0);
      const addW = queuedWater.reduce((sum, item) => sum + item.amount_ml, 0);
      const nextProtein = Math.round((base.protein_g + addP) * 10) / 10;
      return {
        ...base,
        protein_g: nextProtein,
        protein_remaining_g: Math.max(0, Math.round((base.protein_goal_g - nextProtein) * 10) / 10),
        calories: Math.round((base.calories + addCal) * 10) / 10,
        carbs_g: Math.round((base.carbs_g + addC) * 10) / 10,
        fat_g: Math.round((base.fat_g + addF) * 10) / 10,
        water_ml: base.water_ml + addW,
      };
    };

    try {
      if (!isOnline && !isStandaloneLocalMode()) {
        const cached = await getCachedDashboard(today);
        if (cached) {
          setData(await mergeOfflineDelta(cached));
          setLoading(false);
          return;
        }
      }
      const fresh = await apiFetch<DashboardData>(`/api/v1/dashboard?date=${today}`);
      await cacheDashboard(today, fresh);
      setData(await mergeOfflineDelta(fresh));
    } catch (err) {
      const cached = await getCachedDashboard(today);
      if (cached) {
        setData(await mergeOfflineDelta(cached));
      } else {
        setError(err instanceof Error ? err.message : "Could not load dashboard.");
      }
    } finally {
      setLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    void loadDashboard();
    const onSynced = () => void loadDashboard();
    window.addEventListener("getfit:synced", onSynced);
    return () => window.removeEventListener("getfit:synced", onSynced);
  }, [loadDashboard, refreshSignal]);

  const handleAddWater = async (amountMl: number) => {
    setAddingWater(true);
    const clientId = generateClientId();
    const today = todayIsoDate();
    const payload = { client_id: clientId, amount_ml: amountMl, logged_date: today };

    // Optimistic UI update for crisp one-handed feedback.
    setData((prev) => (prev ? { ...prev, water_ml: prev.water_ml + amountMl } : prev));
    try {
      if (!isOnline && !isStandaloneLocalMode()) {
        await enqueueWaterLog({ ...payload, created_at: new Date().toISOString() });
        await refreshPendingCount();
      } else {
        try {
          await apiFetch("/api/v1/water-logs", {
            method: "POST",
            body: JSON.stringify(payload),
          });
        } catch (err) {
          if ((err as { status?: number })?.status === 0) {
            await enqueueWaterLog({ ...payload, created_at: new Date().toISOString() });
            await refreshPendingCount();
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log water.");
      void loadDashboard();
    } finally {
      setAddingWater(false);
    }
  };

  if (loading && !data) {
    return <LoadingSkeleton rows={4} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">
            Hi {user?.name || "Athlete"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "short",
              day: "numeric",
            })}
          </p>
        </div>

        {/* Daily Streak Pill */}
        {data && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
            <span className="text-sm font-extrabold">{data.current_streak}d</span>
            <span className="text-[11px] opacity-80">streak</span>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadDashboard()} />}

      {data && (
        <>
          {/* Hero Card: Segmented Protein Bar (10g segments) + Macros */}
          <Card className="space-y-4">
            <SegmentedProteinBar currentG={data.protein_g} goalG={data.protein_goal_g} />

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5">
                <div className="text-[11px] text-slate-500">Calories</div>
                <div className="font-extrabold text-sm">
                  {Math.round(data.calories)}
                  <span className="text-xs font-normal text-slate-400">/{data.calories_goal}</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5">
                <div className="text-[11px] text-slate-500">Carbs</div>
                <div className="font-extrabold text-sm">
                  {Math.round(data.carbs_g)}g
                  <span className="text-xs font-normal text-slate-400">/{data.carbs_goal_g}g</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5">
                <div className="text-[11px] text-slate-500">Fat</div>
                <div className="font-extrabold text-sm">
                  {Math.round(data.fat_g)}g
                  <span className="text-xs font-normal text-slate-400">/{data.fat_goal_g}g</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenQuickLog}
                className="min-h-[48px] rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-bold text-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Quick-Add
              </button>
              <button
                type="button"
                onClick={onOpenPhotoMeal}
                className="min-h-[48px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                Snap Meal
              </button>
            </div>
          </Card>

          {/* Phase 2: Protein Gap Suggestions (when short on protein) */}
          <ProteinGapCard
            remainingG={data.protein_remaining_g}
            refreshSignal={refreshSignal}
            onLogged={onLogged}
          />

          {/* Phase 2: Weekly Adaptive Goal Check (approval-gated with reasoning) */}
          <AdaptiveGoalCard
            pendingSuggestion={
              data.pending_suggestions.find((s) => s.type === "adaptive_goal") ?? null
            }
            onResolved={() => void loadDashboard()}
          />

          {/* Hydration Tracker + Best Streak */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="w-5 h-5 text-sky-500" />
                <div>
                  <div className="font-bold text-sm">Hydration</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {data.water_ml} / {data.water_target_ml} ml
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
                {Math.min(100, Math.round((data.water_ml / Math.max(1, data.water_target_ml)) * 100))}%
              </span>
            </div>

            <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((data.water_ml / Math.max(1, data.water_target_ml)) * 100)
                  )}%`,
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={addingWater}
                onClick={() => void handleAddWater(250)}
                className="min-h-[48px] rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 font-bold text-sm cursor-pointer active:scale-95 transition"
              >
                + 250 ml Glass
              </button>
              <button
                type="button"
                disabled={addingWater}
                onClick={() => void handleAddWater(500)}
                className="min-h-[48px] rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 font-bold text-sm cursor-pointer active:scale-95 transition"
              >
                + 500 ml Bottle
              </button>
            </div>
          </Card>

          {/* 7-Day History Chart */}
          <Card>
            <SevenDayChart points={data.history_7d} />
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Current Streak: {data.current_streak} days</span>
              <span>Best Streak: {data.best_streak} days</span>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

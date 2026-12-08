import { useCallback, useEffect, useState } from "react";
import { CalendarRange, Camera, Droplets, Flame, ListChecks, Plus } from "lucide-react";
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
import { ReadinessWidget } from "../components/dashboard/ReadinessWidget";
import { ProteinGapCard } from "../components/food/ProteinGapCard";
import { Card, ErrorBanner, LoadingSkeleton } from "../components/ui/Primitives";

interface DashboardPageProps {
  refreshSignal: number;
  onOpenQuickLog: () => void;
  onOpenPhotoMeal: () => void;
  onOpenFoodLogs: () => void;
  onOpenPlan: () => void;
  onLogged: () => void;
}

export function DashboardPage({
  refreshSignal,
  onOpenQuickLog,
  onOpenPhotoMeal,
  onOpenFoodLogs,
  onOpenPlan,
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
      {/* Greeting & Streak */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-laurel">
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "short",
              day: "numeric",
            })}
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">
            Hi, {user?.name || "Athlete"}
          </h1>
        </div>

        {data && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-richblack text-pear border border-pear/40 shadow-xs">
            <Flame className="w-4 h-4 fill-pear text-pear" />
            <span className="text-sm font-black">{data.current_streak}d</span>
            <span className="text-[11px] font-bold text-ceiling/80">streak</span>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadDashboard()} />}

      {data && (
        <>
          {/* Hero Card: Segmented Protein Bar + Quick Actions */}
          <Card className="space-y-4">
            <SegmentedProteinBar currentG={data.protein_g} goalG={data.protein_goal_g} />

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-celeste dark:border-laurel/20 text-center">
              <div className="rounded-2xl bg-ceiling dark:bg-richblack p-2.5 border border-celeste/70 dark:border-laurel/15">
                <div className="text-[11px] font-bold text-laurel">Calories</div>
                <div className="font-black text-sm">
                  {Math.round(data.calories)}
                  <span className="text-[11px] font-semibold text-laurel">/{data.calories_goal}</span>
                </div>
              </div>
              <div className="rounded-2xl bg-ceiling dark:bg-richblack p-2.5 border border-celeste/70 dark:border-laurel/15">
                <div className="text-[11px] font-bold text-laurel">Carbs</div>
                <div className="font-black text-sm">
                  {Math.round(data.carbs_g)}g
                  <span className="text-[11px] font-semibold text-laurel">/{data.carbs_goal_g}g</span>
                </div>
              </div>
              <div className="rounded-2xl bg-ceiling dark:bg-richblack p-2.5 border border-celeste/70 dark:border-laurel/15">
                <div className="text-[11px] font-bold text-laurel">Fat</div>
                <div className="font-black text-sm">
                  {Math.round(data.fat_g)}g
                  <span className="text-[11px] font-semibold text-laurel">/{data.fat_goal_g}g</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onOpenQuickLog}
                className="min-h-[46px] rounded-2xl bg-pear text-richblack font-black text-xs inline-flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Quick-Add
              </button>
              <button
                type="button"
                onClick={onOpenPhotoMeal}
                className="min-h-[46px] rounded-2xl bg-celeste/70 dark:bg-richcard-elevated text-richblack dark:text-ceiling font-extrabold text-xs inline-flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" /> Snap Meal
              </button>
              <button
                type="button"
                onClick={onOpenFoodLogs}
                className="min-h-[46px] rounded-2xl bg-celeste/70 dark:bg-richcard-elevated text-richblack dark:text-ceiling font-extrabold text-xs inline-flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
              >
                <ListChecks className="w-3.5 h-3.5" /> Logs
              </button>
            </div>
          </Card>

          {/* Plan Banner CTA */}
          <button
            type="button"
            onClick={onOpenPlan}
            className="w-full text-left rounded-3xl bg-richblack text-ceiling p-4 border border-pear/35 flex items-center justify-between gap-3 active:scale-[0.99] transition cursor-pointer"
          >
            <div>
              <div className="text-[11px] font-black uppercase tracking-widest text-pear">
                Workout & Diet Planner
              </div>
              <div className="font-extrabold text-sm mt-0.5">
                Customize your split or generate today's high-protein meals
              </div>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-pear text-richblack inline-flex items-center justify-center shrink-0">
              <CalendarRange className="w-5 h-5" />
            </span>
          </button>

          {/* Protein Gap Suggestions */}
          <ProteinGapCard
            remainingG={data.protein_remaining_g}
            refreshSignal={refreshSignal}
            onLogged={onLogged}
          />

          {/* Daily Readiness Check-In */}
          <ReadinessWidget />

          {/* Hydration Tracker */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="w-5 h-5 text-richblack dark:text-pear" />
                <div>
                  <div className="font-extrabold text-sm">Hydration</div>
                  <div className="text-xs text-laurel">
                    {data.water_ml} / {data.water_target_ml} ml
                  </div>
                </div>
              </div>
              <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-pear/25 text-richblack dark:text-pear">
                {Math.min(100, Math.round((data.water_ml / Math.max(1, data.water_target_ml)) * 100))}%
              </span>
            </div>

            <div className="h-2.5 rounded-full bg-celeste dark:bg-richcard-elevated overflow-hidden">
              <div
                className="h-full bg-pear rounded-full transition-all duration-300"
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
                className="min-h-[46px] rounded-2xl bg-celeste/65 dark:bg-richcard-elevated font-extrabold text-xs cursor-pointer active:scale-95 transition"
              >
                + 250 ml Glass
              </button>
              <button
                type="button"
                disabled={addingWater}
                onClick={() => void handleAddWater(500)}
                className="min-h-[46px] rounded-2xl bg-celeste/65 dark:bg-richcard-elevated font-extrabold text-xs cursor-pointer active:scale-95 transition"
              >
                + 500 ml Bottle
              </button>
            </div>
          </Card>

          {/* Adaptive Goal Check */}
          <AdaptiveGoalCard
            pendingSuggestion={
              data.pending_suggestions.find((s) => s.type === "adaptive_goal") ?? null
            }
            onResolved={() => void loadDashboard()}
          />

          {/* 7-Day History Chart */}
          <Card>
            <SevenDayChart points={data.history_7d} />
            <div className="mt-3 pt-2.5 border-t border-celeste dark:border-laurel/20 flex items-center justify-between text-xs font-bold text-laurel">
              <span>Current Streak: {data.current_streak} days</span>
              <span>Best Streak: {data.best_streak} days</span>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

import { useState, type FormEvent } from "react";
import { LogOut, Scale, Target } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSync } from "../context/SyncContext";
import { apiFetch, generateClientId, isStandaloneLocalMode } from "../lib/api";
import { enqueueWeightLog } from "../lib/db";
import { todayIsoDate } from "../lib/goalCalculator";
import type { DietType, User } from "../types/api";
import { Button, Card, ErrorBanner } from "../components/ui/Primitives";
import { AdaptiveGoalCard } from "../components/dashboard/AdaptiveGoalCard";

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const { isOnline, refreshPendingCount } = useSync();

  const [proteinG, setProteinG] = useState(String(user?.active_goal?.daily_protein_g ?? 140));
  const [dietType, setDietType] = useState<DietType>(user?.diet_type ?? "non_veg");
  const [waterTarget, setWaterTarget] = useState(String(user?.water_target_ml ?? 2500));
  const [newWeight, setNewWeight] = useState(String(user?.weight_kg ?? 75));
  const [savingGoal, setSavingGoal] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSavingGoal(true);
    try {
      const updated = await apiFetch<User>("/api/v1/goals/current", {
        method: "PUT",
        body: JSON.stringify({
          daily_protein_g: Number(proteinG),
          diet_type: dietType,
          water_target_ml: Number(waterTarget),
        }),
      });
      setUser(updated);
      setMessage("Daily targets updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update goal.");
    } finally {
      setSavingGoal(false);
    }
  };

  const handleLogWeight = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const val = Number(newWeight);
    if (!val || val <= 25 || val > 350) {
      setError("Enter a valid body weight between 26 and 350 kg.");
      return;
    }
    setSavingWeight(true);
    const payload = {
      client_id: generateClientId(),
      weight_kg: val,
      logged_date: todayIsoDate(),
    };
    try {
      if (!isOnline && !isStandaloneLocalMode()) {
        await enqueueWeightLog({ ...payload, created_at: new Date().toISOString() });
        await refreshPendingCount();
        setMessage("Weight saved offline and queued for sync.");
      } else {
        await apiFetch("/api/v1/weight-logs", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (user) setUser({ ...user, weight_kg: val });
        setMessage(`Logged body weight: ${val} kg.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log weight.");
    } finally {
      setSavingWeight(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight">Profile & Goals</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
      </div>

      {error && <ErrorBanner message={error} />}
      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* Goal Editor */}
      <Card>
        <form onSubmit={handleSaveGoal} className="space-y-3.5">
          <div className="flex items-center gap-2 font-bold">
            <Target className="w-5 h-5 text-emerald-500" />
            <span>Daily Nutrition Targets</span>
          </div>

          {user?.active_goal?.reasoning && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.active_goal.reasoning}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Daily Protein (g)</label>
              <input
                type="number"
                min={30}
                max={400}
                required
                value={proteinG}
                onChange={(e) => setProteinG(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Water Target (ml)</label>
              <input
                type="number"
                step={250}
                min={1000}
                max={6000}
                required
                value={waterTarget}
                onChange={(e) => setWaterTarget(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Diet Type</label>
            <select
              value={dietType}
              onChange={(e) => setDietType(e.target.value as DietType)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="non_veg">Non-Veg</option>
              <option value="veg">Vegetarian</option>
              <option value="vegan">Vegan</option>
            </select>
          </div>

          <Button type="submit" fullWidth disabled={savingGoal}>
            {savingGoal ? "Saving..." : "Update Targets"}
          </Button>
        </form>
      </Card>

      {/* Phase 2: Weekly Adaptive Goal Check */}
      <AdaptiveGoalCard />

      {/* Body Weight Check-in */}
      <Card>
        <form onSubmit={handleLogWeight} className="space-y-3">
          <div className="flex items-center gap-2 font-bold">
            <Scale className="w-5 h-5 text-sky-500" />
            <span>Log Body Weight</span>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              min={26}
              max={350}
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
              className="flex-1 min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
            />
            <Button type="submit" variant="secondary" disabled={savingWeight}>
              {savingWeight ? "..." : "Log kg"}
            </Button>
          </div>
        </form>
      </Card>

      <Button variant="danger" fullWidth onClick={logout}>
        <LogOut className="w-4 h-4" />
        Sign Out
      </Button>
    </div>
  );
}

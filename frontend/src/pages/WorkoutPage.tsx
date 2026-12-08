import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Camera, Dumbbell, Plus, Trash2, TrendingUp } from "lucide-react";
import { useSync } from "../context/SyncContext";
import { apiFetch, generateClientId, isStandaloneLocalMode } from "../lib/api";
import { cacheExercises, enqueueWorkout, getCachedExercises } from "../lib/db";
import type { Exercise, OverloadPoint, Workout } from "../types/api";
import { Button, Card, EmptyState, ErrorBanner, LoadingSkeleton } from "../components/ui/Primitives";
import { PlateauAlertCard } from "../components/workouts/PlateauAlertCard";

interface DraftSet {
  client_id: string;
  exercise_id: string;
  exercise_name: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  is_warmup: boolean;
}

export function WorkoutPage({ onOpenFormCheck }: { onOpenFormCheck: () => void }) {
  const { isOnline, refreshPendingCount } = useSync();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active workout draft state
  const [title, setTitle] = useState("Upper / Lower Session");
  const [selectedExerciseId, setSelectedExerciseId] = useState("");
  const [reps, setReps] = useState("8");
  const [weightKg, setWeightKg] = useState("60");
  const [draftSets, setDraftSets] = useState<DraftSet[]>([]);
  const [saving, setSaving] = useState(false);

  // Progressive overload chart state
  const [chartExerciseId, setChartExerciseId] = useState("");
  const [overloadPoints, setOverloadPoints] = useState<OverloadPoint[]>([]);

  const loadInitial = useCallback(async () => {
    setError(null);
    try {
      const cachedEx = await getCachedExercises();
      let exList = cachedEx;
      if (isOnline || cachedEx.length === 0) {
        exList = await apiFetch<Exercise[]>("/api/v1/exercises");
        await cacheExercises(exList);
      }
      setExercises(exList);
      if (exList.length && !selectedExerciseId) {
        setSelectedExerciseId(exList[0].id);
        setChartExerciseId(exList[0].id);
      }

      if (isOnline || isStandaloneLocalMode()) {
        const wk = await apiFetch<Workout[]>("/api/v1/workouts?limit=15");
        setWorkouts(wk);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load workouts.");
    } finally {
      setLoading(false);
    }
  }, [isOnline, selectedExerciseId]);

  useEffect(() => {
    void loadInitial();
    const onSynced = () => void loadInitial();
    window.addEventListener("getfit:synced", onSynced);
    return () => window.removeEventListener("getfit:synced", onSynced);
  }, [loadInitial]);

  useEffect(() => {
    if (!chartExerciseId || (!isOnline && !isStandaloneLocalMode())) return;
    apiFetch<OverloadPoint[]>(`/api/v1/workouts/overload/${chartExerciseId}`)
      .then(setOverloadPoints)
      .catch(() => setOverloadPoints([]));
  }, [chartExerciseId, isOnline, workouts.length]);

  const handleAddDraftSet = (e: FormEvent) => {
    e.preventDefault();
    const ex = exercises.find((item) => item.id === selectedExerciseId);
    if (!ex) return;
    const parsedReps = Math.max(1, Number(reps) || 1);
    const parsedWeight = Math.max(0, Number(weightKg) || 0);
    const sameExerciseCount = draftSets.filter((s) => s.exercise_id === ex.id).length;

    setDraftSets((prev) => [
      ...prev,
      {
        client_id: generateClientId(),
        exercise_id: ex.id,
        exercise_name: ex.name,
        set_number: sameExerciseCount + 1,
        reps: parsedReps,
        weight_kg: parsedWeight,
        is_warmup: false,
      },
    ]);
    setChartExerciseId(ex.id);
  };

  const handleRemoveDraftSet = (clientId: string) => {
    setDraftSets((prev) => prev.filter((s) => s.client_id !== clientId));
  };

  const handleFinishWorkout = async () => {
    if (!draftSets.length) return;
    setSaving(true);
    setError(null);
    const nowIso = new Date().toISOString();
    const workoutPayload = {
      client_id: generateClientId(),
      title: title.trim() || "Workout",
      notes: "",
      started_at: nowIso,
      completed_at: nowIso,
      sets: draftSets.map((s) => ({
        client_id: s.client_id,
        exercise_id: s.exercise_id,
        set_number: s.set_number,
        reps: s.reps,
        weight_kg: s.weight_kg,
        is_warmup: s.is_warmup,
      })),
    };

    try {
      if (!isOnline && !isStandaloneLocalMode()) {
        await enqueueWorkout(workoutPayload);
        await refreshPendingCount();
      } else {
        try {
          const created = await apiFetch<Workout>("/api/v1/workouts", {
            method: "POST",
            body: JSON.stringify(workoutPayload),
          });
          setWorkouts((prev) => [created, ...prev]);
        } catch (err) {
          if ((err as { status?: number })?.status === 0) {
            await enqueueWorkout(workoutPayload);
            await refreshPendingCount();
          } else {
            throw err;
          }
        }
      }
      setDraftSets([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save workout.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;

  const max1rm = Math.max(10, ...overloadPoints.map((p) => p.best_estimated_1rm || p.total_volume_kg));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-black tracking-tight">Workout Logger</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Log sets, reps, and load—tracks progressive overload & detects plateaus.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenFormCheck}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 text-xs font-bold shrink-0 cursor-pointer"
        >
          <Camera className="w-4 h-4" /> Form AI
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadInitial()} />}

      {/* Phase 2: Plateau Detection Alerts (3+ stalled sessions) */}
      <PlateauAlertCard refreshKey={workouts.length} />

      {/* Active Session Builder */}
      <Card className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold mb-1">Session Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-semibold text-sm"
          />
        </div>

        <form onSubmit={handleAddDraftSet} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Exercise</label>
            <select
              value={selectedExerciseId}
              onChange={(e) => {
                setSelectedExerciseId(e.target.value);
                setChartExerciseId(e.target.value);
              }}
              className="w-full min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-medium"
            >
              {exercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.primary_muscle})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold text-center"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reps</label>
              <input
                type="number"
                min={1}
                max={200}
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold text-center"
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" fullWidth>
                <Plus className="w-4 h-4" /> Set
              </Button>
            </div>
          </div>
        </form>

        {draftSets.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Current Session ({draftSets.length} sets)
            </div>
            {draftSets.map((s) => (
              <div
                key={s.client_id}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <div>
                  <span className="font-semibold">{s.exercise_name}</span>
                  <span className="text-xs text-slate-500 ml-2">
                    Set {s.set_number}: {s.weight_kg} kg × {s.reps}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveDraftSet(s.client_id)}
                  aria-label="Remove set"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            <Button fullWidth onClick={() => void handleFinishWorkout()} disabled={saving}>
              {saving ? "Saving Workout..." : "Save Workout Session"}
            </Button>
          </div>
        )}
      </Card>

      {/* Progressive Overload Chart Per Lift */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span>Progressive Overload</span>
          </div>
          <select
            value={chartExerciseId}
            onChange={(e) => setChartExerciseId(e.target.value)}
            className="max-w-[190px] min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>

        {overloadPoints.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Log at least one working set for this lift to plot your estimated 1RM trend.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="h-32 flex items-end gap-2 pt-4">
              {overloadPoints.slice(-8).map((pt) => {
                const metric = pt.best_estimated_1rm || pt.total_volume_kg;
                const pct = Math.max(10, Math.round((metric / max1rm) * 100));
                return (
                  <div
                    key={pt.workout_id}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      {Math.round(metric)}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t-lg bg-emerald-500/85"
                        style={{ height: `${pct}%` }}
                        title={`${pt.session_date}: Est 1RM ${pt.best_estimated_1rm} kg, Max ${pt.max_weight_kg} kg`}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {pt.session_date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
              <span>
                Latest Est. 1RM:{" "}
                <strong>{overloadPoints[overloadPoints.length - 1]?.best_estimated_1rm} kg</strong>
              </span>
              <span>
                Peak Load:{" "}
                <strong>{overloadPoints[overloadPoints.length - 1]?.max_weight_kg} kg</strong>
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Recent Workouts */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
          Recent Workouts
        </h2>
        {workouts.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="w-10 h-10" />}
            title="No workouts saved yet"
            description="Add sets above and tap Save Workout Session to start tracking progressive overload."
          />
        ) : (
          workouts.map((wk) => (
            <Card key={wk.id} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm">{wk.title}</div>
                <span className="text-xs text-slate-500">
                  {new Date(wk.started_at).toLocaleDateString()}
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {wk.sets.length} sets logged
                {wk.sets.length > 0 &&
                  ` · ${Array.from(new Set(wk.sets.map((s) => s.exercise_name))).join(", ")}`}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

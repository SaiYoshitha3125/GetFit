import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Camera, Disc3, Dumbbell, Plus, Trash2, TrendingUp } from "lucide-react";
import { useSync } from "../context/SyncContext";
import { apiFetch, generateClientId, isStandaloneLocalMode } from "../lib/api";
import { cacheExercises, enqueueWorkout, getCachedExercises } from "../lib/db";
import { getMuscleImagePath, type PlannedExercise } from "../lib/planners";
import type { Exercise, OverloadPoint, Workout } from "../types/api";
import { Button, Card, EmptyState, ErrorBanner, LoadingSkeleton } from "../components/ui/Primitives";
import { PlateauAlertCard } from "../components/workouts/PlateauAlertCard";
import { RestTimerWidget } from "../components/workouts/RestTimerWidget";
import { PlateCalculatorModal } from "../components/workouts/PlateCalculatorModal";
import { PersonalRecordsCard } from "../components/workouts/PersonalRecordsCard";

interface DraftSet {
  client_id: string;
  exercise_id: string;
  exercise_name: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  is_warmup: boolean;
}

interface WorkoutPageProps {
  onOpenFormCheck: () => void;
  plannedSession?: { title: string; exercises: PlannedExercise[] } | null;
  onClearPlannedSession?: () => void;
}

export function WorkoutPage({
  onOpenFormCheck,
  plannedSession,
  onClearPlannedSession,
}: WorkoutPageProps) {
  const { isOnline, refreshPendingCount } = useSync();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("Upper / Lower Session");
  const [selectedExerciseId, setSelectedExerciseId] = useState("");
  const [reps, setReps] = useState("8");
  const [weightKg, setWeightKg] = useState("60");
  const [draftSets, setDraftSets] = useState<DraftSet[]>([]);
  const [saving, setSaving] = useState(false);
  const [plateCalcOpen, setPlateCalcOpen] = useState(false);

  const [chartExerciseId, setChartExerciseId] = useState("");
  const [overloadPoints, setOverloadPoints] = useState<OverloadPoint[]>([]);

  // Apply planned session passed from Plan Studio
  useEffect(() => {
    if (!plannedSession) return;
    setTitle(plannedSession.title);
    if (plannedSession.exercises.length > 0) {
      setSelectedExerciseId(plannedSession.exercises[0].exercise_id);
      setChartExerciseId(plannedSession.exercises[0].exercise_id);
    }
  }, [plannedSession]);

  const loadInitial = useCallback(async () => {
    setError(null);
    try {
      const cachedEx = await getCachedExercises();
      let exList = cachedEx;
      if (isOnline || cachedEx.length === 0 || isStandaloneLocalMode()) {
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
      onClearPlannedSession?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save workout.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;

  const selectedExercise = exercises.find((e) => e.id === selectedExerciseId);
  const max1rm = Math.max(10, ...overloadPoints.map((p) => p.best_estimated_1rm || p.total_volume_kg));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Train</h1>
          <p className="text-xs text-laurel">
            Log sets, run the rest timer, calculate plates & check form.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPlateCalcOpen(true)}
            className="inline-flex items-center gap-1 min-h-[42px] px-3 rounded-2xl bg-celeste/70 dark:bg-richcard border border-celeste dark:border-laurel/20 text-xs font-extrabold cursor-pointer"
          >
            <Disc3 className="w-4 h-4" /> Plates
          </button>
          <button
            type="button"
            onClick={onOpenFormCheck}
            className="inline-flex items-center gap-1 min-h-[42px] px-3 rounded-2xl bg-richblack text-pear border border-pear/40 text-xs font-black cursor-pointer"
          >
            <Camera className="w-4 h-4" /> Form AI
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadInitial()} />}

      {/* Planned Session Quick Picker */}
      {plannedSession && plannedSession.exercises.length > 0 && (
        <Card className="border-pear/50 bg-pear/10 space-y-2">
          <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider">
            <span>Planned Queue · {plannedSession.title}</span>
            <button
              type="button"
              onClick={onClearPlannedSession}
              className="underline cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {plannedSession.exercises.map((pe, idx) => {
              const ex = exercises.find((item) => item.id === pe.exercise_id);
              if (!ex) return null;
              return (
                <button
                  key={`${pe.exercise_id}-${idx}`}
                  type="button"
                  onClick={() => {
                    setSelectedExerciseId(ex.id);
                    setChartExerciseId(ex.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0 cursor-pointer transition ${
                    selectedExerciseId === ex.id
                      ? "bg-pear text-richblack"
                      : "bg-ceiling-card dark:bg-richcard border border-celeste dark:border-laurel/25"
                  }`}
                >
                  {ex.name} ({pe.sets}×{pe.reps})
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* Plateau Alerts */}
      <PlateauAlertCard refreshKey={workouts.length} />

      {/* Active Session Builder with Muscle Visual */}
      <Card className="space-y-3.5">
        <div>
          <label className="block text-xs font-bold text-laurel mb-1">Session Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-2xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack font-bold text-sm"
          />
        </div>

        <form onSubmit={handleAddDraftSet} className="space-y-3">
          <div className="flex items-center gap-3">
            {selectedExercise && (
              <img
                src={getMuscleImagePath(selectedExercise.primary_muscle)}
                alt={selectedExercise.primary_muscle}
                className="w-16 h-16 rounded-2xl object-cover bg-richblack border border-laurel/25 shrink-0"
              />
            )}
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-bold text-laurel mb-1">
                Exercise {selectedExercise ? `· Target: ${selectedExercise.primary_muscle}` : ""}
              </label>
              <select
                value={selectedExerciseId}
                onChange={(e) => {
                  setSelectedExerciseId(e.target.value);
                  setChartExerciseId(e.target.value);
                }}
                className="w-full min-h-[48px] px-3 rounded-2xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack text-sm font-bold"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.primary_muscle})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-bold text-laurel mb-1">Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-2xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack font-black text-center"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-laurel mb-1">Reps</label>
              <input
                type="number"
                min={1}
                max={200}
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-2xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack font-black text-center"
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
          <div className="space-y-2 pt-2 border-t border-celeste dark:border-laurel/20">
            <div className="text-xs font-black uppercase tracking-wider text-laurel">
              Current Session ({draftSets.length} sets)
            </div>
            {draftSets.map((s) => (
              <div
                key={s.client_id}
                className="flex items-center justify-between px-3 py-2 rounded-2xl bg-ceiling dark:bg-richblack text-sm"
              >
                <div>
                  <span className="font-bold">{s.exercise_name}</span>
                  <span className="text-xs text-laurel ml-2">
                    Set {s.set_number}: {s.weight_kg} kg × {s.reps}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveDraftSet(s.client_id)}
                  aria-label="Remove set"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-laurel hover:text-rose-500 cursor-pointer"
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

      {/* Built-in Rest Timer */}
      <RestTimerWidget />

      {/* Personal Records Trophy Board */}
      <PersonalRecordsCard workouts={workouts} />

      {/* Progressive Overload Chart Per Lift */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <TrendingUp className="w-4 h-4 text-richblack dark:text-pear" />
            <span>Progressive Overload</span>
          </div>
          <select
            value={chartExerciseId}
            onChange={(e) => setChartExerciseId(e.target.value)}
            className="max-w-[190px] min-h-[38px] px-2.5 rounded-xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack text-xs font-bold"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>

        {overloadPoints.length === 0 ? (
          <p className="text-xs text-laurel py-4 text-center">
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
                    <span className="text-[10px] font-black">{Math.round(metric)}</span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t-xl bg-pear"
                        style={{ height: `${pct}%` }}
                        title={`${pt.session_date}: Est 1RM ${pt.best_estimated_1rm} kg`}
                      />
                    </div>
                    <span className="text-[10px] text-laurel">{pt.session_date.slice(5)}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-xs text-laurel pt-1 border-t border-celeste dark:border-laurel/20">
              <span>
                Latest Est. 1RM:{" "}
                <strong className="text-richblack dark:text-pear">
                  {overloadPoints[overloadPoints.length - 1]?.best_estimated_1rm} kg
                </strong>
              </span>
              <span>
                Peak Load:{" "}
                <strong className="text-richblack dark:text-ceiling">
                  {overloadPoints[overloadPoints.length - 1]?.max_weight_kg} kg
                </strong>
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Recent Workouts */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-black uppercase tracking-widest text-laurel">Recent Workouts</h2>
        {workouts.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="w-10 h-10" />}
            title="No workouts saved yet"
            description="Add sets above or launch a day from Plan Studio to start tracking progressive overload."
          />
        ) : (
          workouts.map((wk) => (
            <Card key={wk.id} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="font-extrabold text-sm">{wk.title}</div>
                <span className="text-xs text-laurel">
                  {new Date(wk.started_at).toLocaleDateString()}
                </span>
              </div>
              <div className="text-xs text-laurel">
                {wk.sets.length} sets logged
                {wk.sets.length > 0 &&
                  ` · ${Array.from(new Set(wk.sets.map((s) => s.exercise_name))).join(", ")}`}
              </div>
            </Card>
          ))
        )}
      </div>

      <PlateCalculatorModal
        open={plateCalcOpen}
        initialWeight={Number(weightKg) || 80}
        onClose={() => setPlateCalcOpen(false)}
      />
    </div>
  );
}

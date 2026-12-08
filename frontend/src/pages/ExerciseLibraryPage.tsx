import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  PlayCircle,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { cacheExercises, getCachedExercises } from "../lib/db";
import type { Exercise } from "../types/api";
import { Card, EmptyState, ErrorBanner, LoadingSkeleton } from "../components/ui/Primitives";

const MUSCLES = ["all", "chest", "back", "legs", "glutes", "shoulders", "biceps", "triceps", "core"];
const EQUIPMENT = ["all", "barbell", "dumbbell", "bodyweight", "cable", "machine"];

export function ExerciseLibraryPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadExercises = async () => {
    setError(null);
    try {
      const cached = await getCachedExercises();
      if (cached.length >= 40) {
        setExercises(cached);
        setLoading(false);
      }
      const fresh = await apiFetch<Exercise[]>("/api/v1/exercises");
      setExercises(fresh);
      await cacheExercises(fresh);
    } catch (err) {
      const cached = await getCachedExercises();
      if (cached.length > 0) {
        setExercises(cached);
      } else {
        setError(err instanceof Error ? err.message : "Could not load exercise library.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExercises();
  }, []);

  // Client-side instant filtering over cached catalog (zero input latency).
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (muscle !== "all" && ex.primary_muscle !== muscle) return false;
      if (equipment !== "all" && ex.equipment !== equipment) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.primary_muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.secondary_muscles.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [exercises, query, muscle, equipment]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight">Exercise Library</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {exercises.length} guided movements with step-by-step form cues and common mistakes.
        </p>
      </div>

      {/* Instant Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search exercise, muscle, or equipment..."
          className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
        />
      </div>

      {/* Muscle Filter Chips */}
      <div className="space-y-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {MUSCLES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMuscle(m)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold capitalize shrink-0 transition cursor-pointer ${
                muscle === m
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Equipment Filter Chips */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {EQUIPMENT.map((eq) => (
            <button
              key={eq}
              type="button"
              onClick={() => setEquipment(eq)}
              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold capitalize shrink-0 transition cursor-pointer ${
                equipment === eq
                  ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950"
                  : "bg-slate-200/70 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300"
              }`}
            >
              {eq}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadExercises()} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-10 h-10" />}
          title="No matching exercises"
          description="Try clearing your search term or selecting 'All' for muscle group and equipment."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setSelected(ex)}
              className="w-full text-left cursor-pointer"
            >
              <Card className="hover:border-emerald-500/60 transition">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-base">{ex.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold capitalize">
                        {ex.primary_muscle}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                        {ex.equipment}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 capitalize">
                        {ex.difficulty}
                      </span>
                    </div>
                  </div>
                  {ex.supports_form_check && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 text-[11px] font-bold shrink-0">
                      <Sparkles className="w-3 h-3" /> Form AI
                    </span>
                  )}
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      {/* Exercise Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-extrabold text-lg">{selected.name}</h2>
                <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                  {selected.primary_muscle}
                  {selected.secondary_muscles.length
                    ? ` · Secondary: ${selected.secondary_muscles.join(", ").replace(/_/g, " ")}`
                    : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close exercise guide"
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Demo Image / Video Slot */}
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 aspect-video flex flex-col items-center justify-center text-center p-4">
                {selected.demo_media_url && selected.demo_media_type === "image" ? (
                  <img
                    src={selected.demo_media_url}
                    alt={`${selected.name} demonstration`}
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : selected.demo_media_url && selected.demo_media_type === "video" ? (
                  <video
                    src={selected.demo_media_url}
                    controls
                    playsInline
                    className="w-full h-full rounded-xl"
                  />
                ) : (
                  <>
                    <PlayCircle className="w-10 h-10 text-emerald-500 mb-2" />
                    <div className="font-bold text-sm">Demo Media Slot</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mt-0.5">
                      Ready for an instructional clip or diagram for {selected.name} (
                      {selected.equipment}).
                    </p>
                  </>
                )}
              </div>

              {/* Numbered Steps */}
              <section className="space-y-2">
                <h3 className="font-extrabold text-sm uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Step-by-Step Setup & Execution
                </h3>
                <ol className="space-y-2">
                  {selected.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-2.5 text-sm">
                      <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Form Tips */}
              <section className="space-y-2">
                <h3 className="font-extrabold text-sm uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Form Tips
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {selected.form_tips.map((tip, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl bg-sky-500/10 px-3 py-2 text-slate-700 dark:text-slate-200"
                    >
                      {tip}
                    </li>
                  ))}
                </ul>
              </section>

              {/* Common Mistakes */}
              <section className="space-y-2">
                <h3 className="font-extrabold text-sm uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Common Mistakes to Avoid
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {selected.common_mistakes.map((mistake, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl bg-rose-500/10 px-3 py-2 text-slate-700 dark:text-slate-200"
                    >
                      {mistake}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

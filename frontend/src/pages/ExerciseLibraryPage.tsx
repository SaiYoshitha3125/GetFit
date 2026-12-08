import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { cacheExercises, getCachedExercises } from "../lib/db";
import { getMuscleImagePath } from "../lib/planners";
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
        <h1 className="text-2xl font-black tracking-tight">Muscle & Exercise Library</h1>
        <p className="text-xs text-laurel">
          {exercises.length} guided movements with visual muscle-target maps & form cues.
        </p>
      </div>

      {/* Instant Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-laurel absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search exercise, muscle, or equipment..."
          className="w-full min-h-[48px] pl-10 pr-3 rounded-2xl border border-celeste dark:border-laurel/20 bg-ceiling-card dark:bg-richcard text-sm"
        />
      </div>

      {/* Visual Muscle Filter Strip */}
      <div className="space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {MUSCLES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMuscle(m)}
              className={`min-h-[40px] px-3 rounded-full text-xs font-extrabold capitalize shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer ${
                muscle === m
                  ? "bg-pear text-richblack shadow-xs"
                  : "bg-ceiling-card dark:bg-richcard border border-celeste dark:border-laurel/20 text-richblack/75 dark:text-laurel"
              }`}
            >
              {m !== "all" && (
                <img
                  src={getMuscleImagePath(m)}
                  alt=""
                  className="w-5 h-5 rounded-full object-cover bg-richblack"
                />
              )}
              <span>{m}</span>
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
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold capitalize shrink-0 transition cursor-pointer ${
                equipment === eq
                  ? "bg-richblack text-pear dark:bg-ceiling dark:text-richblack"
                  : "bg-celeste/60 dark:bg-richcard-elevated text-richblack/70 dark:text-laurel"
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
              <Card className="hover:border-pear transition p-3">
                <div className="flex items-center gap-3">
                  <img
                    src={getMuscleImagePath(ex.primary_muscle)}
                    alt={`${ex.primary_muscle} muscle targeted`}
                    className="w-16 h-16 rounded-2xl object-cover shrink-0 bg-richblack border border-laurel/20"
                    loading="lazy"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-extrabold text-sm leading-snug truncate">{ex.name}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-pear/25 text-richblack dark:text-pear font-black capitalize">
                        {ex.primary_muscle}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-celeste/70 dark:bg-richcard-elevated text-richblack/80 dark:text-ceiling/80 font-semibold capitalize">
                        {ex.equipment}
                      </span>
                      <span className="text-laurel font-semibold capitalize">{ex.difficulty}</span>
                    </div>
                  </div>
                  {ex.supports_form_check && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-richblack text-pear text-[10px] font-black shrink-0 border border-pear/40">
                      <Sparkles className="w-3 h-3" /> AI
                    </span>
                  )}
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      {/* Exercise Detail Modal with Targeted Muscle Illustration */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-richblack/80 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-ceiling-card dark:bg-richcard border border-celeste dark:border-laurel/25 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-celeste dark:border-laurel/20">
              <div>
                <h2 className="font-black text-lg">{selected.name}</h2>
                <div className="text-xs text-laurel capitalize">
                  Primary: <strong className="text-richblack dark:text-pear">{selected.primary_muscle}</strong>
                  {selected.secondary_muscles.length
                    ? ` · Secondary: ${selected.secondary_muscles.join(", ").replace(/_/g, " ")}`
                    : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close exercise guide"
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-celeste/60 dark:hover:bg-richcard-elevated cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Targeted Muscle Anatomy Visual */}
              <div className="relative rounded-3xl overflow-hidden bg-richblack border border-laurel/25">
                {selected.demo_media_url && selected.demo_media_type === "video" ? (
                  <video
                    src={selected.demo_media_url}
                    controls
                    playsInline
                    className="w-full aspect-video object-cover"
                  />
                ) : (
                  <img
                    src={selected.demo_media_url || getMuscleImagePath(selected.primary_muscle)}
                    alt={`${selected.primary_muscle} muscles targeted by ${selected.name}`}
                    className="w-full max-h-64 object-contain bg-richblack mx-auto"
                  />
                )}
                <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-1 rounded-full bg-pear text-richblack text-xs font-black uppercase tracking-wider shadow">
                    Target: {selected.primary_muscle}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-richblack/85 text-ceiling text-xs font-bold capitalize border border-laurel/30">
                    {selected.equipment}
                  </span>
                </div>
              </div>

              {/* Numbered Steps */}
              <section className="space-y-2">
                <h3 className="font-black text-xs uppercase tracking-widest text-laurel">
                  Step-by-Step Execution
                </h3>
                <ol className="space-y-2">
                  {selected.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-2.5 text-sm">
                      <span className="w-6 h-6 rounded-full bg-pear text-richblack font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Form Tips */}
              <section className="space-y-2">
                <h3 className="font-black text-xs uppercase tracking-widest text-richblack dark:text-pear flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Form Tips
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {selected.form_tips.map((tip, idx) => (
                    <li
                      key={idx}
                      className="rounded-2xl bg-pear/15 border border-pear/30 px-3.5 py-2.5"
                    >
                      {tip}
                    </li>
                  ))}
                </ul>
              </section>

              {/* Common Mistakes */}
              <section className="space-y-2">
                <h3 className="font-black text-xs uppercase tracking-widest text-rose-500 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Common Mistakes to Avoid
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {selected.common_mistakes.map((mistake, idx) => (
                    <li
                      key={idx}
                      className="rounded-2xl bg-rose-500/10 border border-rose-500/20 px-3.5 py-2.5"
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

import { Trophy } from "lucide-react";
import { findExerciseById, getMuscleImagePath } from "../../lib/planners";
import type { Workout } from "../../types/api";
import { Card } from "../ui/Primitives";

export function PersonalRecordsCard({ workouts }: { workouts: Workout[] }) {
  const bestByExercise = new Map<
    string,
    { name: string; muscle: string; best1rm: number; maxWeight: number; reps: number }
  >();

  for (const w of workouts) {
    for (const s of w.sets) {
      if (s.is_warmup || s.weight_kg <= 0) continue;
      const ex = findExerciseById(s.exercise_id);
      const curr = bestByExercise.get(s.exercise_id);
      if (!curr || s.estimated_1rm > curr.best1rm) {
        bestByExercise.set(s.exercise_id, {
          name: s.exercise_name || ex?.name || "Lift",
          muscle: ex?.primary_muscle || "chest",
          best1rm: s.estimated_1rm,
          maxWeight: s.weight_kg,
          reps: s.reps,
        });
      }
    }
  }

  const prs = Array.from(bestByExercise.values())
    .sort((a, b) => b.best1rm - a.best1rm)
    .slice(0, 4);

  if (prs.length === 0) return null;

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2 font-extrabold text-sm">
        <Trophy className="w-4 h-4 text-richblack dark:text-pear" />
        <span>Personal Records (Est. 1RM)</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {prs.map((pr) => (
          <div
            key={pr.name}
            className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-ceiling dark:bg-richblack border border-celeste dark:border-laurel/20"
          >
            <img
              src={getMuscleImagePath(pr.muscle)}
              alt={pr.muscle}
              className="w-11 h-11 rounded-xl object-cover shrink-0 bg-richblack"
            />
            <div className="min-w-0">
              <div className="font-bold text-xs truncate">{pr.name}</div>
              <div className="text-sm font-black text-richblack dark:text-pear">
                {Math.round(pr.best1rm)} kg
              </div>
              <div className="text-[10px] text-laurel">
                {pr.maxWeight} kg × {pr.reps}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

import type { DailyProteinPoint } from "../../types/api";

interface SevenDayChartProps {
  points: DailyProteinPoint[];
}

export function SevenDayChart({ points }: SevenDayChartProps) {
  if (!points.length) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
        No protein logs yet in the last 7 days.
      </p>
    );
  }

  const maxVal = Math.max(
    100,
    ...points.map((p) => Math.max(p.protein_g, p.goal_g))
  );
  const goalG = points[points.length - 1]?.goal_g || 140;
  const goalLinePct = Math.min(100, (goalG / maxVal) * 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>7-Day Protein History</span>
        <span>Goal: {goalG}g</span>
      </div>

      <div className="relative h-36 pt-4">
        {/* Dashed Goal Reference Line */}
        <div
          className="absolute inset-x-0 border-t border-dashed border-emerald-500/60 pointer-events-none"
          style={{ bottom: `${goalLinePct * 0.78 + 20}%` }}
        />

        <div className="h-full grid grid-cols-7 gap-2 items-end">
          {points.map((pt) => {
            const heightPct = Math.max(4, Math.min(100, (pt.protein_g / maxVal) * 100));
            const dayLabel = new Date(`${pt.date}T12:00:00`).toLocaleDateString(undefined, {
              weekday: "short",
            });
            return (
              <div key={pt.date} className="h-full flex flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {Math.round(pt.protein_g)}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-300 ${
                      pt.hit_goal
                        ? "bg-emerald-500"
                        : pt.protein_g > 0
                        ? "bg-sky-500/75 dark:bg-sky-400/75"
                        : "bg-slate-200 dark:bg-slate-800"
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`${pt.date}: ${pt.protein_g}g / ${pt.goal_g}g`}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {dayLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

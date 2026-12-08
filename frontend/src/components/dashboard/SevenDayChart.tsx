import type { DailyProteinPoint } from "../../types/api";

interface SevenDayChartProps {
  points: DailyProteinPoint[];
}

export function SevenDayChart({ points }: SevenDayChartProps) {
  if (!points.length) {
    return (
      <p className="text-sm text-laurel py-4 text-center">
        No protein logs yet in the last 7 days.
      </p>
    );
  }

  const maxVal = Math.max(100, ...points.map((p) => Math.max(p.protein_g, p.goal_g)));
  const goalG = points[points.length - 1]?.goal_g || 140;
  const goalLinePct = Math.min(100, (goalG / maxVal) * 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-bold text-laurel">
        <span>7-Day Protein History</span>
        <span>Goal: {goalG}g</span>
      </div>

      <div className="relative h-36 pt-4">
        <div
          className="absolute inset-x-0 border-t border-dashed border-richblack/40 dark:border-pear/60 pointer-events-none"
          style={{ bottom: `${goalLinePct * 0.78 + 20}%` }}
        />

        <div className="h-full grid grid-cols-7 gap-2 items-end">
          {points.map((pt) => {
            const heightPct = Math.max(5, Math.min(100, (pt.protein_g / maxVal) * 100));
            const dayLabel = new Date(`${pt.date}T12:00:00`).toLocaleDateString(undefined, {
              weekday: "short",
            });
            return (
              <div key={pt.date} className="h-full flex flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-bold text-laurel">
                  {Math.round(pt.protein_g)}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-xl transition-all duration-300 ${
                      pt.hit_goal
                        ? "bg-pear"
                        : pt.protein_g > 0
                        ? "bg-laurel"
                        : "bg-celeste dark:bg-richcard-elevated"
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`${pt.date}: ${pt.protein_g}g / ${pt.goal_g}g`}
                  />
                </div>
                <span className="text-[11px] font-bold text-richblack/75 dark:text-ceiling/75">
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

interface SegmentedProteinBarProps {
  currentG: number;
  goalG: number;
}

/**
 * Protein-first segmented progress bar where each segment represents 10 g of protein.
 * Shows partial fill on the active segment and celebrates reaching or exceeding the goal.
 */
export function SegmentedProteinBar({ currentG, goalG }: SegmentedProteinBarProps) {
  const safeGoal = Math.max(10, goalG);
  const totalSegments = Math.max(1, Math.ceil(safeGoal / 10));
  const remaining = Math.max(0, Math.round((safeGoal - currentG) * 10) / 10);
  const pct = Math.min(100, Math.round((currentG / safeGoal) * 100));

  return (
    <div className="space-y-3" aria-label="Daily protein progress">
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Daily Protein
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-4xl font-black tracking-tight">
              {Math.round(currentG)}g
            </span>
            <span className="text-base font-semibold text-slate-500 dark:text-slate-400">
              / {safeGoal}g
            </span>
          </div>
        </div>

        <div className="text-right">
          {remaining > 0 ? (
            <>
              <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {remaining}g left
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {pct}% · 1 bar = 10g
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                Goal Hit!
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                +{Math.round(currentG - safeGoal)}g over · 1 bar = 10g
              </div>
            </>
          )}
        </div>
      </div>

      {/* Segmented bar: 1 segment per 10g */}
      <div
        role="progressbar"
        aria-valuenow={Math.round(currentG)}
        aria-valuemin={0}
        aria-valuemax={safeGoal}
        data-testid="segmented-protein-bar"
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${totalSegments}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: totalSegments }).map((_, idx) => {
          const segmentStart = idx * 10;
          const fillRatio = Math.max(0, Math.min(1, (currentG - segmentStart) / 10));
          return (
            <div
              key={idx}
              data-testid="protein-segment"
              className="h-4 rounded-sm bg-slate-200 dark:bg-slate-800 overflow-hidden"
              title={`${segmentStart + 10}g milestone`}
            >
              <div
                className={`h-full transition-all duration-300 ${
                  fillRatio >= 1 ? "bg-emerald-500" : "bg-emerald-400/80"
                }`}
                style={{ width: `${Math.round(fillRatio * 100)}%` }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

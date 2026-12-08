interface SegmentedProteinBarProps {
  currentG: number;
  goalG: number;
}

/**
 * Protein-first segmented progress bar where each segment represents 10 g of protein.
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
          <div className="text-[11px] font-black uppercase tracking-widest text-laurel">
            Daily Protein
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-4xl font-black tracking-tight">
              {Math.round(currentG)}g
            </span>
            <span className="text-base font-bold text-laurel">
              / {safeGoal}g
            </span>
          </div>
        </div>

        <div className="text-right">
          {remaining > 0 ? (
            <>
              <div className="text-lg font-black">{remaining}g left</div>
              <div className="text-xs font-semibold text-laurel">
                {pct}% · 1 bar = 10g
              </div>
            </>
          ) : (
            <>
              <div className="inline-block px-2.5 py-0.5 rounded-full bg-pear text-richblack text-sm font-black">
                Goal Hit!
              </div>
              <div className="text-xs font-semibold text-laurel mt-0.5">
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
              className="h-4 rounded-sm bg-celeste dark:bg-richcard-elevated overflow-hidden"
              title={`${segmentStart + 10}g milestone`}
            >
              <div
                className={`h-full transition-all duration-300 ${
                  fillRatio >= 1 ? "bg-pear" : "bg-pear/75"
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

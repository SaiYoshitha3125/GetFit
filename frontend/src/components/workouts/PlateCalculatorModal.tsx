import { useState } from "react";
import { Disc3, X } from "lucide-react";
import { calculateBarbellPlates } from "../../lib/planners";

interface PlateCalculatorModalProps {
  open: boolean;
  initialWeight?: number;
  onClose: () => void;
}

const PLATE_HEIGHT: Record<number, string> = {
  25: "h-20 bg-rose-500 text-white",
  20: "h-20 bg-pear text-richblack",
  15: "h-16 bg-amber-400 text-richblack",
  10: "h-14 bg-sky-400 text-richblack",
  5: "h-12 bg-ceiling text-richblack border border-celeste",
  2.5: "h-10 bg-laurel text-richblack",
  1.25: "h-8 bg-richcard-elevated text-ceiling",
};

export function PlateCalculatorModal({
  open,
  initialWeight = 80,
  onClose,
}: PlateCalculatorModalProps) {
  const [targetKg, setTargetKg] = useState(String(initialWeight));
  const [barKg, setBarKg] = useState(20);

  if (!open) return null;

  const parsedTarget = Math.max(barKg, Number(targetKg) || barKg);
  const { perSide, achievableKg } = calculateBarbellPlates(parsedTarget, barKg);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-richblack/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-3xl bg-ceiling-card dark:bg-richcard border border-celeste dark:border-laurel/20 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold">
            <Disc3 className="w-5 h-5 text-richblack dark:text-pear" />
            <span>Barbell Plate Calculator</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plate calculator"
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-celeste/60 dark:hover:bg-richcard-elevated cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-laurel mb-1">Target Weight (kg)</label>
            <input
              type="number"
              step="2.5"
              min={barKg}
              value={targetKg}
              onChange={(e) => setTargetKg(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-2xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack font-black text-lg text-center"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-laurel mb-1">Barbell</label>
            <select
              value={barKg}
              onChange={(e) => setBarKg(Number(e.target.value))}
              className="w-full min-h-[48px] px-3 rounded-2xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack font-bold text-sm"
            >
              <option value={20}>20 kg Olympic</option>
              <option value={15}>15 kg Women's</option>
              <option value={10}>10 kg EZ-Bar</option>
            </select>
          </div>
        </div>

        {/* Visual Barbell Sleeve */}
        <div className="rounded-2xl bg-richblack p-4 text-ceiling space-y-3">
          <div className="flex items-center justify-between text-xs text-laurel">
            <span>Load per side ({(achievableKg - barKg) / 2} kg/side)</span>
            <span className="font-extrabold text-pear">Total: {achievableKg} kg</span>
          </div>

          <div className="flex items-center justify-center gap-1 min-h-[88px]">
            <div className="w-12 h-3 rounded-l bg-laurel/80" />
            <div className="w-2.5 h-8 rounded bg-celeste" />
            {perSide.length === 0 ? (
              <span className="text-xs text-laurel px-3">Empty Bar ({barKg} kg)</span>
            ) : (
              perSide.flatMap((p) =>
                Array.from({ length: p.count }).map((_, i) => (
                  <div
                    key={`${p.kg}-${i}`}
                    className={`w-7 rounded-md flex items-center justify-center text-[10px] font-black shadow-xs ${
                      PLATE_HEIGHT[p.kg] ?? "h-12 bg-pear text-richblack"
                    }`}
                  >
                    {p.kg}
                  </div>
                ))
              )
            )}
            <div className="w-10 h-3 rounded-r bg-laurel/80" />
          </div>

          {perSide.length > 0 && (
            <div className="flex flex-wrap gap-1.5 justify-center">
              {perSide.map((p) => (
                <span
                  key={p.kg}
                  className="px-2.5 py-1 rounded-full bg-richcard-elevated text-xs font-bold text-ceiling"
                >
                  {p.count} × {p.kg} kg
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

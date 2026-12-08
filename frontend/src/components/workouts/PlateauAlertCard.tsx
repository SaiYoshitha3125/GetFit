import { useEffect, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { apiFetch } from "../../lib/api";
import type { PlateauFinding } from "../../types/api";
import { Card } from "../ui/Primitives";

interface PlateauAlertCardProps {
  refreshKey: number;
}

const STRATEGY_LABEL: Record<string, string> = {
  deload: "Deload Week",
  rep_range_change: "Rep-Range Shift",
  variation: "Exercise Variation",
};

export function PlateauAlertCard({ refreshKey }: PlateauAlertCardProps) {
  const [plateaus, setPlateaus] = useState<PlateauFinding[]>([]);

  useEffect(() => {
    apiFetch<PlateauFinding[]>("/api/v1/suggestions/plateaus")
      .then(setPlateaus)
      .catch(() => setPlateaus([]));
  }, [refreshKey]);

  if (!plateaus.length) return null;

  const handleDismiss = async (finding: PlateauFinding) => {
    if (finding.suggestion_id) {
      await apiFetch(`/api/v1/suggestions/${finding.suggestion_id}/dismiss`, {
        method: "POST",
      }).catch(() => {});
    }
    setPlateaus((prev) => prev.filter((p) => p.exercise_id !== finding.exercise_id));
  };

  return (
    <Card className="space-y-3 border-amber-500/40 bg-amber-500/5">
      <div className="flex items-center gap-2 font-extrabold text-sm text-amber-700 dark:text-amber-300">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>Plateau Detected ({plateaus.length})</span>
      </div>

      <div className="space-y-2.5">
        {plateaus.map((p) => (
          <div
            key={p.exercise_id}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm">{p.title}</div>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold shrink-0">
                {STRATEGY_LABEL[p.strategy] ?? p.strategy}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{p.reasoning}</p>
            <button
              type="button"
              onClick={() => void handleDismiss(p)}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Got it
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

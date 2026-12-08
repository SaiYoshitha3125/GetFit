import { useEffect, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { apiFetch, generateClientId } from "../../lib/api";
import { todayIsoDate } from "../../lib/goalCalculator";
import type { ProteinGapOption, ProteinGapResponse } from "../../types/api";
import { Card } from "../ui/Primitives";

interface ProteinGapCardProps {
  remainingG: number;
  refreshSignal: number;
  onLogged: () => void;
}

export function ProteinGapCard({ remainingG, refreshSignal, onLogged }: ProteinGapCardProps) {
  const [gapData, setGapData] = useState<ProteinGapResponse | null>(null);
  const [loggingName, setLoggingName] = useState<string | null>(null);

  useEffect(() => {
    if (remainingG < 10) {
      setGapData(null);
      return;
    }
    const today = todayIsoDate();
    apiFetch<ProteinGapResponse>(`/api/v1/suggestions/protein-gap?date=${today}`)
      .then(setGapData)
      .catch(() => setGapData(null));
  }, [remainingG, refreshSignal]);

  if (!gapData || gapData.suggestions.length === 0) return null;

  const handleLogOption = async (opt: ProteinGapOption) => {
    setLoggingName(opt.food_name);
    try {
      await apiFetch("/api/v1/food-logs", {
        method: "POST",
        body: JSON.stringify({
          client_id: generateClientId(),
          food_id: opt.food_id,
          food_name: opt.food_name,
          servings: opt.recommended_servings,
          protein_g: opt.protein_g,
          calories: opt.calories,
          carbs_g: opt.carbs_g,
          fat_g: opt.fat_g,
          meal_type: "snack",
          source: "gap_suggestion",
          logged_date: todayIsoDate(),
        }),
      });
      onLogged();
    } finally {
      setLoggingName(null);
    }
  };

  return (
    <Card className="space-y-3 border-emerald-500/30 bg-emerald-500/5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold text-sm">
          <Sparkles className="w-4 h-4 text-emerald-500" />
          <span>Close Your {Math.round(gapData.protein_remaining_g)}g Protein Gap</span>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 dark:bg-slate-800 capitalize">
          {gapData.diet_type.replace("_", "-")}
        </span>
      </div>

      <div className="space-y-2">
        {gapData.suggestions.map((opt) => (
          <div
            key={opt.food_name}
            className="flex items-start justify-between gap-2.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-sm">{opt.food_name}</span>
                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  +{opt.protein_g}g P
                </span>
                <span className="text-[11px] text-slate-500">
                  ({opt.recommended_servings}x · {Math.round(opt.calories)} kcal)
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{opt.reasoning}</p>
            </div>

            <button
              type="button"
              disabled={loggingName === opt.food_name}
              onClick={() => void handleLogOption(opt)}
              aria-label={`Log ${opt.food_name}`}
              className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

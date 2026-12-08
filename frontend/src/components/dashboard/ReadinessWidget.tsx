import { useState } from "react";
import { Activity } from "lucide-react";
import { todayIsoDate } from "../../lib/goalCalculator";
import { Card } from "../ui/Primitives";

interface ReadinessEntry {
  date: string;
  sleep: number; // 1-3
  energy: number; // 1-3
  soreness: number; // 1-3 (3 = fresh)
}

const READINESS_KEY = "getfit_readiness_v1";

function loadTodayReadiness(): ReadinessEntry | null {
  try {
    const raw = localStorage.getItem(READINESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReadinessEntry;
    return parsed.date === todayIsoDate() ? parsed : null;
  } catch {
    return null;
  }
}

export function ReadinessWidget() {
  const [entry, setEntry] = useState<ReadinessEntry | null>(loadTodayReadiness);

  const updateField = (field: "sleep" | "energy" | "soreness", value: number) => {
    const next: ReadinessEntry = {
      date: todayIsoDate(),
      sleep: entry?.sleep ?? 2,
      energy: entry?.energy ?? 2,
      soreness: entry?.soreness ?? 2,
      [field]: value,
    };
    setEntry(next);
    localStorage.setItem(READINESS_KEY, JSON.stringify(next));
  };

  const score = entry ? Math.round(((entry.sleep + entry.energy + entry.soreness) / 9) * 100) : null;
  const advice =
    score === null
      ? "Tap your sleep, energy, and freshness for a daily training cue."
      : score >= 80
      ? "Peak Readiness — great day to push for progressive overload or a PR."
      : score >= 55
      ? "Steady Readiness — stick to your planned sets and controlled tempo."
      : "Recovery Priority — lower load ~10%, drill form, and hit your protein + water targets.";

  const rows: Array<{
    key: "sleep" | "energy" | "soreness";
    label: string;
    opts: [string, string, string];
  }> = [
    { key: "sleep", label: "Sleep", opts: ["Low", "OK", "Great"] },
    { key: "energy", label: "Energy", opts: ["Tired", "Steady", "Fired Up"] },
    { key: "soreness", label: "Body", opts: ["Sore", "Mild", "Fresh"] },
  ];

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-extrabold text-sm">
          <Activity className="w-4 h-4 text-richblack dark:text-pear" />
          <span>Daily Readiness</span>
        </div>
        {score !== null && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-pear text-richblack">
            {score}% Ready
          </span>
        )}
      </div>

      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-4 gap-1.5 items-center">
            <span className="text-xs font-bold text-laurel">{r.label}</span>
            {r.opts.map((opt, idx) => {
              const val = idx + 1;
              const active = entry?.[r.key] === val;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => updateField(r.key, val)}
                  className={`min-h-[34px] rounded-xl text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? "bg-pear text-richblack"
                      : "bg-celeste/55 dark:bg-richcard-elevated text-richblack/80 dark:text-ceiling/80"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <p className="text-xs text-laurel">{advice}</p>
    </Card>
  );
}

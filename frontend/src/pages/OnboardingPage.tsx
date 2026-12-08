import { useState, type FormEvent } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../lib/api";
import { calculateGoalPreview } from "../lib/goalCalculator";
import type { ActivityLevel, DietType, GoalType, User } from "../types/api";
import { Button, Card, DisclaimerBanner, ErrorBanner } from "../components/ui/Primitives";

const GOALS: Array<{ id: GoalType; title: string; subtitle: string }> = [
  { id: "build", title: "Build Muscle", subtitle: "1.8+ g/kg · Lean surplus" },
  { id: "maintain", title: "Maintain", subtitle: "1.6+ g/kg · Body recomp" },
  { id: "lose", title: "Lose Fat", subtitle: "2.0+ g/kg · Protect muscle" },
];

const ACTIVITIES: Array<{ id: ActivityLevel; label: string; desc: string }> = [
  { id: "sedentary", label: "Sedentary", desc: "Desk job, minimal lifting" },
  { id: "light", label: "Light", desc: "1–2 workouts / week" },
  { id: "moderate", label: "Moderate", desc: "3–4 workouts / week" },
  { id: "active", label: "Active", desc: "5–6 workouts / week" },
  { id: "very_active", label: "Very Active", desc: "Daily intense training" },
];

const DIETS: Array<{ id: DietType; label: string }> = [
  { id: "non_veg", label: "Non-Veg" },
  { id: "veg", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
];

export function OnboardingPage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [weightKg, setWeightKg] = useState<string>(String(user?.weight_kg ?? 75));
  const [goalType, setGoalType] = useState<GoalType>("build");
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("moderate");
  const [dietType, setDietType] = useState<DietType>("non_veg");
  const [useCustomProtein, setUseCustomProtein] = useState(false);
  const [customProtein, setCustomProtein] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedWeight = Number(weightKg) || 75;
  const parsedCustom = useCustomProtein && Number(customProtein) ? Number(customProtein) : null;
  const preview = calculateGoalPreview(parsedWeight, goalType, activityLevel, parsedCustom);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (parsedWeight <= 25 || parsedWeight > 350) {
      setError("Please enter a body weight between 26 kg and 350 kg.");
      return;
    }
    setSaving(true);
    try {
      const updated = await apiFetch<User>("/api/v1/onboarding", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          weight_kg: parsedWeight,
          goal_type: goalType,
          activity_level: activityLevel,
          diet_type: dietType,
          custom_protein_g: parsedCustom,
        }),
      });
      setUser(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save onboarding profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen px-4 py-6 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-lg mx-auto space-y-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" /> Personalized Setup
          </span>
          <h1 className="text-2xl font-black tracking-tight mt-1">Set Your Daily Protein Goal</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            We compute a starting target in g/kg and let you adjust it anytime.
          </p>
        </div>

        {error && <ErrorBanner message={error} />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Card className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1">Your Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Body Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min={26}
                  max={350}
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Primary Goal</label>
              <div className="grid grid-cols-3 gap-2">
                {GOALS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoalType(g.id)}
                    className={`min-h-[68px] p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      goalType === g.id
                        ? "border-emerald-500 bg-emerald-500/10"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="font-bold text-sm">{g.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {g.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Activity Level</label>
              <div className="space-y-2">
                {ACTIVITIES.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setActivityLevel(a.id)}
                    className={`w-full min-h-[48px] px-3.5 py-2 rounded-xl border flex items-center justify-between text-left transition cursor-pointer ${
                      activityLevel === a.id
                        ? "border-emerald-500 bg-emerald-500/10"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <span className="font-semibold text-sm">{a.label}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{a.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Diet Preference</label>
              <div className="grid grid-cols-3 gap-2">
                {DIETS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDietType(d.id)}
                    className={`min-h-[48px] rounded-xl border font-semibold text-sm transition cursor-pointer ${
                      dietType === d.id
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Live Calculated Goal Preview + Editable Override */}
          <Card className="border-emerald-500/40 bg-emerald-500/5 space-y-3">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Daily Protein Target
                </div>
                <div className="text-4xl font-black mt-0.5">
                  {preview.daily_protein_g}
                  <span className="text-lg font-semibold text-slate-500 dark:text-slate-400 ml-1">
                    g / day
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {preview.protein_per_kg} g/kg
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">{preview.reasoning}</p>

            <div className="grid grid-cols-4 gap-2 pt-1 text-center text-xs">
              <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 p-2">
                <div className="text-slate-500">Calories</div>
                <div className="font-bold">{preview.daily_calories}</div>
              </div>
              <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 p-2">
                <div className="text-slate-500">Carbs</div>
                <div className="font-bold">{preview.daily_carbs_g}g</div>
              </div>
              <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 p-2">
                <div className="text-slate-500">Fat</div>
                <div className="font-bold">{preview.daily_fat_g}g</div>
              </div>
              <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 p-2">
                <div className="text-slate-500">Water</div>
                <div className="font-bold">{(preview.water_target_ml / 1000).toFixed(2)}L</div>
              </div>
            </div>

            <div className="pt-2 border-t border-emerald-500/20">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomProtein}
                  onChange={(e) => {
                    setUseCustomProtein(e.target.checked);
                    if (e.target.checked && !customProtein) {
                      setCustomProtein(String(preview.daily_protein_g));
                    }
                  }}
                  className="w-5 h-5 accent-emerald-500"
                />
                Edit my daily protein target manually
              </label>

              {useCustomProtein && (
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="number"
                    min={30}
                    max={400}
                    value={customProtein}
                    onChange={(e) => setCustomProtein(e.target.value)}
                    className="w-32 min-h-[48px] px-3 rounded-xl border border-emerald-500 bg-white dark:bg-slate-950 font-bold"
                  />
                  <span className="text-sm text-slate-500">grams / day</span>
                </div>
              )}
            </div>
          </Card>

          <Button type="submit" fullWidth disabled={saving}>
            <CheckCircle2 className="w-5 h-5" />
            {saving ? "Saving your plan..." : "Confirm Goal & Open Dashboard"}
          </Button>
        </form>

        <DisclaimerBanner />
      </div>
    </div>
  );
}

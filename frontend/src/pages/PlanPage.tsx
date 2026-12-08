import { useState } from "react";
import {
  Calendar,
  Check,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiFetch, generateClientId } from "../lib/api";
import { todayIsoDate } from "../lib/goalCalculator";
import {
  createPresetWorkoutPlan,
  findExerciseById,
  generateDailyDietPlan,
  getDietCompatibleFoods,
  getMuscleImagePath,
  loadDietPlan,
  loadWorkoutPlan,
  saveDietPlan,
  saveWorkoutPlan,
  type DailyDietPlan,
  type PlannedExercise,
  type SplitPresetId,
  type WorkoutPlan,
} from "../lib/planners";
import { BUNDLED_EXERCISES } from "../lib/seedData";
import type { DietType } from "../types/api";
import { Button, Card } from "../components/ui/Primitives";

interface PlanPageProps {
  onStartPlannedWorkout: (title: string, exercises: PlannedExercise[]) => void;
  onMealLogged: () => void;
}

const SPLITS: Array<{ id: SplitPresetId; label: string; sub: string }> = [
  { id: "upper_lower", label: "Upper / Lower", sub: "4 days/wk" },
  { id: "ppl", label: "Push / Pull / Legs", sub: "6 days/wk" },
  { id: "full_body", label: "Full Body", sub: "3 days/wk" },
];

export function PlanPage({ onStartPlannedWorkout, onMealLogged }: PlanPageProps) {
  const { user } = useAuth();
  const [section, setSection] = useState<"workout" | "diet">("workout");

  // Workout planner state
  const [workoutPlan, setWorkoutPlan] = useState<WorkoutPlan>(loadWorkoutPlan);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [addExId, setAddExId] = useState(BUNDLED_EXERCISES[0].id);

  // Diet planner state
  const targetProtein = user?.active_goal?.daily_protein_g ?? 140;
  const [dietType, setDietType] = useState<DietType>(user?.diet_type ?? "non_veg");
  const [dietPlan, setDietPlan] = useState<DailyDietPlan>(() =>
    loadDietPlan(user?.diet_type ?? "non_veg", targetProtein)
  );
  const [seedCounter, setSeedCounter] = useState(1);
  const [loggedSlot, setLoggedSlot] = useState<string | null>(null);

  const activeDay = workoutPlan.days[selectedDayIdx] ?? workoutPlan.days[0];

  const handleSwitchSplit = (splitId: SplitPresetId) => {
    const next = createPresetWorkoutPlan(splitId);
    setWorkoutPlan(next);
    setSelectedDayIdx(0);
    saveWorkoutPlan(next);
  };

  const handleSwapExercise = (exIndex: number, newExerciseId: string) => {
    const next: WorkoutPlan = {
      ...workoutPlan,
      days: workoutPlan.days.map((d, idx) =>
        idx === selectedDayIdx
          ? {
              ...d,
              exercises: d.exercises.map((ex, i) =>
                i === exIndex ? { ...ex, exercise_id: newExerciseId } : ex
              ),
            }
          : d
      ),
    };
    setWorkoutPlan(next);
    saveWorkoutPlan(next);
  };

  const handleRemoveExercise = (exIndex: number) => {
    const next: WorkoutPlan = {
      ...workoutPlan,
      days: workoutPlan.days.map((d, idx) =>
        idx === selectedDayIdx
          ? { ...d, exercises: d.exercises.filter((_, i) => i !== exIndex) }
          : d
      ),
    };
    setWorkoutPlan(next);
    saveWorkoutPlan(next);
  };

  const handleAddExercise = () => {
    const next: WorkoutPlan = {
      ...workoutPlan,
      days: workoutPlan.days.map((d, idx) =>
        idx === selectedDayIdx
          ? {
              ...d,
              exercises: [...d.exercises, { exercise_id: addExId, sets: 3, reps: "8–12" }],
            }
          : d
      ),
    };
    setWorkoutPlan(next);
    saveWorkoutPlan(next);
  };

  const handleChangeDietType = (nextDiet: DietType) => {
    setDietType(nextDiet);
    const fresh = generateDailyDietPlan(nextDiet, targetProtein, 0);
    setDietPlan(fresh);
    saveDietPlan(fresh);
  };

  const handleRegenerateDiet = () => {
    const nextSeed = seedCounter + 1;
    setSeedCounter(nextSeed);
    const fresh = generateDailyDietPlan(dietType, targetProtein, nextSeed);
    setDietPlan(fresh);
    saveDietPlan(fresh);
  };

  const handleSwapMealFood = (slotIdx: number, foodName: string) => {
    const pool = getDietCompatibleFoods(dietType);
    const picked = pool.find((f) => f.name === foodName);
    if (!picked) return;
    const next: DailyDietPlan = {
      ...dietPlan,
      meals: dietPlan.meals.map((m, idx) => {
        if (idx !== slotIdx) return m;
        const mult = m.servings;
        return {
          ...m,
          foodName: picked.name,
          servingLabel: picked.serving_label,
          protein_g: Math.round(picked.protein_g * mult * 10) / 10,
          calories: Math.round(picked.calories * mult),
          carbs_g: Math.round(picked.carbs_g * mult * 10) / 10,
          fat_g: Math.round(picked.fat_g * mult * 10) / 10,
          diet_type: picked.diet_type,
        };
      }),
    };
    setDietPlan(next);
    saveDietPlan(next);
  };

  const handleAdjustMealServings = (slotIdx: number, delta: number) => {
    const pool = getDietCompatibleFoods(dietType);
    const next: DailyDietPlan = {
      ...dietPlan,
      meals: dietPlan.meals.map((m, idx) => {
        if (idx !== slotIdx) return m;
        const base = pool.find((f) => f.name === m.foodName);
        const nextServings = Math.max(0.5, Math.min(3, Math.round((m.servings + delta) * 2) / 2));
        if (!base) return { ...m, servings: nextServings };
        return {
          ...m,
          servings: nextServings,
          protein_g: Math.round(base.protein_g * nextServings * 10) / 10,
          calories: Math.round(base.calories * nextServings),
          carbs_g: Math.round(base.carbs_g * nextServings * 10) / 10,
          fat_g: Math.round(base.fat_g * nextServings * 10) / 10,
        };
      }),
    };
    setDietPlan(next);
    saveDietPlan(next);
  };

  const handleLogPlannedMeal = async (slotIdx: number) => {
    const meal = dietPlan.meals[slotIdx];
    setLoggedSlot(`${slotIdx}`);
    try {
      await apiFetch("/api/v1/food-logs", {
        method: "POST",
        body: JSON.stringify({
          client_id: generateClientId(),
          food_name: meal.foodName,
          servings: meal.servings,
          protein_g: meal.protein_g,
          calories: meal.calories,
          carbs_g: meal.carbs_g,
          fat_g: meal.fat_g,
          meal_type: meal.mealType,
          source: "diet_plan",
          logged_date: todayIsoDate(),
        }),
      });
      onMealLogged();
    } finally {
      window.setTimeout(() => setLoggedSlot(null), 1200);
    }
  };

  const plannedProteinTotal =
    Math.round(dietPlan.meals.reduce((s, m) => s + m.protein_g, 0) * 10) / 10;
  const plannedCaloriesTotal = Math.round(dietPlan.meals.reduce((s, m) => s + m.calories, 0));
  const compatibleFoods = getDietCompatibleFoods(dietType);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Plan Studio</h1>
        <p className="text-xs text-laurel">
          Customize your weekly workout split and build a high-protein daily diet plan.
        </p>
      </div>

      {/* Top Segmented Switcher: Workout Plan vs Diet Plan */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-celeste/60 dark:bg-richcard border border-celeste dark:border-laurel/20">
        <button
          type="button"
          onClick={() => setSection("workout")}
          className={`min-h-[44px] rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            section === "workout"
              ? "bg-pear text-richblack shadow-xs"
              : "text-richblack/70 dark:text-laurel"
          }`}
        >
          <Calendar className="w-4 h-4" /> Workout Plan
        </button>
        <button
          type="button"
          onClick={() => setSection("diet")}
          className={`min-h-[44px] rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            section === "diet"
              ? "bg-pear text-richblack shadow-xs"
              : "text-richblack/70 dark:text-laurel"
          }`}
        >
          <UtensilsCrossed className="w-4 h-4" /> Diet Plan
        </button>
      </div>

      {section === "workout" ? (
        <div className="space-y-4">
          {/* Split Preset Selector */}
          <div className="grid grid-cols-3 gap-2">
            {SPLITS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => handleSwitchSplit(sp.id)}
                className={`min-h-[60px] p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                  workoutPlan.splitId === sp.id
                    ? "border-pear bg-pear/20 dark:bg-pear/15"
                    : "border-celeste dark:border-laurel/20 bg-ceiling-card dark:bg-richcard"
                }`}
              >
                <div className="font-extrabold text-xs leading-tight">{sp.label}</div>
                <div className="text-[11px] text-laurel mt-0.5">{sp.sub}</div>
              </button>
            ))}
          </div>

          {/* Day Selector Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {workoutPlan.days.map((d, idx) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-extrabold shrink-0 transition cursor-pointer ${
                  selectedDayIdx === idx
                    ? "bg-richblack text-pear dark:bg-pear dark:text-richblack"
                    : "bg-ceiling-card dark:bg-richcard border border-celeste dark:border-laurel/20 text-richblack/75 dark:text-laurel"
                }`}
              >
                {d.dayLabel}
              </button>
            ))}
          </div>

          {/* Active Day Exercises with Muscle Diagrams & Swap Controls */}
          {activeDay && (
            <Card className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-black text-base">{activeDay.dayLabel}</h2>
                  <p className="text-xs text-laurel">{activeDay.focus}</p>
                </div>
                <Button
                  type="button"
                  onClick={() => onStartPlannedWorkout(activeDay.dayLabel, activeDay.exercises)}
                  className="min-h-[40px] px-3 text-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Start
                </Button>
              </div>

              <div className="space-y-2.5">
                {activeDay.exercises.map((item, idx) => {
                  const ex = findExerciseById(item.exercise_id);
                  if (!ex) return null;
                  const sameMuscleAlternatives = BUNDLED_EXERCISES.filter(
                    (c) => c.primary_muscle === ex.primary_muscle
                  );
                  return (
                    <div
                      key={`${item.exercise_id}-${idx}`}
                      className="flex items-center gap-3 p-2.5 rounded-2xl bg-ceiling dark:bg-richblack border border-celeste dark:border-laurel/20"
                    >
                      <img
                        src={getMuscleImagePath(ex.primary_muscle)}
                        alt={`${ex.primary_muscle} targeted`}
                        className="w-14 h-14 rounded-xl object-cover shrink-0 bg-richblack border border-laurel/20"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-pear/25 text-richblack dark:text-pear">
                            {ex.primary_muscle}
                          </span>
                          <span className="text-xs font-bold text-laurel">
                            {item.sets} × {item.reps}
                          </span>
                        </div>
                        <select
                          aria-label={`Swap ${ex.name}`}
                          value={item.exercise_id}
                          onChange={(e) => handleSwapExercise(idx, e.target.value)}
                          className="w-full text-xs font-extrabold bg-transparent focus:outline-none truncate cursor-pointer"
                        >
                          {sameMuscleAlternatives.map((alt) => (
                            <option
                              key={alt.id}
                              value={alt.id}
                              className="bg-ceiling-card dark:bg-richcard text-richblack dark:text-ceiling"
                            >
                              {alt.name} ({alt.equipment})
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveExercise(idx)}
                        aria-label={`Remove ${ex.name}`}
                        className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-laurel hover:text-rose-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Add Exercise to This Day */}
              <div className="pt-2 border-t border-celeste dark:border-laurel/20 flex gap-2">
                <select
                  value={addExId}
                  onChange={(e) => setAddExId(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack text-xs font-bold"
                >
                  {BUNDLED_EXERCISES.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.primary_muscle})
                    </option>
                  ))}
                </select>
                <Button type="button" variant="secondary" onClick={handleAddExercise}>
                  <Plus className="w-4 h-4" /> Add
                </Button>
              </div>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Diet Type + Summary */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-laurel">
                  Planned Daily Protein
                </div>
                <div className="text-2xl font-black">
                  {plannedProteinTotal}g
                  <span className="text-sm font-semibold text-laurel ml-1">
                    / {targetProtein}g target
                  </span>
                </div>
                <div className="text-xs text-laurel">{plannedCaloriesTotal} kcal total</div>
              </div>
              <button
                type="button"
                onClick={handleRegenerateDiet}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-pear text-richblack text-xs font-extrabold cursor-pointer active:scale-95 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Shuffle
              </button>
            </div>

            <div className="h-2.5 rounded-full bg-celeste dark:bg-richcard-elevated overflow-hidden">
              <div
                className="h-full bg-pear rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((plannedProteinTotal / Math.max(1, targetProtein)) * 100))}%`,
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["non_veg", "Non-Veg"],
                  ["veg", "Vegetarian"],
                  ["vegan", "Vegan"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleChangeDietType(id)}
                  className={`min-h-[40px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    dietType === id
                      ? "bg-richblack text-pear dark:bg-pear dark:text-richblack"
                      : "bg-celeste/55 dark:bg-richcard-elevated text-richblack/75 dark:text-laurel"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Card>

          {/* 4 Editable Meal Slots */}
          <div className="space-y-2.5">
            {dietPlan.meals.map((meal, idx) => (
              <Card key={meal.mealType} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-pear/25 text-richblack dark:text-pear">
                    {meal.mealType}
                  </span>
                  <span className="text-sm font-black">
                    {meal.protein_g}g P{" "}
                    <span className="text-xs font-semibold text-laurel">· {meal.calories} kcal</span>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-laurel shrink-0" />
                  <select
                    aria-label={`Change ${meal.mealType} food`}
                    value={meal.foodName}
                    onChange={(e) => handleSwapMealFood(idx, e.target.value)}
                    className="flex-1 min-h-[40px] px-2.5 rounded-xl border border-celeste dark:border-laurel/25 bg-ceiling dark:bg-richblack text-xs font-extrabold"
                  >
                    {compatibleFoods.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name} ({f.protein_g}g P / {f.serving_label})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAdjustMealServings(idx, -0.5)}
                      className="w-9 h-9 rounded-xl bg-celeste/60 dark:bg-richcard-elevated font-black cursor-pointer"
                    >
                      −
                    </button>
                    <span className="text-xs font-bold min-w-[74px] text-center">
                      {meal.servings}× serving
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustMealServings(idx, 0.5)}
                      className="w-9 h-9 rounded-xl bg-celeste/60 dark:bg-richcard-elevated font-black cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleLogPlannedMeal(idx)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-pear text-richblack text-xs font-extrabold active:scale-95 transition cursor-pointer"
                  >
                    {loggedSlot === `${idx}` ? (
                      <>
                        <Check className="w-4 h-4" /> Logged!
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" /> Log Meal
                      </>
                    )}
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

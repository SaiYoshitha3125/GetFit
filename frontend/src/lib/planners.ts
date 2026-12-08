import { BUNDLED_EXERCISES, BUNDLED_STAPLE_FOODS } from "./seedData";
import type { DietType, Exercise, FoodSearchItem, MealType } from "../types/api";

export type SplitPresetId = "ppl" | "upper_lower" | "full_body";

export interface PlannedExercise {
  exercise_id: string;
  sets: number;
  reps: string;
}

export interface PlannedWorkoutDay {
  id: string;
  dayLabel: string;
  focus: string;
  exercises: PlannedExercise[];
}

export interface WorkoutPlan {
  splitId: SplitPresetId;
  splitName: string;
  days: PlannedWorkoutDay[];
}

export interface PlannedMealSlot {
  mealType: MealType;
  foodName: string;
  servings: number;
  servingLabel: string;
  protein_g: number;
  calories: number;
  carbs_g: number;
  fat_g: number;
  diet_type: DietType;
}

export interface DailyDietPlan {
  dietType: DietType;
  targetProteinG: number;
  meals: PlannedMealSlot[];
}

const WORKOUT_PLAN_KEY = "getfit_workout_plan_v1";
const DIET_PLAN_KEY = "getfit_diet_plan_v1";

const EX_BY_SLUG = new Map(BUNDLED_EXERCISES.map((e) => [e.slug, e]));

function exId(slug: string): string {
  return EX_BY_SLUG.get(slug)?.id ?? BUNDLED_EXERCISES[0].id;
}

export function getMuscleImagePath(primaryMuscle: string): string {
  const key = primaryMuscle.toLowerCase();
  const supported = new Set([
    "chest",
    "back",
    "legs",
    "glutes",
    "shoulders",
    "biceps",
    "triceps",
    "core",
  ]);
  return `/muscles/${supported.has(key) ? key : "chest"}.jpg`;
}

export function createPresetWorkoutPlan(splitId: SplitPresetId): WorkoutPlan {
  if (splitId === "ppl") {
    return {
      splitId: "ppl",
      splitName: "Push / Pull / Legs (6-Day)",
      days: [
        {
          id: "ppl-push",
          dayLabel: "Day 1 · Push",
          focus: "Chest, Shoulders & Triceps",
          exercises: [
            { exercise_id: exId("barbell-bench-press"), sets: 4, reps: "6–8" },
            { exercise_id: exId("incline-dumbbell-press"), sets: 3, reps: "8–10" },
            { exercise_id: exId("seated-dumbbell-shoulder-press"), sets: 3, reps: "8–10" },
            { exercise_id: exId("dumbbell-lateral-raise"), sets: 3, reps: "12–15" },
            { exercise_id: exId("cable-tricep-pushdown"), sets: 3, reps: "10–12" },
          ],
        },
        {
          id: "ppl-pull",
          dayLabel: "Day 2 · Pull",
          focus: "Back, Rear Delts & Biceps",
          exercises: [
            { exercise_id: exId("pull-up"), sets: 3, reps: "6–10" },
            { exercise_id: exId("barbell-bent-over-row"), sets: 4, reps: "6–8" },
            { exercise_id: exId("seated-cable-row"), sets: 3, reps: "10–12" },
            { exercise_id: exId("face-pull"), sets: 3, reps: "15" },
            { exercise_id: exId("incline-dumbbell-curl"), sets: 3, reps: "10–12" },
          ],
        },
        {
          id: "ppl-legs",
          dayLabel: "Day 3 · Legs",
          focus: "Quads, Hamstrings, Glutes & Core",
          exercises: [
            { exercise_id: exId("barbell-back-squat"), sets: 4, reps: "6–8" },
            { exercise_id: exId("romanian-deadlift"), sets: 3, reps: "8–10" },
            { exercise_id: exId("bulgarian-split-squat"), sets: 3, reps: "10 / leg" },
            { exercise_id: exId("leg-curl-machine"), sets: 3, reps: "12" },
            { exercise_id: exId("hanging-knee-raise"), sets: 3, reps: "12–15" },
          ],
        },
      ],
    };
  }

  if (splitId === "full_body") {
    return {
      splitId: "full_body",
      splitName: "Full Body (3-Day)",
      days: [
        {
          id: "fb-a",
          dayLabel: "Day 1 · Full Body A",
          focus: "Squat, Press & Row",
          exercises: [
            { exercise_id: exId("barbell-back-squat"), sets: 3, reps: "6–8" },
            { exercise_id: exId("barbell-bench-press"), sets: 3, reps: "6–8" },
            { exercise_id: exId("barbell-bent-over-row"), sets: 3, reps: "8–10" },
            { exercise_id: exId("dumbbell-lateral-raise"), sets: 3, reps: "12–15" },
            { exercise_id: exId("forearm-plank"), sets: 3, reps: "45s" },
          ],
        },
        {
          id: "fb-b",
          dayLabel: "Day 2 · Full Body B",
          focus: "Hinge, Overhead & Pull-Down",
          exercises: [
            { exercise_id: exId("romanian-deadlift"), sets: 3, reps: "8–10" },
            { exercise_id: exId("overhead-barbell-press"), sets: 3, reps: "6–8" },
            { exercise_id: exId("lat-pulldown"), sets: 3, reps: "8–12" },
            { exercise_id: exId("walking-lunges"), sets: 3, reps: "10 / leg" },
            { exercise_id: exId("hammer-curl"), sets: 3, reps: "10–12" },
          ],
        },
        {
          id: "fb-c",
          dayLabel: "Day 3 · Full Body C",
          focus: "Glutes, Incline & Arms",
          exercises: [
            { exercise_id: exId("goblet-squat"), sets: 3, reps: "10–12" },
            { exercise_id: exId("incline-dumbbell-press"), sets: 3, reps: "8–10" },
            { exercise_id: exId("one-arm-dumbbell-row"), sets: 3, reps: "10 / arm" },
            { exercise_id: exId("barbell-hip-thrust"), sets: 3, reps: "10" },
            { exercise_id: exId("overhead-cable-tricep-extension"), sets: 3, reps: "12" },
          ],
        },
      ],
    };
  }

  return {
    splitId: "upper_lower",
    splitName: "Upper / Lower (4-Day)",
    days: [
      {
        id: "ul-upper-a",
        dayLabel: "Day 1 · Upper Strength",
        focus: "Chest, Back & Shoulders",
        exercises: [
          { exercise_id: exId("barbell-bench-press"), sets: 4, reps: "6–8" },
          { exercise_id: exId("barbell-bent-over-row"), sets: 4, reps: "6–8" },
          { exercise_id: exId("seated-dumbbell-shoulder-press"), sets: 3, reps: "8–10" },
          { exercise_id: exId("lat-pulldown"), sets: 3, reps: "10" },
          { exercise_id: exId("barbell-bicep-curl"), sets: 3, reps: "10–12" },
        ],
      },
      {
        id: "ul-lower-a",
        dayLabel: "Day 2 · Lower Strength",
        focus: "Quads, Hamstrings & Glutes",
        exercises: [
          { exercise_id: exId("barbell-back-squat"), sets: 4, reps: "6–8" },
          { exercise_id: exId("romanian-deadlift"), sets: 3, reps: "8–10" },
          { exercise_id: exId("leg-press"), sets: 3, reps: "10–12" },
          { exercise_id: exId("standing-calf-raise"), sets: 3, reps: "15" },
          { exercise_id: exId("dead-bug"), sets: 3, reps: "12 / side" },
        ],
      },
      {
        id: "ul-upper-b",
        dayLabel: "Day 3 · Upper Hypertrophy",
        focus: "Incline, Rows & Arms",
        exercises: [
          { exercise_id: exId("incline-dumbbell-press"), sets: 3, reps: "8–12" },
          { exercise_id: exId("chest-supported-row"), sets: 3, reps: "10–12" },
          { exercise_id: exId("cable-chest-fly"), sets: 3, reps: "12–15" },
          { exercise_id: exId("dumbbell-lateral-raise"), sets: 3, reps: "12–15" },
          { exercise_id: exId("cable-tricep-pushdown"), sets: 3, reps: "12" },
        ],
      },
      {
        id: "ul-lower-b",
        dayLabel: "Day 4 · Lower Hypertrophy",
        focus: "Glutes, Unilateral & Core",
        exercises: [
          { exercise_id: exId("barbell-hip-thrust"), sets: 4, reps: "8–10" },
          { exercise_id: exId("bulgarian-split-squat"), sets: 3, reps: "10 / leg" },
          { exercise_id: exId("leg-extension-machine"), sets: 3, reps: "12–15" },
          { exercise_id: exId("leg-curl-machine"), sets: 3, reps: "12–15" },
          { exercise_id: exId("cable-woodchop"), sets: 3, reps: "12 / side" },
        ],
      },
    ],
  };
}

export function loadWorkoutPlan(): WorkoutPlan {
  try {
    const raw = localStorage.getItem(WORKOUT_PLAN_KEY);
    if (raw) return JSON.parse(raw) as WorkoutPlan;
  } catch {
    // Fallback to preset
  }
  const initial = createPresetWorkoutPlan("upper_lower");
  saveWorkoutPlan(initial);
  return initial;
}

export function saveWorkoutPlan(plan: WorkoutPlan): void {
  localStorage.setItem(WORKOUT_PLAN_KEY, JSON.stringify(plan));
}

const DIET_COMPATIBLE: Record<DietType, DietType[]> = {
  vegan: ["vegan"],
  veg: ["vegan", "veg"],
  non_veg: ["vegan", "veg", "non_veg"],
};

export function getDietCompatibleFoods(dietType: DietType): FoodSearchItem[] {
  const allowed = new Set(DIET_COMPATIBLE[dietType]);
  return BUNDLED_STAPLE_FOODS.filter((f) => allowed.has(f.diet_type)).sort(
    (a, b) => b.protein_g - a.protein_g
  );
}

/**
 * Generates a balanced 4-meal high-protein daily diet plan targeting `targetProteinG`.
 */
export function generateDailyDietPlan(
  dietType: DietType,
  targetProteinG: number,
  seedOffset = 0
): DailyDietPlan {
  const pool = getDietCompatibleFoods(dietType);
  const mealTypes: MealType[] = ["breakfast", "lunch", "snack", "dinner"];
  const weights = [0.25, 0.3, 0.15, 0.3];

  const meals: PlannedMealSlot[] = mealTypes.map((mealType, idx) => {
    const item = pool[(idx + seedOffset) % pool.length];
    const desiredProtein = targetProteinG * weights[idx];
    const rawMult = desiredProtein / Math.max(5, item.protein_g);
    const mult = Math.max(0.5, Math.min(2.5, Math.round(rawMult * 2) / 2));

    return {
      mealType,
      foodName: item.name,
      servings: mult,
      servingLabel: item.serving_label,
      protein_g: Math.round(item.protein_g * mult * 10) / 10,
      calories: Math.round(item.calories * mult),
      carbs_g: Math.round(item.carbs_g * mult * 10) / 10,
      fat_g: Math.round(item.fat_g * mult * 10) / 10,
      diet_type: item.diet_type,
    };
  });

  return { dietType, targetProteinG, meals };
}

export function loadDietPlan(dietType: DietType, targetProteinG: number): DailyDietPlan {
  try {
    const raw = localStorage.getItem(DIET_PLAN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyDietPlan;
      if (parsed.dietType === dietType && parsed.meals?.length === 4) {
        return parsed;
      }
    }
  } catch {
    // Regenerate below
  }
  const fresh = generateDailyDietPlan(dietType, targetProteinG);
  saveDietPlan(fresh);
  return fresh;
}

export function saveDietPlan(plan: DailyDietPlan): void {
  localStorage.setItem(DIET_PLAN_KEY, JSON.stringify(plan));
}

export function findExerciseById(id: string): Exercise | undefined {
  return BUNDLED_EXERCISES.find((e) => e.id === id);
}

/**
 * Compute per-side Olympic barbell plates for a given target weight in kg.
 */
export function calculateBarbellPlates(
  targetKg: number,
  barKg = 20
): { perSide: Array<{ kg: number; count: number }>; achievableKg: number } {
  const plateSizes = [25, 20, 15, 10, 5, 2.5, 1.25];
  if (targetKg <= barKg) {
    return { perSide: [], achievableKg: barKg };
  }
  let remainingPerSide = (targetKg - barKg) / 2;
  const perSide: Array<{ kg: number; count: number }> = [];
  let loadedPerSide = 0;

  for (const plate of plateSizes) {
    const count = Math.floor((remainingPerSide + 0.001) / plate);
    if (count > 0) {
      perSide.push({ kg: plate, count });
      remainingPerSide -= count * plate;
      loadedPerSide += count * plate;
    }
  }

  return {
    perSide,
    achievableKg: Math.round((barKg + loadedPerSide * 2) * 100) / 100,
  };
}

import type { ActivityLevel, GoalType } from "../types/api";

const GOAL_BASE_G_PER_KG: Record<GoalType, number> = {
  maintain: 1.6,
  build: 1.8,
  lose: 2.0,
};

const ACTIVITY_BONUS_G_PER_KG: Record<ActivityLevel, number> = {
  sedentary: 0.0,
  light: 0.05,
  moderate: 0.1,
  active: 0.2,
  very_active: 0.25,
};

const ACTIVITY_KCAL_PER_KG: Record<ActivityLevel, number> = {
  sedentary: 28,
  light: 31,
  moderate: 34,
  active: 37,
  very_active: 40,
};

const GOAL_KCAL_DELTA: Record<GoalType, number> = {
  build: 250,
  maintain: 0,
  lose: -350,
};

export interface GoalPreview {
  daily_protein_g: number;
  protein_per_kg: number;
  daily_calories: number;
  daily_carbs_g: number;
  daily_fat_g: number;
  water_target_ml: number;
  reasoning: string;
}

/**
 * Mirrors backend/app/services/goal_calculator.py so onboarding gives instant
 * zero-latency feedback (even offline) before persisting to the API.
 */
export function calculateGoalPreview(
  weightKg: number,
  goalType: GoalType,
  activityLevel: ActivityLevel,
  customProteinG?: number | null
): GoalPreview {
  const safeWeight = Math.max(26, Math.min(350, weightKg || 70));
  const rawGPerKg = GOAL_BASE_G_PER_KG[goalType] + ACTIVITY_BONUS_G_PER_KG[activityLevel];
  const clampedGPerKg = Math.round(Math.max(1.2, Math.min(2.4, rawGPerKg)) * 100) / 100;
  const recommended = Math.round(safeWeight * clampedGPerKg);

  const hasCustom = typeof customProteinG === "number" && customProteinG >= 30 && customProteinG <= 400;
  const dailyProteinG = hasCustom ? Math.round(customProteinG) : recommended;
  const effectiveGPerKg = Math.round((dailyProteinG / safeWeight) * 100) / 100;

  const reasoning = hasCustom
    ? `Custom target of ${dailyProteinG} g/day (${effectiveGPerKg} g/kg at ${safeWeight.toFixed(1)} kg). Formula baseline was ${recommended} g/day (${clampedGPerKg} g/kg).`
    : `Calculated at ${effectiveGPerKg} g/kg for ${safeWeight.toFixed(1)} kg with '${goalType}' goal and '${activityLevel.replace("_", " ")}' activity.`;

  const maintenanceKcal = safeWeight * ACTIVITY_KCAL_PER_KG[activityLevel];
  const dailyCalories = Math.max(1200, Math.round((maintenanceKcal + GOAL_KCAL_DELTA[goalType]) / 10) * 10);
  const dailyFatG = Math.max(40, Math.round((dailyCalories * 0.25) / 9));
  const remainingKcal = Math.max(200, dailyCalories - dailyProteinG * 4 - dailyFatG * 9);
  const dailyCarbsG = Math.max(50, Math.round(remainingKcal / 4));
  const rawWater = Math.round((safeWeight * 35) / 250) * 250;
  const waterTargetMl = Math.max(1750, Math.min(4500, rawWater));

  return {
    daily_protein_g: dailyProteinG,
    protein_per_kg: effectiveGPerKg,
    daily_calories: dailyCalories,
    daily_carbs_g: dailyCarbsG,
    daily_fat_g: dailyFatG,
    water_target_ml: waterTargetMl,
    reasoning,
  };
}

export function todayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

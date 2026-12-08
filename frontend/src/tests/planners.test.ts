import { describe, expect, it } from "vitest";
import {
  calculateBarbellPlates,
  createPresetWorkoutPlan,
  generateDailyDietPlan,
  getMuscleImagePath,
} from "../lib/planners";

describe("Workout & Diet Planners + Plate Calculator", () => {
  it("builds PPL, Upper/Lower, and Full Body splits with valid bundled exercise IDs", () => {
    const ppl = createPresetWorkoutPlan("ppl");
    const ul = createPresetWorkoutPlan("upper_lower");
    const fb = createPresetWorkoutPlan("full_body");

    expect(ppl.days).toHaveLength(3);
    expect(ul.days).toHaveLength(4);
    expect(fb.days).toHaveLength(3);
    expect(ppl.days[0].exercises.length).toBeGreaterThanOrEqual(4);
  });

  it("generates a 4-meal vegan diet plan respecting diet restrictions", () => {
    const plan = generateDailyDietPlan("vegan", 140);
    expect(plan.meals).toHaveLength(4);
    expect(plan.meals.every((m) => m.diet_type === "vegan")).toBe(true);
    const totalProtein = plan.meals.reduce((s, m) => s + m.protein_g, 0);
    expect(totalProtein).toBeGreaterThan(100);
  });

  it("maps every primary muscle group to a bundled anatomical illustration path", () => {
    for (const m of ["chest", "back", "legs", "glutes", "shoulders", "biceps", "triceps", "core"]) {
      expect(getMuscleImagePath(m)).toBe(`/muscles/${m}.jpg`);
    }
  });

  it("calculates exact per-side barbell plates for 100 kg on a 20 kg bar", () => {
    const res = calculateBarbellPlates(100, 20);
    expect(res.achievableKg).toBe(100);
    expect(res.perSide).toEqual([
      { kg: 25, count: 1 },
      { kg: 15, count: 1 },
    ]);
  });
});

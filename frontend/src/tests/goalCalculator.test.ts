import { describe, expect, it } from "vitest";
import { calculateGoalPreview } from "../lib/goalCalculator";

describe("calculateGoalPreview", () => {
  it("computes g/kg protein target matching backend formula for build + moderate", () => {
    const res = calculateGoalPreview(80, "build", "moderate");
    expect(res.protein_per_kg).toBe(1.9);
    expect(res.daily_protein_g).toBe(152);
    expect(res.water_target_ml).toBe(2750);
    expect(res.reasoning).toContain("1.9 g/kg");
  });

  it("assigns higher protein multiplier when goal is lose vs maintain", () => {
    const lose = calculateGoalPreview(70, "lose", "light");
    const maintain = calculateGoalPreview(70, "maintain", "light");
    expect(lose.protein_per_kg).toBeGreaterThan(maintain.protein_per_kg);
    expect(lose.daily_calories).toBeLessThan(maintain.daily_calories);
  });

  it("supports custom protein override while updating effective g/kg", () => {
    const res = calculateGoalPreview(75, "maintain", "sedentary", 150);
    expect(res.daily_protein_g).toBe(150);
    expect(res.protein_per_kg).toBe(2.0);
    expect(res.reasoning).toContain("Custom target of 150 g/day");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleLocalApiRequest } from "../lib/localEngine";
import type {
  AuthResponse,
  DashboardData,
  Exercise,
  OverloadPoint,
  PlateauFinding,
  ProteinGapResponse,
  User,
} from "../types/api";

describe("Standalone On-Device Offline Engine", () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, String(v));
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
      clear: () => map.clear(),
    });
  });

  it("supports complete offline onboarding, food logging, protein gap, exercises, and plateau detection with zero network", async () => {
    // 1. Register offline
    const auth = await handleLocalApiRequest<AuthResponse>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: "offline@getfit.app", name: "Sam" }),
    });
    expect(auth.access_token).toBe("local-offline-token");

    // 2. Onboarding (80 kg, build, moderate -> 152g protein, veg)
    const user = await handleLocalApiRequest<User>("/api/v1/onboarding", {
      method: "POST",
      body: JSON.stringify({
        name: "Sam",
        weight_kg: 80,
        goal_type: "build",
        activity_level: "moderate",
        diet_type: "veg",
      }),
    });
    expect(user.onboarding_completed).toBe(true);
    expect(user.active_goal?.daily_protein_g).toBe(152);

    // 3. All 42 exercises available offline
    const exercises = await handleLocalApiRequest<Exercise[]>("/api/v1/exercises");
    expect(exercises.length).toBeGreaterThanOrEqual(40);

    // 4. Log food & water offline
    await handleLocalApiRequest("/api/v1/food-logs", {
      method: "POST",
      body: JSON.stringify({
        food_name: "Non-Fat Greek Yogurt",
        servings: 2,
        protein_g: 40,
        calories: 236,
        carbs_g: 14,
        fat_g: 1,
        meal_type: "breakfast",
        logged_date: "2026-12-08",
      }),
    });
    await handleLocalApiRequest("/api/v1/water-logs", {
      method: "POST",
      body: JSON.stringify({ amount_ml: 500, logged_date: "2026-12-08" }),
    });

    const dash = await handleLocalApiRequest<DashboardData>("/api/v1/dashboard?date=2026-12-08");
    expect(dash.protein_g).toBe(40);
    expect(dash.protein_remaining_g).toBe(112);
    expect(dash.water_ml).toBe(500);
    expect(dash.history_7d).toHaveLength(7);

    // 5. Veg protein gap suggestions respect diet and prioritize logged yogurt
    const gap = await handleLocalApiRequest<ProteinGapResponse>(
      "/api/v1/suggestions/protein-gap?date=2026-12-08"
    );
    expect(gap.suggestions).toHaveLength(3);
    expect(gap.suggestions[0].food_name).toBe("Non-Fat Greek Yogurt");
    expect(gap.suggestions.every((s) => s.diet_type !== "non_veg")).toBe(true);

    // 6. Three stalled squat sessions trigger offline plateau detection + overload chart
    const squat = exercises.find((e) => e.slug === "barbell-back-squat")!;
    for (const dt of ["2026-12-01T10:00:00Z", "2026-12-04T10:00:00Z", "2026-12-07T10:00:00Z"]) {
      await handleLocalApiRequest("/api/v1/workouts", {
        method: "POST",
        body: JSON.stringify({
          title: "Leg Day",
          started_at: dt,
          sets: [{ exercise_id: squat.id, set_number: 1, reps: 5, weight_kg: 100 }],
        }),
      });
    }

    const overload = await handleLocalApiRequest<OverloadPoint[]>(
      `/api/v1/workouts/overload/${squat.id}`
    );
    expect(overload).toHaveLength(3);

    const plateaus = await handleLocalApiRequest<PlateauFinding[]>("/api/v1/suggestions/plateaus");
    expect(plateaus).toHaveLength(1);
    expect(plateaus[0].exercise_name).toBe("Barbell Back Squat");
    expect(plateaus[0].stalled_sessions).toBe(3);
  });
});

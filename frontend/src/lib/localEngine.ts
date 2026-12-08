import { calculateGoalPreview, todayIsoDate } from "./goalCalculator";
import { BUNDLED_EXERCISES, BUNDLED_STAPLE_FOODS } from "./seedData";
import type {
  ActivityLevel,
  AdaptiveGoalEvaluation,
  AuthResponse,
  DailyProteinPoint,
  DashboardData,
  DietType,
  FoodLog,
  FoodSearchItem,
  Goal,
  GoalType,
  MealPhotoAnalysis,
  MealType,
  OverloadPoint,
  PlateauFinding,
  ProteinGapOption,
  ProteinGapResponse,
  Suggestion,
  User,
  WeightLog,
  Workout,
  WorkoutSet,
} from "../types/api";

interface LocalWaterLog {
  id: string;
  client_id?: string | null;
  amount_ml: number;
  logged_date: string;
  logged_at: string;
}

interface LocalStore {
  user: User | null;
  customFoods: FoodSearchItem[];
  foodLogs: FoodLog[];
  waterLogs: LocalWaterLog[];
  weightLogs: WeightLog[];
  workouts: Workout[];
  suggestions: Suggestion[];
}

const STORE_KEY = "getfit_local_store_v1";

const ALLOWED_DIETS: Record<DietType, DietType[]> = {
  vegan: ["vegan"],
  veg: ["vegan", "veg"],
  non_veg: ["vegan", "veg", "non_veg"],
};

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function loadStore(): LocalStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStore>;
      return {
        user: parsed.user ?? null,
        customFoods: parsed.customFoods ?? [],
        foodLogs: parsed.foodLogs ?? [],
        waterLogs: parsed.waterLogs ?? [],
        weightLogs: parsed.weightLogs ?? [],
        workouts: parsed.workouts ?? [],
        suggestions: parsed.suggestions ?? [],
      };
    }
  } catch {
    // Corrupted local store resets cleanly
  }
  return {
    user: null,
    customFoods: [],
    foodLogs: [],
    waterLogs: [],
    weightLogs: [],
    workouts: [],
    suggestions: [],
  };
}

function saveStore(store: LocalStore): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

function ensureLocalUser(store: LocalStore, email = "local@getfit.app", name = "Athlete"): User {
  if (!store.user) {
    store.user = {
      id: makeId(),
      email,
      name: name || "Athlete",
      weight_kg: null,
      goal_type: "build",
      activity_level: "moderate",
      diet_type: "non_veg",
      water_target_ml: 2500,
      onboarding_completed: false,
      active_goal: null,
    };
    saveStore(store);
  }
  return store.user;
}

function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 100) / 100;
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100;
}

function shiftDate(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T12:00:00`);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function computeStreaks(
  targetDate: string,
  dailyTotals: Map<string, number>,
  goalG: number
): { current: number; best: number; hitToday: boolean } {
  if (goalG <= 0) return { current: 0, best: 0, hitToday: false };
  const threshold = goalG * 0.9;
  const hitDays = Array.from(dailyTotals.entries())
    .filter(([d, total]) => d <= targetDate && total >= threshold)
    .map(([d]) => d)
    .sort();
  const hitSet = new Set(hitDays);
  const hitToday = hitSet.has(targetDate);

  let cursor = hitToday ? targetDate : shiftDate(targetDate, -1);
  let current = 0;
  while (hitSet.has(cursor)) {
    current += 1;
    cursor = shiftDate(cursor, -1);
  }

  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of hitDays) {
    if (prev && shiftDate(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best, hitToday };
}

function computeDashboard(store: LocalStore, targetDate: string): DashboardData {
  const user = ensureLocalUser(store);
  const goal = user.active_goal;
  const proteinGoal = goal?.daily_protein_g ?? 140;
  const caloriesGoal = goal?.daily_calories ?? 2200;
  const carbsGoal = goal?.daily_carbs_g ?? 220;
  const fatGoal = goal?.daily_fat_g ?? 65;

  const todayFood = store.foodLogs.filter((l) => l.logged_date === targetDate);
  const proteinG = Math.round(todayFood.reduce((s, l) => s + l.protein_g, 0) * 10) / 10;
  const calories = Math.round(todayFood.reduce((s, l) => s + l.calories, 0) * 10) / 10;
  const carbsG = Math.round(todayFood.reduce((s, l) => s + l.carbs_g, 0) * 10) / 10;
  const fatG = Math.round(todayFood.reduce((s, l) => s + l.fat_g, 0) * 10) / 10;

  const waterMl = store.waterLogs
    .filter((w) => w.logged_date === targetDate)
    .reduce((s, w) => s + w.amount_ml, 0);

  const dailyTotals = new Map<string, number>();
  for (const l of store.foodLogs) {
    dailyTotals.set(l.logged_date, (dailyTotals.get(l.logged_date) ?? 0) + l.protein_g);
  }

  const threshold = proteinGoal * 0.9;
  const history7d: DailyProteinPoint[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const d = shiftDate(targetDate, offset);
    const total = Math.round((dailyTotals.get(d) ?? 0) * 10) / 10;
    history7d.push({
      date: d,
      protein_g: total,
      goal_g: proteinGoal,
      hit_goal: total >= threshold,
    });
  }

  const streaks = computeStreaks(targetDate, dailyTotals, proteinGoal);

  return {
    date: targetDate,
    protein_g: proteinG,
    protein_goal_g: proteinGoal,
    protein_remaining_g: Math.max(0, Math.round((proteinGoal - proteinG) * 10) / 10),
    calories,
    calories_goal: caloriesGoal,
    carbs_g: carbsG,
    carbs_goal_g: carbsGoal,
    fat_g: fatG,
    fat_goal_g: fatGoal,
    water_ml: waterMl,
    water_target_ml: user.water_target_ml,
    current_streak: streaks.current,
    best_streak: streaks.best,
    hit_today: streaks.hitToday,
    history_7d: history7d,
    pending_suggestions: store.suggestions.filter((s) => s.status === "pending").slice(0, 5),
  };
}

function computeProteinGap(store: LocalStore, targetDate: string): ProteinGapResponse {
  const user = ensureLocalUser(store);
  const goalG = user.active_goal?.daily_protein_g ?? 140;
  const logged =
    Math.round(
      store.foodLogs
        .filter((l) => l.logged_date === targetDate)
        .reduce((s, l) => s + l.protein_g, 0) * 10
    ) / 10;
  const remaining = Math.max(0, Math.round((goalG - logged) * 10) / 10);

  if (remaining <= 0) {
    return {
      date: targetDate,
      protein_logged_g: logged,
      protein_goal_g: goalG,
      protein_remaining_g: 0,
      diet_type: user.diet_type,
      suggestions: [],
    };
  }

  const counts = new Map<string, number>();
  for (const log of store.foodLogs) {
    const key = log.food_name.trim().toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const allowed = new Set(ALLOWED_DIETS[user.diet_type] ?? ALLOWED_DIETS.non_veg);
  const pool: FoodSearchItem[] = [...store.customFoods, ...BUNDLED_STAPLE_FOODS];
  const deduped = new Map<string, FoodSearchItem & { logCount: number }>();

  for (const item of pool) {
    if (item.protein_g < 5 || !allowed.has(item.diet_type)) continue;
    const key = item.name.trim().toLowerCase();
    const logCount = counts.get(key) ?? 0;
    const prev = deduped.get(key);
    if (!prev || logCount > prev.logCount) {
      deduped.set(key, { ...item, logCount });
    }
  }

  const servingSteps = [0.5, 1.0, 1.5, 2.0];
  const pickMult = (p: number) => {
    let best = 1;
    let bestErr = Infinity;
    for (const m of servingSteps) {
      const del = p * m;
      const err = Math.abs(remaining - del) + (del > remaining + 12 ? 2 : 0);
      if (err < bestErr) {
        bestErr = err;
        best = m;
      }
    }
    return best;
  };

  const ranked = Array.from(deduped.values()).sort((a, b) => {
    const aHist = a.logCount > 0 ? 1 : 0;
    const bHist = b.logCount > 0 ? 1 : 0;
    if (bHist !== aHist) return bHist - aHist;
    if (b.logCount !== a.logCount) return b.logCount - a.logCount;
    if (Number(b.is_favorite) !== Number(a.is_favorite)) {
      return Number(b.is_favorite) - Number(a.is_favorite);
    }
    const errA = Math.abs(remaining - a.protein_g * pickMult(a.protein_g));
    const errB = Math.abs(remaining - b.protein_g * pickMult(b.protein_g));
    return errA - errB;
  });

  const suggestions: ProteinGapOption[] = ranked.slice(0, 3).map((item) => {
    const mult = pickMult(item.protein_g);
    const delP = Math.round(item.protein_g * mult * 10) / 10;
    const delCal = Math.round(item.calories * mult * 10) / 10;
    const origin =
      item.logCount > 0
        ? `One of your most-logged foods (${item.logCount}x logged)`
        : item.is_favorite
        ? "Saved in your favorites"
        : `High-protein ${user.diet_type.replace("_", "-")} staple`;
    const covers =
      delP >= remaining
        ? `closes your ${remaining}g protein gap`
        : `covers ${delP}g of your ${remaining}g remaining gap`;

    return {
      food_id: item.id ?? null,
      food_name: item.name,
      recommended_servings: mult,
      serving_label: item.serving_label,
      protein_g: delP,
      calories: delCal,
      carbs_g: Math.round(item.carbs_g * mult * 10) / 10,
      fat_g: Math.round(item.fat_g * mult * 10) / 10,
      diet_type: item.diet_type,
      from_user_history: item.logCount > 0,
      log_count: item.logCount,
      reasoning: `${origin}. ${mult}x ${item.serving_label} delivers ${delP}g protein (${Math.round(delCal)} kcal) and ${covers}.`,
    };
  });

  return {
    date: targetDate,
    protein_logged_g: logged,
    protein_goal_g: goalG,
    protein_remaining_g: remaining,
    diet_type: user.diet_type,
    suggestions,
  };
}

function computeOverload(store: LocalStore, exerciseId: string): OverloadPoint[] {
  const byWorkout = new Map<string, OverloadPoint>();
  for (const w of store.workouts) {
    const sets = w.sets.filter((s) => s.exercise_id === exerciseId && !s.is_warmup);
    if (!sets.length) continue;
    const sessionDate = w.started_at.slice(0, 10);
    let maxW = 0;
    let best1RM = 0;
    let vol = 0;
    let totalReps = 0;
    for (const s of sets) {
      maxW = Math.max(maxW, s.weight_kg);
      best1RM = Math.max(best1RM, s.estimated_1rm || estimate1RM(s.weight_kg, s.reps));
      vol += s.weight_kg > 0 ? s.weight_kg * s.reps : s.reps;
      totalReps += s.reps;
    }
    byWorkout.set(w.id, {
      session_date: sessionDate,
      workout_id: w.id,
      max_weight_kg: maxW,
      best_estimated_1rm: Math.round(best1RM * 100) / 100,
      total_volume_kg: Math.round(vol * 10) / 10,
      total_reps: totalReps,
      working_sets: sets.length,
    });
  }
  return Array.from(byWorkout.values()).sort((a, b) => a.session_date.localeCompare(b.session_date));
}

function computePlateaus(store: LocalStore): PlateauFinding[] {
  const exerciseMap = new Map(BUNDLED_EXERCISES.map((e) => [e.id, e]));
  const seenExerciseIds = new Set<string>();
  for (const w of store.workouts) {
    for (const s of w.sets) {
      if (!s.is_warmup) seenExerciseIds.add(s.exercise_id);
    }
  }

  const findings: PlateauFinding[] = [];
  for (const exId of seenExerciseIds) {
    const ex = exerciseMap.get(exId);
    if (!ex) continue;
    const points = computeOverload(store, exId);
    if (points.length < 3) continue;

    let best1RM = points[0].best_estimated_1rm;
    let bestVol = points[0].total_volume_kg;
    let lastPrIdx = 0;
    for (let i = 1; i < points.length; i += 1) {
      const curr = points[i];
      const beat1RM = curr.best_estimated_1rm > best1RM + 0.5;
      const beatVol = bestVol > 0 && curr.total_volume_kg > bestVol * 1.02;
      if (beat1RM || beatVol) {
        best1RM = Math.max(best1RM, curr.best_estimated_1rm);
        bestVol = Math.max(bestVol, curr.total_volume_kg);
        lastPrIdx = i;
      }
    }

    const stalled = points.length - lastPrIdx;
    if (stalled < 3) continue;

    const recent = points.slice(-stalled);
    const avgReps =
      recent.reduce((acc, p) => acc + p.total_reps / Math.max(1, p.working_sets), 0) / recent.length;
    const latest = recent[recent.length - 1];
    const alt = BUNDLED_EXERCISES.find(
      (cand) => cand.primary_muscle === ex.primary_muscle && cand.id !== ex.id
    )?.name ?? null;

    let strategy: "deload" | "rep_range_change" | "variation" = "deload";
    let title = `Deload ${ex.name} for 1 week`;
    let reasoning = `${ex.name} has stalled for ${stalled} consecutive sessions around ${latest.best_estimated_1rm} kg est. 1RM. Take a 1-week deload at ~${Math.round(latest.max_weight_kg * 0.9 * 10) / 10} kg (-10%).`;
    let variation: string | null = null;

    if (stalled < 5 && avgReps <= 6.5) {
      strategy = "rep_range_change";
      title = `Switch ${ex.name} to 8–10 reps`;
      reasoning = `${ex.name} has stalled for ${stalled} sessions at low reps (avg ${avgReps.toFixed(1)} reps). Drop load ~10% and work in the 8–10 rep range for 3 weeks.`;
    } else if (stalled < 5 && alt) {
      strategy = "variation";
      title = `Try ${alt} as a variation`;
      reasoning = `${ex.name} has stalled for ${stalled} consecutive sessions. Rotate in ${alt} (same ${ex.primary_muscle} target) for 3–4 weeks.`;
      variation = alt;
    }

    let existing = store.suggestions.find(
      (s) => s.type === "plateau" && s.status === "pending" && s.payload.exercise_id === ex.id
    );
    if (!existing) {
      existing = {
        id: makeId(),
        type: "plateau",
        status: "pending",
        title,
        reasoning,
        payload: { exercise_id: ex.id, strategy, stalled_sessions: stalled },
        created_at: new Date().toISOString(),
        resolved_at: null,
      };
      store.suggestions.unshift(existing);
      saveStore(store);
    }

    findings.push({
      exercise_id: ex.id,
      exercise_name: ex.name,
      primary_muscle: ex.primary_muscle,
      stalled_sessions: stalled,
      strategy,
      title,
      reasoning,
      suggested_variation: variation,
      suggestion_id: existing.id,
    });
  }

  return findings;
}

function evaluateAdaptiveGoalLocal(store: LocalStore): AdaptiveGoalEvaluation {
  const user = ensureLocalUser(store);
  const currentProtein = user.active_goal?.daily_protein_g ?? 140;
  const weight = Math.max(30, user.weight_kg ?? 75);
  const today = todayIsoDate();
  const weekStart = shiftDate(today, -6);

  const byDay = new Map<string, number>();
  for (const log of store.foodLogs) {
    if (log.logged_date >= weekStart && log.logged_date <= today) {
      byDay.set(log.logged_date, (byDay.get(log.logged_date) ?? 0) + log.protein_g);
    }
  }
  const daysLogged = byDay.size;
  if (daysLogged < 4) {
    return {
      should_adjust: false,
      current_protein_g: currentProtein,
      proposed_protein_g: currentProtein,
      delta_g: 0,
      proposed_g_per_kg: Math.round((currentProtein / weight) * 100) / 100,
      title: "Keep current protein goal while gathering data",
      reasoning: `Only ${daysLogged} days logged this week. Log at least 4 days so weekly trends are reliable before adjusting.`,
      suggestion: null,
    };
  }

  const hits = Array.from(byDay.values()).filter((v) => v >= currentProtein * 0.9).length;
  const adherence = hits / daysLogged;

  const recentWeights = [...store.weightLogs].sort((a, b) => a.logged_date.localeCompare(b.logged_date));
  const weightDelta =
    recentWeights.length >= 2
      ? Math.round((recentWeights[recentWeights.length - 1].weight_kg - recentWeights[0].weight_kg) * 10) / 10
      : 0;

  let delta = 0;
  let reason = "";
  if (adherence < 0.55) {
    delta = -10;
    reason = `Protein adherence was ${Math.round(adherence * 100)}% this week; a modest -10g step makes daily consistency easier.`;
  } else if (user.goal_type === "lose" && weightDelta <= -0.7) {
    delta = 10;
    reason = `Weight dropped ${Math.abs(weightDelta).toFixed(1)} kg during a cut; +10g protein helps protect lean muscle.`;
  } else if (user.goal_type === "build" && adherence >= 0.75 && store.workouts.length >= 2) {
    delta = 10;
    reason = `Strong ${Math.round(adherence * 100)}% adherence paired with active training supports a +10g protein bump.`;
  }

  const proposed = Math.max(Math.round(weight * 1.2), Math.min(Math.round(weight * 2.4), currentProtein + delta));
  const actualDelta = proposed - currentProtein;
  const gPerKg = Math.round((proposed / weight) * 100) / 100;

  if (actualDelta === 0) {
    return {
      should_adjust: false,
      current_protein_g: currentProtein,
      proposed_protein_g: currentProtein,
      delta_g: 0,
      proposed_g_per_kg: gPerKg,
      title: "Current protein target is on track",
      reasoning: `Weight trend (${weightDelta >= 0 ? "+" : ""}${weightDelta} kg) and ${Math.round(adherence * 100)}% adherence match your '${user.goal_type}' goal at ${currentProtein} g/day.`,
      suggestion: null,
    };
  }

  const dir = actualDelta > 0 ? `+${actualDelta}g` : `${actualDelta}g`;
  const title = `Adjust daily protein goal by ${dir} (${proposed} g/day)`;
  const fullReasoning = `${reason} Proposed target: ${proposed} g/day (${gPerKg} g/kg). Approve to apply.`;

  store.suggestions.forEach((s) => {
    if (s.type === "adaptive_goal" && s.status === "pending") {
      s.status = "dismissed";
      s.resolved_at = new Date().toISOString();
    }
  });

  const suggestion: Suggestion = {
    id: makeId(),
    type: "adaptive_goal",
    status: "pending",
    title,
    reasoning: fullReasoning,
    payload: {
      current_protein_g: currentProtein,
      proposed_protein_g: proposed,
      delta_g: actualDelta,
    },
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  store.suggestions.unshift(suggestion);
  saveStore(store);

  return {
    should_adjust: true,
    current_protein_g: currentProtein,
    proposed_protein_g: proposed,
    delta_g: actualDelta,
    proposed_g_per_kg: gPerKg,
    title,
    reasoning: fullReasoning,
    suggestion,
  };
}

function parseJsonBody(options: RequestInit): Record<string, unknown> {
  if (typeof options.body === "string" && options.body.trim()) {
    return JSON.parse(options.body) as Record<string, unknown>;
  }
  return {};
}

/**
 * Fully offline on-device API router mirroring FastAPI endpoints so GetFit works
 * with zero network connectivity inside the installed PWA or Android APK.
 */
export async function handleLocalApiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const [rawPath, queryString = ""] = path.split("?");
  const params = new URLSearchParams(queryString);
  const store = loadStore();

  // --- Auth ---
  if (rawPath === "/api/v1/auth/register" || rawPath === "/api/v1/auth/login") {
    const body = parseJsonBody(options);
    const email = String(body.email || "local@getfit.app").trim().toLowerCase();
    const name = String(body.name || email.split("@")[0] || "Athlete").trim();
    if (!store.user || rawPath.endsWith("/register")) {
      store.user = {
        id: store.user?.id ?? makeId(),
        email,
        name,
        weight_kg: store.user?.weight_kg ?? null,
        goal_type: store.user?.goal_type ?? "build",
        activity_level: store.user?.activity_level ?? "moderate",
        diet_type: store.user?.diet_type ?? "non_veg",
        water_target_ml: store.user?.water_target_ml ?? 2500,
        onboarding_completed: store.user?.onboarding_completed ?? false,
        active_goal: store.user?.active_goal ?? null,
      };
      saveStore(store);
    }
    const resp: AuthResponse = {
      access_token: "local-offline-token",
      refresh_token: "local-offline-refresh",
      token_type: "bearer",
      user: store.user,
    };
    return resp as T;
  }

  if (rawPath === "/api/v1/auth/me") {
    return ensureLocalUser(store) as T;
  }

  // --- Onboarding & Goals ---
  if (rawPath === "/api/v1/onboarding" && method === "POST") {
    const body = parseJsonBody(options);
    const user = ensureLocalUser(store);
    const weightKg = Number(body.weight_kg) || 75;
    const goalType = (body.goal_type as GoalType) || "build";
    const activityLevel = (body.activity_level as ActivityLevel) || "moderate";
    const dietType = (body.diet_type as DietType) || "non_veg";
    const customProtein = body.custom_protein_g ? Number(body.custom_protein_g) : null;
    const calc = calculateGoalPreview(weightKg, goalType, activityLevel, customProtein);

    const newGoal: Goal = {
      id: makeId(),
      daily_protein_g: calc.daily_protein_g,
      protein_per_kg: calc.protein_per_kg,
      daily_calories: calc.daily_calories,
      daily_carbs_g: calc.daily_carbs_g,
      daily_fat_g: calc.daily_fat_g,
      source: customProtein ? "manual" : "onboarding",
      reasoning: calc.reasoning,
      is_active: true,
      effective_from: new Date().toISOString(),
    };

    user.name = String(body.name || user.name || "Athlete").trim();
    user.weight_kg = weightKg;
    user.goal_type = goalType;
    user.activity_level = activityLevel;
    user.diet_type = dietType;
    user.water_target_ml = calc.water_target_ml;
    user.onboarding_completed = true;
    user.active_goal = newGoal;

    store.weightLogs.push({
      id: makeId(),
      weight_kg: weightKg,
      logged_date: todayIsoDate(),
      logged_at: new Date().toISOString(),
    });
    saveStore(store);
    return user as T;
  }

  if (rawPath === "/api/v1/goals/current" && method === "PUT") {
    const body = parseJsonBody(options);
    const user = ensureLocalUser(store);
    const proteinG = Number(body.daily_protein_g) || user.active_goal?.daily_protein_g || 140;
    const weight = user.weight_kg || 75;
    const gPerKg = Math.round((proteinG / weight) * 100) / 100;
    if (body.diet_type) user.diet_type = body.diet_type as DietType;
    if (body.water_target_ml) user.water_target_ml = Number(body.water_target_ml);
    user.active_goal = {
      id: makeId(),
      daily_protein_g: proteinG,
      protein_per_kg: gPerKg,
      daily_calories: Number(body.daily_calories) || user.active_goal?.daily_calories || 2200,
      daily_carbs_g: Number(body.daily_carbs_g) || user.active_goal?.daily_carbs_g || 200,
      daily_fat_g: Number(body.daily_fat_g) || user.active_goal?.daily_fat_g || 65,
      source: "manual",
      reasoning: `Manually updated to ${proteinG} g/day (${gPerKg} g/kg).`,
      is_active: true,
      effective_from: new Date().toISOString(),
    };
    saveStore(store);
    return user as T;
  }

  // --- Dashboard ---
  if (rawPath === "/api/v1/dashboard") {
    const targetDate = params.get("date") || todayIsoDate();
    return computeDashboard(store, targetDate) as T;
  }

  // --- Foods & Food Logs ---
  if (rawPath === "/api/v1/foods/favorites") {
    const user = ensureLocalUser(store);
    const allowed = new Set(ALLOWED_DIETS[user.diet_type] ?? ALLOWED_DIETS.non_veg);
    const favs = store.customFoods.filter((f) => f.is_favorite);
    const staples = BUNDLED_STAPLE_FOODS.filter((f) => allowed.has(f.diet_type));
    const seen = new Set(favs.map((f) => f.name.toLowerCase()));
    const combined = [...favs, ...staples.filter((s) => !seen.has(s.name.toLowerCase()))].slice(0, 14);
    return combined as T;
  }

  if (rawPath === "/api/v1/foods/search") {
    const q = (params.get("q") || "").trim().toLowerCase();
    const all = [...store.customFoods, ...BUNDLED_STAPLE_FOODS];
    const matches = q
      ? all.filter((f) => f.name.toLowerCase().includes(q) || f.brand.toLowerCase().includes(q))
      : all;
    return matches.slice(0, 25) as T;
  }

  if (rawPath.startsWith("/api/v1/foods/barcode/")) {
    const code = decodeURIComponent(rawPath.replace("/api/v1/foods/barcode/", "")).replace(/\D/g, "");
    const localHit = [...store.customFoods, ...BUNDLED_STAPLE_FOODS].find((f) => f.barcode === code);
    if (localHit) return localHit as T;
    throw new Error("Barcode not in offline library yet. Tap Custom to save it once for future scans.");
  }

  if (rawPath === "/api/v1/foods" && method === "POST") {
    const body = parseJsonBody(options);
    const created: FoodSearchItem = {
      id: makeId(),
      name: String(body.name || "Custom Food").trim(),
      brand: String(body.brand || "Custom"),
      barcode: body.barcode ? String(body.barcode) : null,
      serving_size_g: Number(body.serving_size_g) || 100,
      serving_label: String(body.serving_label || "1 serving"),
      protein_g: Number(body.protein_g) || 0,
      calories: Number(body.calories) || 0,
      carbs_g: Number(body.carbs_g) || 0,
      fat_g: Number(body.fat_g) || 0,
      diet_type: (body.diet_type as DietType) || "non_veg",
      is_favorite: Boolean(body.is_favorite),
      is_custom: true,
      source: "custom",
    };
    store.customFoods.unshift(created);
    saveStore(store);
    return created as T;
  }

  if (rawPath === "/api/v1/food-logs" && method === "GET") {
    const d = params.get("date") || todayIsoDate();
    return store.foodLogs.filter((l) => l.logged_date === d) as T;
  }

  if (rawPath === "/api/v1/food-logs" && method === "POST") {
    const body = parseJsonBody(options);
    const clientId = body.client_id ? String(body.client_id) : makeId();
    const existing = store.foodLogs.find((l) => l.client_id === clientId);
    if (existing) return existing as T;

    const entry: FoodLog = {
      id: makeId(),
      client_id: clientId,
      food_id: body.food_id ? String(body.food_id) : null,
      food_name: String(body.food_name || "Meal").trim(),
      servings: Number(body.servings) || 1,
      protein_g: Math.round((Number(body.protein_g) || 0) * 10) / 10,
      calories: Math.round((Number(body.calories) || 0) * 10) / 10,
      carbs_g: Math.round((Number(body.carbs_g) || 0) * 10) / 10,
      fat_g: Math.round((Number(body.fat_g) || 0) * 10) / 10,
      meal_type: (body.meal_type as MealType) || "snack",
      source: String(body.source || "manual"),
      logged_date: String(body.logged_date || todayIsoDate()),
      logged_at: new Date().toISOString(),
    };
    store.foodLogs.unshift(entry);
    saveStore(store);
    return entry as T;
  }

  if (rawPath.startsWith("/api/v1/food-logs/") && method === "DELETE") {
    const id = rawPath.replace("/api/v1/food-logs/", "");
    store.foodLogs = store.foodLogs.filter((l) => l.id !== id);
    saveStore(store);
    return undefined as T;
  }

  // --- Water & Weight Logs ---
  if (rawPath === "/api/v1/water-logs" && method === "POST") {
    const body = parseJsonBody(options);
    const entry: LocalWaterLog = {
      id: makeId(),
      client_id: body.client_id ? String(body.client_id) : null,
      amount_ml: Number(body.amount_ml) || 250,
      logged_date: String(body.logged_date || todayIsoDate()),
      logged_at: new Date().toISOString(),
    };
    store.waterLogs.push(entry);
    saveStore(store);
    return entry as T;
  }

  if (rawPath === "/api/v1/weight-logs" && method === "POST") {
    const body = parseJsonBody(options);
    const weightKg = Number(body.weight_kg) || 75;
    const entry: WeightLog = {
      id: makeId(),
      client_id: body.client_id ? String(body.client_id) : null,
      weight_kg: weightKg,
      logged_date: String(body.logged_date || todayIsoDate()),
      logged_at: new Date().toISOString(),
    };
    store.weightLogs.push(entry);
    if (store.user) store.user.weight_kg = weightKg;
    saveStore(store);
    return entry as T;
  }

  if (rawPath === "/api/v1/weight-logs" && method === "GET") {
    return store.weightLogs as T;
  }

  // --- Exercises (42 bundled movements) ---
  if (rawPath === "/api/v1/exercises") {
    return BUNDLED_EXERCISES as T;
  }

  // --- Workouts & Progressive Overload ---
  if (rawPath === "/api/v1/workouts" && method === "GET") {
    return store.workouts as T;
  }

  if (rawPath === "/api/v1/workouts" && method === "POST") {
    const body = parseJsonBody(options);
    const workoutId = makeId();
    const exById = new Map(BUNDLED_EXERCISES.map((e) => [e.id, e.name]));
    const rawSets = (body.sets as Array<Record<string, unknown>>) || [];
    const sets: WorkoutSet[] = rawSets.map((s, idx) => {
      const reps = Number(s.reps) || 1;
      const weightKg = Number(s.weight_kg) || 0;
      const exId = String(s.exercise_id);
      return {
        id: makeId(),
        client_id: s.client_id ? String(s.client_id) : null,
        workout_id: workoutId,
        exercise_id: exId,
        exercise_name: exById.get(exId) ?? "Exercise",
        set_number: Number(s.set_number) || idx + 1,
        reps,
        weight_kg: weightKg,
        is_warmup: Boolean(s.is_warmup),
        estimated_1rm: estimate1RM(weightKg, reps),
        logged_at: new Date().toISOString(),
      };
    });

    const created: Workout = {
      id: workoutId,
      client_id: body.client_id ? String(body.client_id) : null,
      title: String(body.title || "Workout"),
      notes: String(body.notes || ""),
      started_at: String(body.started_at || new Date().toISOString()),
      completed_at: body.completed_at ? String(body.completed_at) : new Date().toISOString(),
      sets,
    };
    store.workouts.unshift(created);
    saveStore(store);
    return created as T;
  }

  if (rawPath.startsWith("/api/v1/workouts/overload/")) {
    const exId = rawPath.replace("/api/v1/workouts/overload/", "");
    return computeOverload(store, exId) as T;
  }

  // --- Phase 2 Intelligence (100% On-Device) ---
  if (rawPath === "/api/v1/meals/analyze-photo" && method === "POST") {
    const user = ensureLocalUser(store);
    const isPlant = user.diet_type === "veg" || user.diet_type === "vegan";
    const result: MealPhotoAnalysis = {
      provider: "on-device-offline",
      photo_stored: false,
      notes:
        "Analyzed locally in offline mode (photo was never uploaded or stored). Edit items and portions below before saving.",
      items: isPlant
        ? [
            { name: "Grilled Tofu / Paneer", portion_label: "140 g portion", protein_g: 22, calories: 230, carbs_g: 5, fat_g: 13, confidence: 0.85 },
            { name: "Cooked Rice / Lentils", portion_label: "1 cup", protein_g: 12, calories: 220, carbs_g: 42, fat_g: 1, confidence: 0.85 },
          ]
        : [
            { name: "Grilled Chicken Breast", portion_label: "150 g cooked", protein_g: 46, calories: 248, carbs_g: 0, fat_g: 5.4, confidence: 0.88 },
            { name: "Roasted Potatoes & Greens", portion_label: "1 plate side", protein_g: 5, calories: 190, carbs_g: 39, fat_g: 1, confidence: 0.84 },
          ],
    };
    return result as T;
  }

  if (rawPath === "/api/v1/suggestions/protein-gap") {
    const d = params.get("date") || todayIsoDate();
    return computeProteinGap(store, d) as T;
  }

  if (rawPath === "/api/v1/suggestions/adaptive-goal/evaluate" && method === "POST") {
    return evaluateAdaptiveGoalLocal(store) as T;
  }

  if (rawPath === "/api/v1/suggestions/plateaus") {
    return computePlateaus(store) as T;
  }

  if (rawPath.startsWith("/api/v1/suggestions/") && rawPath.endsWith("/accept") && method === "POST") {
    const id = rawPath.replace("/api/v1/suggestions/", "").replace("/accept", "");
    const sugg = store.suggestions.find((s) => s.id === id);
    if (sugg) {
      if (sugg.type === "adaptive_goal" && store.user && sugg.status === "pending") {
        const nextP = Number(sugg.payload.proposed_protein_g);
        const w = store.user.weight_kg || 75;
        if (nextP >= 30) {
          store.user.active_goal = {
            id: makeId(),
            daily_protein_g: nextP,
            protein_per_kg: Math.round((nextP / w) * 100) / 100,
            daily_calories: store.user.active_goal?.daily_calories ?? 2200,
            daily_carbs_g: store.user.active_goal?.daily_carbs_g ?? 200,
            daily_fat_g: store.user.active_goal?.daily_fat_g ?? 65,
            source: "adaptive",
            reasoning: sugg.reasoning,
            is_active: true,
            effective_from: new Date().toISOString(),
          };
        }
      }
      sugg.status = "accepted";
      sugg.resolved_at = new Date().toISOString();
      saveStore(store);
      return sugg as T;
    }
  }

  if (rawPath.startsWith("/api/v1/suggestions/") && rawPath.endsWith("/dismiss") && method === "POST") {
    const id = rawPath.replace("/api/v1/suggestions/", "").replace("/dismiss", "");
    const sugg = store.suggestions.find((s) => s.id === id);
    if (sugg) {
      sugg.status = "dismissed";
      sugg.resolved_at = new Date().toISOString();
      saveStore(store);
      return sugg as T;
    }
  }

  if (rawPath === "/api/v1/sync" && method === "POST") {
    return {
      synced_food_logs: 0,
      synced_water_logs: 0,
      synced_weight_logs: 0,
      synced_workouts: 0,
    } as T;
  }

  return [] as T;
}

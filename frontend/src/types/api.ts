export type GoalType = "build" | "maintain" | "lose";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type DietType = "non_veg" | "veg" | "vegan";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export interface Goal {
  id: string;
  daily_protein_g: number;
  protein_per_kg: number;
  daily_calories: number;
  daily_carbs_g: number;
  daily_fat_g: number;
  source: string;
  reasoning: string;
  is_active: boolean;
  effective_from: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  weight_kg: number | null;
  goal_type: GoalType;
  activity_level: ActivityLevel;
  diet_type: DietType;
  water_target_ml: number;
  onboarding_completed: boolean;
  active_goal: Goal | null;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: User;
}

export interface FoodSearchItem {
  id?: string | null;
  off_id?: string | null;
  barcode?: string | null;
  name: string;
  brand: string;
  serving_size_g: number;
  serving_label: string;
  protein_g: number;
  calories: number;
  carbs_g: number;
  fat_g: number;
  diet_type: DietType;
  is_favorite: boolean;
  is_custom: boolean;
  source: string;
}

export interface FoodLog {
  id: string;
  client_id?: string | null;
  food_id?: string | null;
  food_name: string;
  servings: number;
  protein_g: number;
  calories: number;
  carbs_g: number;
  fat_g: number;
  meal_type: MealType;
  source: string;
  logged_date: string;
  logged_at: string;
  pending_sync?: boolean;
}

export interface Exercise {
  id: string;
  slug: string;
  name: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string;
  difficulty: string;
  steps: string[];
  form_tips: string[];
  common_mistakes: string[];
  demo_media_url: string | null;
  demo_media_type: string;
  supports_form_check: boolean;
}

export interface WorkoutSet {
  id: string;
  client_id?: string | null;
  workout_id: string;
  exercise_id: string;
  exercise_name: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  rpe?: number | null;
  is_warmup: boolean;
  estimated_1rm: number;
  logged_at: string;
}

export interface Workout {
  id: string;
  client_id?: string | null;
  title: string;
  notes: string;
  started_at: string;
  completed_at: string | null;
  sets: WorkoutSet[];
  pending_sync?: boolean;
}

export interface OverloadPoint {
  session_date: string;
  workout_id: string;
  max_weight_kg: number;
  best_estimated_1rm: number;
  total_volume_kg: number;
  total_reps: number;
  working_sets: number;
}

export interface DailyProteinPoint {
  date: string;
  protein_g: number;
  goal_g: number;
  hit_goal: boolean;
}

export interface Suggestion {
  id: string;
  type: "protein_gap" | "adaptive_goal" | "plateau" | string;
  status: "pending" | "accepted" | "dismissed" | string;
  title: string;
  reasoning: string;
  payload: Record<string, unknown>;
  created_at: string;
  resolved_at: string | null;
}

export interface DashboardData {
  date: string;
  protein_g: number;
  protein_goal_g: number;
  protein_remaining_g: number;
  calories: number;
  calories_goal: number;
  carbs_g: number;
  carbs_goal_g: number;
  fat_g: number;
  fat_goal_g: number;
  water_ml: number;
  water_target_ml: number;
  current_streak: number;
  best_streak: number;
  hit_today: boolean;
  history_7d: DailyProteinPoint[];
  pending_suggestions: Suggestion[];
}

export interface WeightLog {
  id: string;
  client_id?: string | null;
  weight_kg: number;
  logged_date: string;
  logged_at: string;
}

export interface DetectedMealItem {
  name: string;
  portion_label: string;
  protein_g: number;
  calories: number;
  carbs_g: number;
  fat_g: number;
  confidence: number;
}

export interface MealPhotoAnalysis {
  items: DetectedMealItem[];
  provider: string;
  notes: string;
  photo_stored: boolean;
}

export interface ProteinGapOption {
  food_id: string | null;
  food_name: string;
  recommended_servings: number;
  serving_label: string;
  protein_g: number;
  calories: number;
  carbs_g: number;
  fat_g: number;
  diet_type: DietType;
  from_user_history: boolean;
  log_count: number;
  reasoning: string;
}

export interface ProteinGapResponse {
  date: string;
  protein_logged_g: number;
  protein_goal_g: number;
  protein_remaining_g: number;
  diet_type: DietType;
  suggestions: ProteinGapOption[];
}

export interface AdaptiveGoalEvaluation {
  should_adjust: boolean;
  current_protein_g: number;
  proposed_protein_g: number;
  delta_g: number;
  proposed_g_per_kg: number;
  title: string;
  reasoning: string;
  suggestion: Suggestion | null;
}

export interface PlateauFinding {
  exercise_id: string;
  exercise_name: string;
  primary_muscle: string;
  stalled_sessions: number;
  strategy: "deload" | "rep_range_change" | "variation" | string;
  title: string;
  reasoning: string;
  suggested_variation: string | null;
  suggestion_id: string | null;
}

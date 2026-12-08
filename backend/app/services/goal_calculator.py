from dataclasses import dataclass

VALID_GOALS = {"build", "maintain", "lose"}
VALID_ACTIVITY_LEVELS = {"sedentary", "light", "moderate", "active", "very_active"}

# Evidence-informed starting protein multipliers (grams per kg bodyweight).
GOAL_BASE_G_PER_KG: dict[str, float] = {
    "maintain": 1.6,
    "build": 1.8,
    "lose": 2.0,  # Higher protein helps preserve lean mass during a calorie deficit.
}

ACTIVITY_BONUS_G_PER_KG: dict[str, float] = {
    "sedentary": 0.0,
    "light": 0.05,
    "moderate": 0.1,
    "active": 0.2,
    "very_active": 0.25,
}

# Approximate maintenance kcal/kg multipliers by activity level.
ACTIVITY_KCAL_PER_KG: dict[str, float] = {
    "sedentary": 28.0,
    "light": 31.0,
    "moderate": 34.0,
    "active": 37.0,
    "very_active": 40.0,
}

GOAL_KCAL_DELTA: dict[str, int] = {
    "build": 250,
    "maintain": 0,
    "lose": -350,
}

MIN_G_PER_KG = 1.2
MAX_G_PER_KG = 2.4


@dataclass(frozen=True)
class GoalCalculationResult:
    """Computed starting daily nutrition targets and transparent explanation."""

    daily_protein_g: int
    protein_per_kg: float
    daily_calories: int
    daily_carbs_g: int
    daily_fat_g: int
    water_target_ml: int
    reasoning: str


def calculate_starting_goal(
    weight_kg: float,
    goal_type: str,
    activity_level: str,
    custom_protein_g: int | None = None,
) -> GoalCalculationResult:
    """Calculate a starting daily protein goal (g/kg) and supporting macros.

    Raises ValueError on invalid weight, goal_type, activity_level, or override.
    """
    if weight_kg <= 25.0 or weight_kg > 350.0:
        raise ValueError("weight_kg must be between 25 and 350 kg.")
    if goal_type not in VALID_GOALS:
        raise ValueError(f"goal_type must be one of {sorted(VALID_GOALS)}.")
    if activity_level not in VALID_ACTIVITY_LEVELS:
        raise ValueError(f"activity_level must be one of {sorted(VALID_ACTIVITY_LEVELS)}.")

    raw_g_per_kg = GOAL_BASE_G_PER_KG[goal_type] + ACTIVITY_BONUS_G_PER_KG[activity_level]
    clamped_g_per_kg = round(max(MIN_G_PER_KG, min(MAX_G_PER_KG, raw_g_per_kg)), 2)
    recommended_protein = round(weight_kg * clamped_g_per_kg)

    if custom_protein_g is not None:
        if custom_protein_g < 30 or custom_protein_g > 400:
            raise ValueError("custom_protein_g must be between 30 and 400 grams.")
        daily_protein_g = custom_protein_g
        effective_g_per_kg = round(daily_protein_g / weight_kg, 2)
        reasoning = (
            f"Custom target of {daily_protein_g} g/day ({effective_g_per_kg} g/kg at {weight_kg:.1f} kg). "
            f"Formula baseline for '{goal_type}' + '{activity_level}' activity was "
            f"{recommended_protein} g/day ({clamped_g_per_kg} g/kg)."
        )
    else:
        daily_protein_g = recommended_protein
        effective_g_per_kg = clamped_g_per_kg
        reasoning = (
            f"Calculated at {effective_g_per_kg} g/kg for a {weight_kg:.1f} kg bodyweight "
            f"with a '{goal_type}' goal (base {GOAL_BASE_G_PER_KG[goal_type]} g/kg) and "
            f"'{activity_level}' activity (+{ACTIVITY_BONUS_G_PER_KG[activity_level]} g/kg)."
        )

    maintenance_kcal = weight_kg * ACTIVITY_KCAL_PER_KG[activity_level]
    daily_calories = max(1200, round((maintenance_kcal + GOAL_KCAL_DELTA[goal_type]) / 10) * 10)

    # Allocate ~25% of calories to dietary fat (min 40g) and remainder to carbs (min 50g).
    protein_kcal = daily_protein_g * 4
    daily_fat_g = max(40, round((daily_calories * 0.25) / 9))
    remaining_kcal = max(200, daily_calories - protein_kcal - (daily_fat_g * 9))
    daily_carbs_g = max(50, round(remaining_kcal / 4))

    # Hydration baseline: 35 ml/kg rounded to nearest 250 ml, clamped to [1750, 4500].
    raw_water = round((weight_kg * 35.0) / 250.0) * 250
    water_target_ml = max(1750, min(4500, int(raw_water)))

    return GoalCalculationResult(
        daily_protein_g=daily_protein_g,
        protein_per_kg=effective_g_per_kg,
        daily_calories=daily_calories,
        daily_carbs_g=daily_carbs_g,
        daily_fat_g=daily_fat_g,
        water_target_ml=water_target_ml,
        reasoning=reasoning,
    )

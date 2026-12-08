import pytest

from app.services.goal_calculator import calculate_starting_goal


def test_build_goal_moderate_activity_calculates_expected_g_per_kg():
    result = calculate_starting_goal(
        weight_kg=80.0,
        goal_type="build",
        activity_level="moderate",
    )
    # build (1.8) + moderate (0.1) = 1.9 g/kg -> 152 g/day
    assert result.protein_per_kg == 1.9
    assert result.daily_protein_g == 152
    assert result.daily_calories > 2500
    assert result.daily_fat_g >= 40
    assert result.daily_carbs_g >= 50
    assert result.water_target_ml == 2750
    assert "1.9 g/kg" in result.reasoning


def test_lose_goal_uses_higher_protein_multiplier_than_maintain():
    lose_res = calculate_starting_goal(weight_kg=70.0, goal_type="lose", activity_level="light")
    maint_res = calculate_starting_goal(weight_kg=70.0, goal_type="maintain", activity_level="light")

    assert lose_res.protein_per_kg > maint_res.protein_per_kg
    assert lose_res.daily_protein_g > maint_res.daily_protein_g
    assert lose_res.daily_calories < maint_res.daily_calories


def test_custom_protein_override_updates_g_per_kg_and_preserves_baseline_in_reasoning():
    result = calculate_starting_goal(
        weight_kg=75.0,
        goal_type="maintain",
        activity_level="sedentary",
        custom_protein_g=150,
    )
    assert result.daily_protein_g == 150
    assert result.protein_per_kg == 2.0
    assert "Custom target of 150 g/day" in result.reasoning
    assert "120 g/day" in result.reasoning  # 75 * 1.6 baseline mentioned for transparency


def test_protein_multiplier_is_clamped_within_safe_bounds():
    result = calculate_starting_goal(
        weight_kg=65.0,
        goal_type="lose",
        activity_level="very_active",
    )
    # 2.0 + 0.25 = 2.25 <= 2.4 max bound
    assert 1.2 <= result.protein_per_kg <= 2.4
    assert result.daily_protein_g == round(65.0 * 2.25)


@pytest.mark.parametrize(
    "kwargs",
    [
        {"weight_kg": 10.0, "goal_type": "build", "activity_level": "moderate"},
        {"weight_kg": 75.0, "goal_type": "bulk", "activity_level": "moderate"},
        {"weight_kg": 75.0, "goal_type": "build", "activity_level": "olympian"},
        {"weight_kg": 75.0, "goal_type": "build", "activity_level": "moderate", "custom_protein_g": 10},
    ],
)
def test_invalid_inputs_raise_value_error(kwargs: dict):
    with pytest.raises(ValueError):
        calculate_starting_goal(**kwargs)

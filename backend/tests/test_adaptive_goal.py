from app.services.adaptive_goal import AdaptiveGoalInput, evaluate_weekly_adaptive_goal


def test_adaptive_goal_waits_for_at_least_4_logged_days():
    res = evaluate_weekly_adaptive_goal(
        AdaptiveGoalInput(
            goal_type="build",
            current_weight_kg=75.0,
            current_protein_g=140,
            weight_delta_kg=0.2,
            volume_change_pct=15.0,
            adherence_rate=1.0,
            days_logged=2,
        )
    )
    assert res.should_adjust is False
    assert "at least 4 days" in res.reasoning


def test_adaptive_goal_raises_protein_when_building_with_rising_volume_and_high_adherence():
    res = evaluate_weekly_adaptive_goal(
        AdaptiveGoalInput(
            goal_type="build",
            current_weight_kg=80.0,
            current_protein_g=150,
            weight_delta_kg=0.3,
            volume_change_pct=18.0,
            adherence_rate=0.86,
            days_logged=7,
        )
    )
    assert res.should_adjust is True
    assert res.proposed_protein_g == 160
    assert res.delta_g == 10
    assert "+18%" in res.reasoning


def test_adaptive_goal_steps_down_when_adherence_is_low():
    res = evaluate_weekly_adaptive_goal(
        AdaptiveGoalInput(
            goal_type="lose",
            current_weight_kg=78.0,
            current_protein_g=165,
            weight_delta_kg=-0.4,
            volume_change_pct=0.0,
            adherence_rate=0.4,
            days_logged=5,
        )
    )
    assert res.should_adjust is True
    assert res.proposed_protein_g == 155
    assert res.delta_g == -10
    assert "40%" in res.reasoning

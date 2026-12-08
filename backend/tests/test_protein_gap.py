from app.services.protein_gap import CandidateFood, suggest_protein_gap_options


def _sample_catalog() -> list[CandidateFood]:
    return [
        CandidateFood(
            name="Grilled Chicken Breast",
            protein_g=46.0,
            calories=248.0,
            carbs_g=0.0,
            fat_g=5.4,
            diet_type="non_veg",
            serving_label="150 g cooked",
            log_count=10,
        ),
        CandidateFood(
            name="Non-Fat Greek Yogurt",
            protein_g=20.0,
            calories=118.0,
            carbs_g=7.2,
            fat_g=0.4,
            diet_type="veg",
            serving_label="200 g bowl",
            log_count=5,
        ),
        CandidateFood(
            name="Extra-Firm Tofu Stir-Fry",
            protein_g=18.0,
            calories=165.0,
            carbs_g=3.5,
            fat_g=9.0,
            diet_type="vegan",
            serving_label="150 g block",
            log_count=4,
        ),
        CandidateFood(
            name="Steamed Shelled Edamame",
            protein_g=18.5,
            calories=188.0,
            carbs_g=14.0,
            fat_g=8.0,
            diet_type="vegan",
            serving_label="1 cup",
            log_count=0,
        ),
        CandidateFood(
            name="Seitan Strips",
            protein_g=25.0,
            calories=140.0,
            carbs_g=6.0,
            fat_g=1.8,
            diet_type="vegan",
            serving_label="100 g",
            log_count=0,
        ),
        CandidateFood(
            name="Whey Protein Isolate Shake",
            protein_g=25.0,
            calories=120.0,
            carbs_g=2.0,
            fat_g=1.0,
            diet_type="veg",
            serving_label="1 scoop",
            log_count=0,
            is_favorite=True,
        ),
    ]


def test_protein_gap_prioritizes_most_logged_user_foods_first():
    suggestions = suggest_protein_gap_options(
        protein_remaining_g=35.0,
        user_diet_type="non_veg",
        candidates=_sample_catalog(),
    )
    assert len(suggestions) == 3
    # Top 3 should be the 3 foods with log_count > 0 in descending log_count order.
    assert [s.food_name for s in suggestions] == [
        "Grilled Chicken Breast",
        "Non-Fat Greek Yogurt",
        "Extra-Firm Tofu Stir-Fry",
    ]
    assert all(s.from_user_history for s in suggestions)
    assert "10x logged" in suggestions[0].reasoning


def test_protein_gap_strictly_respects_vegan_diet():
    suggestions = suggest_protein_gap_options(
        protein_remaining_g=30.0,
        user_diet_type="vegan",
        candidates=_sample_catalog(),
    )
    assert len(suggestions) == 3
    assert all(s.diet_type == "vegan" for s in suggestions)
    # User's logged vegan tofu must come first ahead of unlogged staples.
    assert suggestions[0].food_name == "Extra-Firm Tofu Stir-Fry"


def test_protein_gap_respects_veg_diet_excluding_non_veg():
    suggestions = suggest_protein_gap_options(
        protein_remaining_g=25.0,
        user_diet_type="veg",
        candidates=_sample_catalog(),
    )
    assert len(suggestions) == 3
    assert all(s.diet_type in {"veg", "vegan"} for s in suggestions)
    assert all("Chicken" not in s.food_name for s in suggestions)
    assert suggestions[0].food_name == "Non-Fat Greek Yogurt"


def test_protein_gap_returns_empty_when_goal_already_met():
    assert suggest_protein_gap_options(0.0, "non_veg", _sample_catalog()) == []
    assert suggest_protein_gap_options(-12.0, "veg", _sample_catalog()) == []


def test_protein_gap_scales_servings_to_close_gap():
    suggestions = suggest_protein_gap_options(
        protein_remaining_g=40.0,
        user_diet_type="veg",
        candidates=_sample_catalog(),
    )
    # 20g Greek yogurt should recommend 2.0x servings to deliver 40g exactly.
    yogurt = suggestions[0]
    assert yogurt.food_name == "Non-Fat Greek Yogurt"
    assert yogurt.recommended_servings == 2.0
    assert yogurt.protein_g == 40.0
    assert "closes your 40.0g protein gap" in yogurt.reasoning

from dataclasses import dataclass

# Strict dietary hierarchy: vegan foods are valid for veg & non_veg; veg is valid for non_veg.
ALLOWED_DIET_TYPES: dict[str, set[str]] = {
    "vegan": {"vegan"},
    "veg": {"vegan", "veg"},
    "non_veg": {"vegan", "veg", "non_veg"},
}

SERVING_STEPS = (0.5, 1.0, 1.5, 2.0)


@dataclass(frozen=True)
class CandidateFood:
    """Normalized food candidate entering the protein-gap ranker."""

    name: str
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    diet_type: str
    serving_label: str = "1 serving"
    log_count: int = 0
    is_favorite: bool = False
    food_id: str | None = None


@dataclass(frozen=True)
class ProteinGapSuggestion:
    """One ranked meal/snack recommendation sized to close the remaining protein gap."""

    food_id: str | None
    food_name: str
    recommended_servings: float
    serving_label: str
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    diet_type: str
    from_user_history: bool
    log_count: int
    reasoning: str


def is_diet_compatible(food_diet_type: str, user_diet_type: str) -> bool:
    """Return True if a food's diet_type satisfies the user's dietary preference."""
    allowed = ALLOWED_DIET_TYPES.get(user_diet_type, ALLOWED_DIET_TYPES["non_veg"])
    return food_diet_type in allowed


def _pick_best_serving(protein_per_serving: float, gap_g: float) -> float:
    """Choose a practical serving multiplier (0.5x–2.0x) closest to closing gap_g."""
    if protein_per_serving <= 0:
        return 1.0
    best_mult = 1.0
    best_error = float("inf")
    for mult in SERVING_STEPS:
        delivered = protein_per_serving * mult
        # Slightly prefer reaching/covering the gap rather than falling far short.
        error = abs(gap_g - delivered) + (2.0 if delivered > gap_g + 12.0 else 0.0)
        if error < best_error:
            best_error = error
            best_mult = mult
    return best_mult


def suggest_protein_gap_options(
    protein_remaining_g: float,
    user_diet_type: str,
    candidates: list[CandidateFood],
    max_suggestions: int = 3,
) -> list[ProteinGapSuggestion]:
    """Return up to 3 meals/snacks that close the user's remaining protein gap.

    Ranking priority:
    1. Strictly filters out foods incompatible with user_diet_type (veg, non_veg, vegan).
    2. Prioritizes the user's most-logged foods first (log_count > 0), then favorites,
       then high-protein catalog staples.
    3. Sizes servings cleanly (0.5x–2.0x) and explains why each option was picked.
    """
    if protein_remaining_g <= 0:
        return []

    compatible = [
        c
        for c in candidates
        if c.protein_g >= 5.0 and is_diet_compatible(c.diet_type, user_diet_type)
    ]
    if not compatible:
        return []

    # Deduplicate by lowercase food name, keeping the entry with the highest user log_count.
    deduped: dict[str, CandidateFood] = {}
    for item in compatible:
        key = item.name.strip().lower()
        existing = deduped.get(key)
        if existing is None or item.log_count > existing.log_count:
            deduped[key] = item

    def _score(item: CandidateFood) -> tuple[int, int, int, float, float]:
        # Tuple sorted descending:
        # 1) User has logged this food before (prioritize personal habits first)
        # 2) Higher historical log_count
        # 3) Favorited by user
        # 4) Closer delivered protein to the gap
        # 5) Higher protein density per 100 kcal
        mult = _pick_best_serving(item.protein_g, protein_remaining_g)
        delivered = item.protein_g * mult
        closeness = -abs(protein_remaining_g - delivered)
        density = item.protein_g / max(50.0, item.calories)
        return (
            1 if item.log_count > 0 else 0,
            item.log_count,
            1 if item.is_favorite else 0,
            round(closeness, 2),
            round(density, 4),
        )

    ranked = sorted(deduped.values(), key=_score, reverse=True)

    suggestions: list[ProteinGapSuggestion] = []
    for item in ranked[:max_suggestions]:
        mult = _pick_best_serving(item.protein_g, protein_remaining_g)
        delivered_p = round(item.protein_g * mult, 1)
        delivered_cal = round(item.calories * mult, 1)
        delivered_c = round(item.carbs_g * mult, 1)
        delivered_f = round(item.fat_g * mult, 1)

        if item.log_count > 0:
            origin = f"One of your most-logged foods ({item.log_count}x logged)"
        elif item.is_favorite:
            origin = "Saved in your favorites"
        else:
            origin = f"High-protein {user_diet_type.replace('_', '-')} staple"

        gap_after = max(0.0, round(protein_remaining_g - delivered_p, 1))
        coverage_note = (
            f"closes your {round(protein_remaining_g, 1)}g protein gap"
            if gap_after == 0
            else f"covers {delivered_p}g of your {round(protein_remaining_g, 1)}g remaining gap"
        )
        reasoning = (
            f"{origin}. {mult:g}x {item.serving_label} delivers {delivered_p}g protein "
            f"({int(delivered_cal)} kcal) and {coverage_note}."
        )

        suggestions.append(
            ProteinGapSuggestion(
                food_id=item.food_id,
                food_name=item.name,
                recommended_servings=mult,
                serving_label=item.serving_label,
                protein_g=delivered_p,
                calories=delivered_cal,
                carbs_g=delivered_c,
                fat_g=delivered_f,
                diet_type=item.diet_type,
                from_user_history=item.log_count > 0,
                log_count=item.log_count,
                reasoning=reasoning,
            )
        )

    return suggestions

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class ExerciseSessionSummary:
    """One completed workout's working-set summary for a specific exercise."""

    session_date: date
    best_estimated_1rm: float
    max_weight_kg: float
    total_volume_kg: float
    avg_reps: float


@dataclass(frozen=True)
class PlateauFinding:
    """Detected 3+ session plateau with a concrete coaching intervention and reasoning."""

    exercise_id: str
    exercise_name: str
    primary_muscle: str
    stalled_sessions: int
    strategy: str  # "deload" | "rep_range_change" | "variation"
    title: str
    reasoning: str
    suggested_variation: str | None = None


def detect_exercise_plateau(
    exercise_id: str,
    exercise_name: str,
    primary_muscle: str,
    sessions: list[ExerciseSessionSummary],
    alternative_exercise_name: str | None = None,
    min_stalled_sessions: int = 3,
) -> PlateauFinding | None:
    """Detect when a lift has stalled for >= 3 consecutive sessions and suggest an intervention.

    A session counts as stalled compared to the preceding baseline when NEITHER best_estimated_1rm
    (by > 0.5 kg) NOR total_volume_kg (by > 2%) improved.
    """
    if len(sessions) < min_stalled_sessions:
        return None

    ordered = sorted(sessions, key=lambda s: s.session_date)

    # Track the most recent session that set a meaningful new high in either
    # estimated 1RM (> +0.5 kg) or working volume (> +2%).
    # Sessions from last_pr_idx onward form the flat/stalled window (immune to minor dips).
    best_1rm = ordered[0].best_estimated_1rm
    best_vol = ordered[0].total_volume_kg
    last_pr_idx = 0

    for idx in range(1, len(ordered)):
        curr = ordered[idx]
        beat_1rm = curr.best_estimated_1rm > best_1rm + 0.5
        beat_vol = best_vol > 0 and curr.total_volume_kg > best_vol * 1.02
        if beat_1rm or beat_vol:
            best_1rm = max(best_1rm, curr.best_estimated_1rm)
            best_vol = max(best_vol, curr.total_volume_kg)
            last_pr_idx = idx

    stalled_count = len(ordered) - last_pr_idx

    if stalled_count < min_stalled_sessions:
        return None

    recent = ordered[-stalled_count:]
    avg_reps = sum(s.avg_reps for s in recent) / len(recent)
    latest_weight = recent[-1].max_weight_kg
    latest_1rm = recent[-1].best_estimated_1rm

    # Choose the most helpful intervention based on stall length and working rep range:
    # - 5+ sessions stalled -> Deload (-10% load for 1 week) to clear accumulated fatigue.
    # - Low-rep heavy work (<= 6 reps) -> Shift to 8–10 hypertrophy rep range for new stimulus.
    # - Moderate/high reps with a same-muscle variation available -> Swap to variation for 3–4 weeks.
    if stalled_count >= 5:
        deload_kg = round(latest_weight * 0.9, 1)
        strategy = "deload"
        title = f"Deload {exercise_name} for 1 week"
        reasoning = (
            f"{exercise_name} has stalled for {stalled_count} consecutive sessions around "
            f"{latest_1rm:.1f} kg est. 1RM with no volume gain. Take a 1-week deload at "
            f"~{deload_kg} kg (-10%) to clear fatigue, then rebuild."
        )
        variation = None
    elif avg_reps <= 6.5:
        strategy = "rep_range_change"
        title = f"Switch {exercise_name} to 8–10 reps"
        reasoning = (
            f"{exercise_name} has flatlined for {stalled_count} sessions at low reps "
            f"(avg {avg_reps:.1f} reps, est. 1RM {latest_1rm:.1f} kg). Drop load ~10% and "
            "work in the 8–10 rep range for 3 weeks to build hypertrophy and break the stall."
        )
        variation = None
    elif alternative_exercise_name:
        strategy = "variation"
        title = f"Try {alternative_exercise_name} as a variation"
        reasoning = (
            f"{exercise_name} has stalled for {stalled_count} consecutive sessions "
            f"(est. 1RM ~{latest_1rm:.1f} kg). Rotate in {alternative_exercise_name} "
            f"(same {primary_muscle} target) for 3–4 weeks to introduce a fresh strength curve."
        )
        variation = alternative_exercise_name
    else:
        deload_kg = round(latest_weight * 0.9, 1)
        strategy = "deload"
        title = f"Take a 1-week deload on {exercise_name}"
        reasoning = (
            f"{exercise_name} has stalled for {stalled_count} sessions around {latest_1rm:.1f} kg "
            f"est. 1RM. Reduce working weight to ~{deload_kg} kg (-10%) for one week."
        )
        variation = None

    return PlateauFinding(
        exercise_id=exercise_id,
        exercise_name=exercise_name,
        primary_muscle=primary_muscle,
        stalled_sessions=stalled_count,
        strategy=strategy,
        title=title,
        reasoning=reasoning,
        suggested_variation=variation,
    )

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass(frozen=True)
class DailyProteinPoint:
    """One day's protein intake summary for the 7-day history chart."""

    date: date
    protein_g: float
    goal_g: int
    hit_goal: bool


@dataclass(frozen=True)
class StreakSummary:
    """Current and best daily streaks for hitting protein targets (within 90% threshold)."""

    current_streak: int
    best_streak: int
    hit_today: bool


def calculate_estimated_1rm(weight_kg: float, reps: int) -> float:
    """Estimate 1-rep max via the Epley formula: weight * (1 + reps / 30)."""
    if weight_kg <= 0 or reps <= 0:
        return 0.0
    if reps == 1:
        return round(weight_kg, 2)
    return round(weight_kg * (1.0 + reps / 30.0), 2)


def build_seven_day_history(
    target_date: date,
    daily_totals: dict[date, float],
    daily_goal_g: int,
) -> list[DailyProteinPoint]:
    """Return 7 chronological DailyProteinPoint entries ending on target_date."""
    threshold = daily_goal_g * 0.9 if daily_goal_g > 0 else 0
    history: list[DailyProteinPoint] = []
    for offset in range(6, -1, -1):
        day = target_date - timedelta(days=offset)
        protein = round(daily_totals.get(day, 0.0), 1)
        history.append(
            DailyProteinPoint(
                date=day,
                protein_g=protein,
                goal_g=daily_goal_g,
                hit_goal=daily_goal_g > 0 and protein >= threshold,
            )
        )
    return history


def calculate_protein_streaks(
    target_date: date,
    daily_totals: dict[date, float],
    daily_goal_g: int,
    adherence_ratio: float = 0.9,
) -> StreakSummary:
    """Compute current and all-time best daily protein streaks from logged totals.

    A day counts as a hit when protein >= daily_goal_g * adherence_ratio (default 90%).
    If today is not yet hit, current streak still counts consecutive hits up to yesterday
    so the user sees their active streak intact while finishing today.
    """
    if daily_goal_g <= 0:
        return StreakSummary(current_streak=0, best_streak=0, hit_today=False)

    threshold = daily_goal_g * adherence_ratio
    hit_days = sorted(day for day, total in daily_totals.items() if total >= threshold and day <= target_date)
    hit_set = set(hit_days)
    hit_today = target_date in hit_set

    # Compute current streak walking backward from today (or yesterday if today is still in progress).
    cursor = target_date if hit_today else target_date - timedelta(days=1)
    current_streak = 0
    while cursor in hit_set:
        current_streak += 1
        cursor -= timedelta(days=1)

    # Compute all-time best consecutive run across all hit days.
    best_streak = 0
    run = 0
    prev_day: date | None = None
    for day in hit_days:
        if prev_day is not None and (day - prev_day).days == 1:
            run += 1
        else:
            run = 1
        best_streak = max(best_streak, run)
        prev_day = day

    return StreakSummary(
        current_streak=current_streak,
        best_streak=best_streak,
        hit_today=hit_today,
    )

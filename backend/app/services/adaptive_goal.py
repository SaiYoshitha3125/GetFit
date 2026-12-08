from dataclasses import dataclass


@dataclass(frozen=True)
class AdaptiveGoalInput:
    """Weekly snapshot used to evaluate whether a protein goal adjustment is warranted."""

    goal_type: str  # build | maintain | lose
    current_weight_kg: float
    current_protein_g: int
    weight_delta_kg: float  # Recent 7d avg weight minus prior 7d avg (or earliest -> latest)
    volume_change_pct: float  # % change in weekly training volume (e.g., +15.0 means +15%)
    adherence_rate: float  # 0.0 to 1.0 fraction of the last 7 days hitting >= 90% protein target
    days_logged: int


@dataclass(frozen=True)
class AdaptiveGoalProposal:
    """Transparent weekly protein adjustment proposal requiring user approval."""

    should_adjust: bool
    current_protein_g: int
    proposed_protein_g: int
    delta_g: int
    proposed_g_per_kg: float
    title: str
    reasoning: str


def evaluate_weekly_adaptive_goal(data: AdaptiveGoalInput) -> AdaptiveGoalProposal:
    """Compare weight trend, training volume, and adherence to propose a protein adjustment.

    Never applies changes automatically; caller creates a pending Suggestion for user approval.
    """
    weight = max(30.0, data.current_weight_kg)
    min_protein = round(weight * 1.2)
    max_protein = round(weight * 2.4)

    if data.days_logged < 4:
        return AdaptiveGoalProposal(
            should_adjust=False,
            current_protein_g=data.current_protein_g,
            proposed_protein_g=data.current_protein_g,
            delta_g=0,
            proposed_g_per_kg=round(data.current_protein_g / weight, 2),
            title="Keep current protein goal while gathering data",
            reasoning=(
                f"Only {data.days_logged} days of nutrition logs were recorded this week. "
                "Log at least 4 days so weekly adherence and trends are reliable before adjusting."
            ),
        )

    delta_g = 0
    reasons: list[str] = []

    # 1. Low adherence -> step down slightly so the target feels sustainable and builds momentum.
    if data.adherence_rate < 0.55:
        delta_g = -10
        reasons.append(
            f"Protein adherence was {int(data.adherence_rate * 100)}% over the past week; "
            "a modest -10 g step makes daily consistency easier to rebuild."
        )
    else:
        # 2. Fat-loss goal with rapid weight drop -> raise protein to protect lean mass.
        if data.goal_type == "lose" and data.weight_delta_kg <= -0.7:
            delta_g += 10
            reasons.append(
                f"Weight dropped by {abs(data.weight_delta_kg):.1f} kg this week during a cut; "
                "+10 g protein helps preserve lean muscle mass."
            )
        # 3. Muscle-building goal with rising training volume and solid adherence -> nudge up.
        elif data.goal_type == "build" and data.volume_change_pct >= 10.0 and data.adherence_rate >= 0.75:
            delta_g += 10
            reasons.append(
                f"Weekly training volume rose +{data.volume_change_pct:.0f}% with "
                f"{int(data.adherence_rate * 100)}% protein adherence; +10 g supports recovery."
            )
        # 4. Noticeable bodyweight increase (> 1.0 kg) -> keep g/kg proportional.
        elif data.weight_delta_kg >= 1.0 and data.adherence_rate >= 0.75:
            delta_g += 5
            reasons.append(
                f"Bodyweight increased +{data.weight_delta_kg:.1f} kg with strong adherence; "
                "+5 g keeps your protein-per-kg ratio aligned."
            )
        # 5. Significant training volume drop (< -20%) while maintaining -> slight dial-back option.
        elif data.goal_type == "maintain" and data.volume_change_pct <= -20.0:
            delta_g -= 5
            reasons.append(
                f"Training volume decreased {data.volume_change_pct:.0f}% this week while maintaining; "
                "-5 g reflects lower recovery demand."
            )

    proposed = max(min_protein, min(max_protein, data.current_protein_g + delta_g))
    actual_delta = proposed - data.current_protein_g
    proposed_g_per_kg = round(proposed / weight, 2)

    if actual_delta == 0:
        return AdaptiveGoalProposal(
            should_adjust=False,
            current_protein_g=data.current_protein_g,
            proposed_protein_g=data.current_protein_g,
            delta_g=0,
            proposed_g_per_kg=proposed_g_per_kg,
            title="Current protein target is on track",
            reasoning=(
                f"Weight trend ({data.weight_delta_kg:+.1f} kg), volume change "
                f"({data.volume_change_pct:+.0f}%), and adherence ({int(data.adherence_rate * 100)}%) "
                f"match your '{data.goal_type}' goal at {data.current_protein_g} g/day "
                f"({proposed_g_per_kg} g/kg). No change needed this week."
            ),
        )

    direction = f"+{actual_delta}g" if actual_delta > 0 else f"{actual_delta}g"
    return AdaptiveGoalProposal(
        should_adjust=True,
        current_protein_g=data.current_protein_g,
        proposed_protein_g=proposed,
        delta_g=actual_delta,
        proposed_g_per_kg=proposed_g_per_kg,
        title=f"Adjust daily protein goal by {direction} ({proposed} g/day)",
        reasoning=" ".join(reasons)
        + f" Proposed target: {proposed} g/day ({proposed_g_per_kg} g/kg). Approve to apply.",
    )

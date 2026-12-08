import uuid
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.exercise import Exercise
from app.models.food import Food, FoodLog
from app.models.goal import Goal
from app.models.suggestion import Suggestion
from app.models.tracking import WeightLog
from app.models.user import User
from app.models.workout import Workout, WorkoutSet
from app.schemas.dashboard import SuggestionOut
from app.schemas.intelligence import (
    AdaptiveGoalEvaluationOut,
    DetectedMealItemOut,
    MealPhotoAnalysisOut,
    PlateauOut,
    ProteinGapOptionOut,
    ProteinGapResponse,
)
from app.services.adaptive_goal import AdaptiveGoalInput, evaluate_weekly_adaptive_goal
from app.services.plateau_detector import ExerciseSessionSummary, detect_exercise_plateau
from app.services.protein_gap import CandidateFood, suggest_protein_gap_options
from app.services.vision_meal import analyze_meal_photo_in_memory

router = APIRouter(prefix="/api/v1", tags=["intelligence"])


@router.post("/meals/analyze-photo", response_model=MealPhotoAnalysisOut)
async def analyze_meal_photo(
    photo: UploadFile = File(...),
    _: User = Depends(get_current_user),
) -> MealPhotoAnalysisOut:
    """Analyze a plate photo in memory via the Vision API; photo bytes are never stored."""
    content_type = photo.content_type or "image/jpeg"
    image_bytes = await photo.read()
    try:
        analysis = await analyze_meal_photo_in_memory(
            image_bytes=image_bytes,
            content_type=content_type,
            filename=photo.filename or "",
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Vision model request failed. Please retry or log manually.",
        )
    finally:
        await photo.close()
        del image_bytes

    return MealPhotoAnalysisOut(
        items=[DetectedMealItemOut(**item.__dict__) for item in analysis.items],
        provider=analysis.provider,
        notes=analysis.notes,
        photo_stored=False,
    )


@router.get("/suggestions/protein-gap", response_model=ProteinGapResponse)
async def get_protein_gap_suggestions(
    target_date: date = Query(default_factory=date.today, alias="date"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProteinGapResponse:
    """Suggest 3 meals/snacks that close today's protein gap, prioritizing most-logged foods."""
    active_goal = (
        await db.execute(
            select(Goal)
            .where(Goal.user_id == current_user.id, Goal.is_active.is_(True))
            .order_by(Goal.effective_from.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    protein_goal = active_goal.daily_protein_g if active_goal else 140

    logged_protein = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(FoodLog.protein_g), 0.0)).where(
                    FoodLog.user_id == current_user.id,
                    FoodLog.logged_date == target_date,
                )
            )
        ).scalar_one()
    )
    remaining = round(max(0.0, protein_goal - logged_protein), 1)

    if remaining <= 0:
        return ProteinGapResponse(
            date=target_date,
            protein_logged_g=round(logged_protein, 1),
            protein_goal_g=protein_goal,
            protein_remaining_g=0.0,
            diet_type=current_user.diet_type,
            suggestions=[],
        )

    # Load user's food log frequency counts.
    freq_rows = (
        await db.execute(
            select(
                FoodLog.food_name,
                func.count(FoodLog.id).label("cnt"),
                func.avg(FoodLog.protein_g / func.nullif(FoodLog.servings, 0)).label("avg_p"),
                func.avg(FoodLog.calories / func.nullif(FoodLog.servings, 0)).label("avg_cal"),
                func.avg(FoodLog.carbs_g / func.nullif(FoodLog.servings, 0)).label("avg_c"),
                func.avg(FoodLog.fat_g / func.nullif(FoodLog.servings, 0)).label("avg_f"),
            )
            .where(FoodLog.user_id == current_user.id)
            .group_by(FoodLog.food_name)
        )
    ).all()
    counts_by_name = {r.food_name.strip().lower(): int(r.cnt) for r in freq_rows}

    # Gather catalog + user foods to know diet_type & serving_label accurately.
    food_rows = (
        await db.execute(
            select(Food).where(or_(Food.user_id == current_user.id, Food.user_id.is_(None)))
        )
    ).scalars().all()

    candidates: list[CandidateFood] = []
    known_names: set[str] = set()
    for f in food_rows:
        key = f.name.strip().lower()
        known_names.add(key)
        candidates.append(
            CandidateFood(
                food_id=str(f.id),
                name=f.name,
                protein_g=f.protein_g,
                calories=f.calories,
                carbs_g=f.carbs_g,
                fat_g=f.fat_g,
                diet_type=f.diet_type,
                serving_label=f.serving_label,
                log_count=counts_by_name.get(key, 0),
                is_favorite=f.is_favorite,
            )
        )

    # Include frequently logged custom/ad-hoc food names not present in `foods`.
    for row in freq_rows:
        key = row.food_name.strip().lower()
        if key in known_names:
            continue
        candidates.append(
            CandidateFood(
                food_id=None,
                name=row.food_name,
                protein_g=round(float(row.avg_p or 0.0), 1),
                calories=round(float(row.avg_cal or 0.0), 1),
                carbs_g=round(float(row.avg_c or 0.0), 1),
                fat_g=round(float(row.avg_f or 0.0), 1),
                diet_type=current_user.diet_type,
                serving_label="1 logged serving",
                log_count=int(row.cnt),
                is_favorite=False,
            )
        )

    ranked = suggest_protein_gap_options(
        protein_remaining_g=remaining,
        user_diet_type=current_user.diet_type,
        candidates=candidates,
        max_suggestions=3,
    )

    return ProteinGapResponse(
        date=target_date,
        protein_logged_g=round(logged_protein, 1),
        protein_goal_g=protein_goal,
        protein_remaining_g=remaining,
        diet_type=current_user.diet_type,
        suggestions=[ProteinGapOptionOut(**opt.__dict__) for opt in ranked],
    )


@router.post("/suggestions/adaptive-goal/evaluate", response_model=AdaptiveGoalEvaluationOut)
async def evaluate_adaptive_goal(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AdaptiveGoalEvaluationOut:
    """Compare weekly weight trend, training volume, and adherence; propose an approval-gated goal."""
    active_goal = (
        await db.execute(
            select(Goal)
            .where(Goal.user_id == current_user.id, Goal.is_active.is_(True))
            .order_by(Goal.effective_from.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    current_protein_g = active_goal.daily_protein_g if active_goal else 140
    today = date.today()
    seven_days_ago = today - timedelta(days=7)
    fourteen_days_ago = today - timedelta(days=14)

    # 1. Adherence over the last 7 days
    recent_food_rows = (
        await db.execute(
            select(FoodLog.logged_date, func.sum(FoodLog.protein_g))
            .where(
                FoodLog.user_id == current_user.id,
                FoodLog.logged_date >= seven_days_ago,
                FoodLog.logged_date <= today,
            )
            .group_by(FoodLog.logged_date)
        )
    ).all()
    days_logged = len(recent_food_rows)
    hits = sum(1 for _, total in recent_food_rows if float(total) >= current_protein_g * 0.9)
    adherence_rate = hits / max(1, days_logged)

    # 2. Weight trend over the past 14 days
    weight_rows = (
        await db.execute(
            select(WeightLog)
            .where(WeightLog.user_id == current_user.id, WeightLog.logged_date >= fourteen_days_ago)
            .order_by(WeightLog.logged_date.asc(), WeightLog.logged_at.asc())
        )
    ).scalars().all()
    if len(weight_rows) >= 2:
        weight_delta_kg = round(weight_rows[-1].weight_kg - weight_rows[0].weight_kg, 2)
        current_weight_kg = weight_rows[-1].weight_kg
    else:
        weight_delta_kg = 0.0
        current_weight_kg = current_user.weight_kg or 75.0

    # 3. Training volume comparison (last 7 days vs prior 7 days)
    now_utc = datetime.now(timezone.utc)
    dt_7d = now_utc - timedelta(days=7)
    dt_14d = now_utc - timedelta(days=14)

    set_rows = (
        await db.execute(
            select(WorkoutSet.weight_kg, WorkoutSet.reps, Workout.started_at)
            .join(Workout, WorkoutSet.workout_id == Workout.id)
            .where(
                Workout.user_id == current_user.id,
                WorkoutSet.is_warmup.is_(False),
                Workout.started_at >= dt_14d,
            )
        )
    ).all()
    recent_vol = 0.0
    prior_vol = 0.0
    for w_kg, reps, started_at in set_rows:
        vol = (w_kg * reps) if w_kg > 0 else float(reps)
        ts = started_at if started_at.tzinfo else started_at.replace(tzinfo=timezone.utc)
        if ts >= dt_7d:
            recent_vol += vol
        else:
            prior_vol += vol

    if prior_vol > 0:
        volume_change_pct = round(((recent_vol - prior_vol) / prior_vol) * 100.0, 1)
    elif recent_vol > 0:
        volume_change_pct = 15.0
    else:
        volume_change_pct = 0.0

    proposal = evaluate_weekly_adaptive_goal(
        AdaptiveGoalInput(
            goal_type=current_user.goal_type,
            current_weight_kg=current_weight_kg,
            current_protein_g=current_protein_g,
            weight_delta_kg=weight_delta_kg,
            volume_change_pct=volume_change_pct,
            adherence_rate=adherence_rate,
            days_logged=days_logged,
        )
    )

    suggestion_out: SuggestionOut | None = None
    if proposal.should_adjust:
        # Replace any older pending adaptive_goal suggestion to keep inbox crisp.
        await db.execute(
            update(Suggestion)
            .where(
                Suggestion.user_id == current_user.id,
                Suggestion.type == "adaptive_goal",
                Suggestion.status == "pending",
            )
            .values(status="dismissed", resolved_at=now_utc)
        )
        suggestion = Suggestion(
            user_id=current_user.id,
            type="adaptive_goal",
            status="pending",
            title=proposal.title,
            reasoning=proposal.reasoning,
            payload={
                "current_protein_g": proposal.current_protein_g,
                "proposed_protein_g": proposal.proposed_protein_g,
                "delta_g": proposal.delta_g,
                "proposed_g_per_kg": proposal.proposed_g_per_kg,
                "weight_delta_kg": weight_delta_kg,
                "volume_change_pct": volume_change_pct,
                "adherence_rate": round(adherence_rate, 2),
            },
        )
        db.add(suggestion)
        await db.commit()
        await db.refresh(suggestion)
        suggestion_out = SuggestionOut.model_validate(suggestion)

    return AdaptiveGoalEvaluationOut(
        should_adjust=proposal.should_adjust,
        current_protein_g=proposal.current_protein_g,
        proposed_protein_g=proposal.proposed_protein_g,
        delta_g=proposal.delta_g,
        proposed_g_per_kg=proposal.proposed_g_per_kg,
        title=proposal.title,
        reasoning=proposal.reasoning,
        suggestion=suggestion_out,
    )


@router.get("/suggestions/plateaus", response_model=list[PlateauOut])
async def get_plateau_suggestions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PlateauOut]:
    """Scan user's logged lifts for 3+ stalled sessions and suggest deload, rep shift, or variation."""
    rows = (
        await db.execute(
            select(WorkoutSet, Workout.started_at, Exercise)
            .join(Workout, WorkoutSet.workout_id == Workout.id)
            .join(Exercise, WorkoutSet.exercise_id == Exercise.id)
            .where(Workout.user_id == current_user.id, WorkoutSet.is_warmup.is_(False))
            .order_by(Workout.started_at.asc())
        )
    ).all()

    if not rows:
        return []

    # Group sets by (exercise_id, workout_id) into per-session summaries.
    ex_meta: dict[uuid.UUID, Exercise] = {}
    per_ex_sessions: dict[uuid.UUID, dict[uuid.UUID, dict]] = defaultdict(dict)
    for ws, started_at, ex in rows:
        ex_meta[ex.id] = ex
        bucket = per_ex_sessions[ex.id].setdefault(
            ws.workout_id,
            {
                "session_date": started_at.date(),
                "best_estimated_1rm": 0.0,
                "max_weight_kg": 0.0,
                "total_volume_kg": 0.0,
                "reps_list": [],
            },
        )
        bucket["best_estimated_1rm"] = max(bucket["best_estimated_1rm"], ws.estimated_1rm)
        bucket["max_weight_kg"] = max(bucket["max_weight_kg"], ws.weight_kg)
        vol = (ws.weight_kg * ws.reps) if ws.weight_kg > 0 else float(ws.reps)
        bucket["total_volume_kg"] += vol
        bucket["reps_list"].append(ws.reps)

    # Load all exercises to recommend same-muscle variations cleanly.
    all_exercises = (await db.execute(select(Exercise))).scalars().all()
    by_muscle: dict[str, list[Exercise]] = defaultdict(list)
    for ex in all_exercises:
        by_muscle[ex.primary_muscle].append(ex)

    # Load existing pending plateau suggestions so we don't spam duplicates.
    existing_pending = (
        await db.execute(
            select(Suggestion).where(
                Suggestion.user_id == current_user.id,
                Suggestion.type == "plateau",
                Suggestion.status == "pending",
            )
        )
    ).scalars().all()
    existing_by_ex_id = {
        str(s.payload.get("exercise_id")): s for s in existing_pending if s.payload.get("exercise_id")
    }

    findings: list[PlateauOut] = []
    dirty = False
    for ex_id, workout_map in per_ex_sessions.items():
        ex = ex_meta[ex_id]
        summaries = [
            ExerciseSessionSummary(
                session_date=b["session_date"],
                best_estimated_1rm=round(b["best_estimated_1rm"], 2),
                max_weight_kg=round(b["max_weight_kg"], 2),
                total_volume_kg=round(b["total_volume_kg"], 1),
                avg_reps=sum(b["reps_list"]) / max(1, len(b["reps_list"])),
            )
            for b in workout_map.values()
        ]
        alt = next((cand.name for cand in by_muscle[ex.primary_muscle] if cand.id != ex.id), None)
        finding = detect_exercise_plateau(
            exercise_id=str(ex.id),
            exercise_name=ex.name,
            primary_muscle=ex.primary_muscle,
            sessions=summaries,
            alternative_exercise_name=alt,
        )
        if finding is None:
            continue

        sugg = existing_by_ex_id.get(str(ex.id))
        if sugg is None:
            sugg = Suggestion(
                user_id=current_user.id,
                type="plateau",
                status="pending",
                title=finding.title,
                reasoning=finding.reasoning,
                payload={
                    "exercise_id": str(ex.id),
                    "exercise_name": ex.name,
                    "strategy": finding.strategy,
                    "stalled_sessions": finding.stalled_sessions,
                    "suggested_variation": finding.suggested_variation,
                },
            )
            db.add(sugg)
            await db.flush()
            dirty = True

        findings.append(
            PlateauOut(
                exercise_id=ex.id,
                exercise_name=finding.exercise_name,
                primary_muscle=finding.primary_muscle,
                stalled_sessions=finding.stalled_sessions,
                strategy=finding.strategy,
                title=finding.title,
                reasoning=finding.reasoning,
                suggested_variation=finding.suggested_variation,
                suggestion_id=sugg.id,
            )
        )

    if dirty:
        await db.commit()
    return findings


@router.get("/suggestions", response_model=list[SuggestionOut])
async def list_suggestions(
    status_filter: str = Query(default="pending", alias="status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[SuggestionOut]:
    stmt = select(Suggestion).where(Suggestion.user_id == current_user.id)
    if status_filter != "all":
        stmt = stmt.where(Suggestion.status == status_filter)
    stmt = stmt.order_by(desc(Suggestion.created_at)).limit(25)
    rows = (await db.execute(stmt)).scalars().all()
    return [SuggestionOut.model_validate(r) for r in rows]


@router.post("/suggestions/{suggestion_id}/accept", response_model=SuggestionOut)
async def accept_suggestion(
    suggestion_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SuggestionOut:
    """Explicitly approve a suggestion; for adaptive_goal, activates the new Goal row."""
    suggestion = (
        await db.execute(
            select(Suggestion).where(
                Suggestion.id == suggestion_id, Suggestion.user_id == current_user.id
            )
        )
    ).scalar_one_or_none()
    if suggestion is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suggestion not found.")

    now_utc = datetime.now(timezone.utc)
    if suggestion.type == "adaptive_goal" and suggestion.status == "pending":
        proposed_protein = int(suggestion.payload.get("proposed_protein_g", 0))
        if proposed_protein >= 30:
            active_goal = (
                await db.execute(
                    select(Goal)
                    .where(Goal.user_id == current_user.id, Goal.is_active.is_(True))
                    .order_by(Goal.effective_from.desc())
                    .limit(1)
                )
            ).scalar_one_or_none()
            weight_kg = current_user.weight_kg or 75.0
            await db.execute(
                update(Goal)
                .where(Goal.user_id == current_user.id, Goal.is_active.is_(True))
                .values(is_active=False)
            )
            db.add(
                Goal(
                    user_id=current_user.id,
                    daily_protein_g=proposed_protein,
                    protein_per_kg=round(proposed_protein / weight_kg, 2),
                    daily_calories=active_goal.daily_calories if active_goal else 2200,
                    daily_carbs_g=active_goal.daily_carbs_g if active_goal else 200,
                    daily_fat_g=active_goal.daily_fat_g if active_goal else 65,
                    source="adaptive",
                    reasoning=suggestion.reasoning,
                    is_active=True,
                    effective_from=now_utc,
                )
            )

    suggestion.status = "accepted"
    suggestion.resolved_at = now_utc
    await db.commit()
    await db.refresh(suggestion)
    return SuggestionOut.model_validate(suggestion)


@router.post("/suggestions/{suggestion_id}/dismiss", response_model=SuggestionOut)
async def dismiss_suggestion(
    suggestion_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SuggestionOut:
    suggestion = (
        await db.execute(
            select(Suggestion).where(
                Suggestion.id == suggestion_id, Suggestion.user_id == current_user.id
            )
        )
    ).scalar_one_or_none()
    if suggestion is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suggestion not found.")

    suggestion.status = "dismissed"
    suggestion.resolved_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(suggestion)
    return SuggestionOut.model_validate(suggestion)

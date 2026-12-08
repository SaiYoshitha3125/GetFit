import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.food import FoodLog
from app.models.goal import Goal
from app.models.suggestion import Suggestion
from app.models.tracking import WaterLog, WeightLog
from app.models.user import User
from app.models.workout import Workout, WorkoutSet
from app.schemas.dashboard import (
    DailyProteinPointOut,
    DashboardOut,
    SuggestionOut,
    SyncBatchRequest,
    SyncBatchResponse,
    WaterLogCreate,
    WaterLogOut,
    WeightLogCreate,
    WeightLogOut,
)
from app.services.streaks import (
    build_seven_day_history,
    calculate_estimated_1rm,
    calculate_protein_streaks,
)

router = APIRouter(prefix="/api/v1", tags=["dashboard & tracking"])


@router.get("/dashboard", response_model=DashboardOut)
async def get_dashboard(
    target_date: date = Query(default_factory=date.today, alias="date"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DashboardOut:
    active_goal = (
        await db.execute(
            select(Goal)
            .where(Goal.user_id == current_user.id, Goal.is_active.is_(True))
            .order_by(Goal.effective_from.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    protein_goal = active_goal.daily_protein_g if active_goal else 130
    calories_goal = active_goal.daily_calories if active_goal else 2200
    carbs_goal = active_goal.daily_carbs_g if active_goal else 220
    fat_goal = active_goal.daily_fat_g if active_goal else 65

    # Today's macro totals from food_logs.
    today_totals = (
        await db.execute(
            select(
                func.coalesce(func.sum(FoodLog.protein_g), 0.0),
                func.coalesce(func.sum(FoodLog.calories), 0.0),
                func.coalesce(func.sum(FoodLog.carbs_g), 0.0),
                func.coalesce(func.sum(FoodLog.fat_g), 0.0),
            ).where(FoodLog.user_id == current_user.id, FoodLog.logged_date == target_date)
        )
    ).one()

    protein_g = round(float(today_totals[0]), 1)
    calories = round(float(today_totals[1]), 1)
    carbs_g = round(float(today_totals[2]), 1)
    fat_g = round(float(today_totals[3]), 1)
    protein_remaining = round(max(0.0, protein_goal - protein_g), 1)

    # Today's water total.
    water_ml = int(
        (
            await db.execute(
                select(func.coalesce(func.sum(WaterLog.amount_ml), 0)).where(
                    WaterLog.user_id == current_user.id, WaterLog.logged_date == target_date
                )
            )
        ).scalar_one()
    )

    # Daily protein totals across recent history (up to 90 days) for 7-day chart & streaks.
    history_rows = (
        await db.execute(
            select(FoodLog.logged_date, func.sum(FoodLog.protein_g))
            .where(
                FoodLog.user_id == current_user.id,
                FoodLog.logged_date <= target_date,
                FoodLog.logged_date >= target_date - timedelta(days=90),
            )
            .group_by(FoodLog.logged_date)
        )
    ).all()
    daily_totals = {row[0]: float(row[1]) for row in history_rows}

    history_7d = build_seven_day_history(target_date, daily_totals, protein_goal)
    streaks = calculate_protein_streaks(target_date, daily_totals, protein_goal)

    pending_suggestions = (
        await db.execute(
            select(Suggestion)
            .where(Suggestion.user_id == current_user.id, Suggestion.status == "pending")
            .order_by(desc(Suggestion.created_at))
            .limit(5)
        )
    ).scalars().all()

    return DashboardOut(
        date=target_date,
        protein_g=protein_g,
        protein_goal_g=protein_goal,
        protein_remaining_g=protein_remaining,
        calories=calories,
        calories_goal=calories_goal,
        carbs_g=carbs_g,
        carbs_goal_g=carbs_goal,
        fat_g=fat_g,
        fat_goal_g=fat_goal,
        water_ml=water_ml,
        water_target_ml=current_user.water_target_ml,
        current_streak=streaks.current_streak,
        best_streak=streaks.best_streak,
        hit_today=streaks.hit_today,
        history_7d=[DailyProteinPointOut(**p.__dict__) for p in history_7d],
        pending_suggestions=[SuggestionOut.model_validate(s) for s in pending_suggestions],
    )


@router.get("/water-logs", response_model=list[WaterLogOut])
async def list_water_logs(
    logged_date: date = Query(default_factory=date.today, alias="date"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[WaterLogOut]:
    rows = (
        await db.execute(
            select(WaterLog)
            .where(WaterLog.user_id == current_user.id, WaterLog.logged_date == logged_date)
            .order_by(desc(WaterLog.logged_at))
        )
    ).scalars().all()
    return [WaterLogOut.model_validate(r) for r in rows]


@router.post("/water-logs", response_model=WaterLogOut, status_code=status.HTTP_201_CREATED)
async def create_water_log(
    payload: WaterLogCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WaterLogOut:
    if payload.client_id is not None:
        existing = (
            await db.execute(
                select(WaterLog).where(
                    WaterLog.client_id == payload.client_id,
                    WaterLog.user_id == current_user.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return WaterLogOut.model_validate(existing)

    entry = WaterLog(
        client_id=payload.client_id,
        user_id=current_user.id,
        amount_ml=payload.amount_ml,
        logged_date=payload.logged_date or date.today(),
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return WaterLogOut.model_validate(entry)


@router.delete("/water-logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_water_log(
    log_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    entry = (
        await db.execute(
            select(WaterLog).where(WaterLog.id == log_id, WaterLog.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Water log not found.")
    await db.delete(entry)
    await db.commit()


@router.get("/weight-logs", response_model=list[WeightLogOut])
async def list_weight_logs(
    days: int = Query(default=30, ge=7, le=365),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[WeightLogOut]:
    since = date.today() - timedelta(days=days)
    rows = (
        await db.execute(
            select(WeightLog)
            .where(WeightLog.user_id == current_user.id, WeightLog.logged_date >= since)
            .order_by(WeightLog.logged_date.asc(), WeightLog.logged_at.asc())
        )
    ).scalars().all()
    return [WeightLogOut.model_validate(r) for r in rows]


@router.post("/weight-logs", response_model=WeightLogOut, status_code=status.HTTP_201_CREATED)
async def create_weight_log(
    payload: WeightLogCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WeightLogOut:
    if payload.client_id is not None:
        existing = (
            await db.execute(
                select(WeightLog).where(
                    WeightLog.client_id == payload.client_id,
                    WeightLog.user_id == current_user.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return WeightLogOut.model_validate(existing)

    entry = WeightLog(
        client_id=payload.client_id,
        user_id=current_user.id,
        weight_kg=round(payload.weight_kg, 2),
        logged_date=payload.logged_date or date.today(),
    )
    current_user.weight_kg = round(payload.weight_kg, 2)
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return WeightLogOut.model_validate(entry)


@router.post("/sync", response_model=SyncBatchResponse)
async def sync_offline_batch(
    payload: SyncBatchRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SyncBatchResponse:
    """Idempotently ingest queued offline food, water, weight, and workout logs via client_id."""
    synced_food = 0
    for item in payload.food_logs:
        if item.client_id is not None:
            exists = (
                await db.execute(select(FoodLog.id).where(FoodLog.client_id == item.client_id))
            ).scalar_one_or_none()
            if exists is not None:
                continue
        db.add(
            FoodLog(
                client_id=item.client_id,
                user_id=current_user.id,
                food_id=item.food_id,
                food_name=item.food_name.strip(),
                servings=round(item.servings, 2),
                protein_g=round(item.protein_g, 1),
                calories=round(item.calories, 1),
                carbs_g=round(item.carbs_g, 1),
                fat_g=round(item.fat_g, 1),
                meal_type=item.meal_type,
                source=item.source,
                logged_date=item.logged_date or date.today(),
            )
        )
        synced_food += 1

    synced_water = 0
    for item in payload.water_logs:
        if item.client_id is not None:
            exists = (
                await db.execute(select(WaterLog.id).where(WaterLog.client_id == item.client_id))
            ).scalar_one_or_none()
            if exists is not None:
                continue
        db.add(
            WaterLog(
                client_id=item.client_id,
                user_id=current_user.id,
                amount_ml=item.amount_ml,
                logged_date=item.logged_date or date.today(),
            )
        )
        synced_water += 1

    synced_weight = 0
    for item in payload.weight_logs:
        if item.client_id is not None:
            exists = (
                await db.execute(select(WeightLog.id).where(WeightLog.client_id == item.client_id))
            ).scalar_one_or_none()
            if exists is not None:
                continue
        db.add(
            WeightLog(
                client_id=item.client_id,
                user_id=current_user.id,
                weight_kg=round(item.weight_kg, 2),
                logged_date=item.logged_date or date.today(),
            )
        )
        current_user.weight_kg = round(item.weight_kg, 2)
        synced_weight += 1

    synced_workouts = 0
    for w_in in payload.workouts:
        if w_in.client_id is not None:
            exists = (
                await db.execute(select(Workout.id).where(Workout.client_id == w_in.client_id))
            ).scalar_one_or_none()
            if exists is not None:
                continue
        workout = Workout(
            client_id=w_in.client_id,
            user_id=current_user.id,
            title=w_in.title.strip() or "Workout",
            notes=w_in.notes.strip(),
            started_at=w_in.started_at or datetime.now(timezone.utc),
            completed_at=w_in.completed_at,
        )
        db.add(workout)
        await db.flush()
        for idx, s_in in enumerate(w_in.sets, start=1):
            db.add(
                WorkoutSet(
                    client_id=s_in.client_id,
                    workout_id=workout.id,
                    exercise_id=s_in.exercise_id,
                    set_number=s_in.set_number or idx,
                    reps=s_in.reps,
                    weight_kg=round(s_in.weight_kg, 2),
                    rpe=s_in.rpe,
                    is_warmup=s_in.is_warmup,
                    estimated_1rm=calculate_estimated_1rm(s_in.weight_kg, s_in.reps),
                )
            )
        synced_workouts += 1

    await db.commit()
    return SyncBatchResponse(
        synced_food_logs=synced_food,
        synced_water_logs=synced_water,
        synced_weight_logs=synced_weight,
        synced_workouts=synced_workouts,
    )

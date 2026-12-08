import uuid
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.exercise import Exercise
from app.models.user import User
from app.models.workout import Workout, WorkoutSet
from app.schemas.exercise import (
    OverloadPointOut,
    WorkoutCreate,
    WorkoutOut,
    WorkoutSetCreate,
    WorkoutSetOut,
)
from app.services.streaks import calculate_estimated_1rm

router = APIRouter(prefix="/api/v1/workouts", tags=["workouts"])


def _serialize_set(item: WorkoutSet, exercise_name: str = "") -> WorkoutSetOut:
    return WorkoutSetOut(
        id=item.id,
        client_id=item.client_id,
        workout_id=item.workout_id,
        exercise_id=item.exercise_id,
        exercise_name=exercise_name or (item.exercise.name if item.exercise else ""),
        set_number=item.set_number,
        reps=item.reps,
        weight_kg=item.weight_kg,
        rpe=item.rpe,
        is_warmup=item.is_warmup,
        estimated_1rm=item.estimated_1rm,
        logged_at=item.logged_at,
    )


def _serialize_workout(workout: Workout) -> WorkoutOut:
    return WorkoutOut(
        id=workout.id,
        client_id=workout.client_id,
        title=workout.title,
        notes=workout.notes,
        started_at=workout.started_at,
        completed_at=workout.completed_at,
        sets=[_serialize_set(s) for s in workout.sets],
    )


@router.get("", response_model=list[WorkoutOut])
async def list_workouts(
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[WorkoutOut]:
    rows = (
        await db.execute(
            select(Workout)
            .where(Workout.user_id == current_user.id)
            .options(selectinload(Workout.sets).selectinload(WorkoutSet.exercise))
            .order_by(desc(Workout.started_at))
            .limit(limit)
        )
    ).scalars().all()
    return [_serialize_workout(w) for w in rows]


@router.post("", response_model=WorkoutOut, status_code=status.HTTP_201_CREATED)
async def create_workout(
    payload: WorkoutCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkoutOut:
    if payload.client_id is not None:
        existing = (
            await db.execute(
                select(Workout)
                .where(Workout.client_id == payload.client_id, Workout.user_id == current_user.id)
                .options(selectinload(Workout.sets).selectinload(WorkoutSet.exercise))
            )
        ).scalar_one_or_none()
        if existing is not None:
            return _serialize_workout(existing)

    workout = Workout(
        client_id=payload.client_id,
        user_id=current_user.id,
        title=payload.title.strip() or "Workout",
        notes=payload.notes.strip(),
        started_at=payload.started_at or datetime.now(timezone.utc),
        completed_at=payload.completed_at,
    )
    db.add(workout)
    await db.flush()

    for idx, set_in in enumerate(payload.sets, start=1):
        est_1rm = calculate_estimated_1rm(set_in.weight_kg, set_in.reps)
        db.add(
            WorkoutSet(
                client_id=set_in.client_id,
                workout_id=workout.id,
                exercise_id=set_in.exercise_id,
                set_number=set_in.set_number or idx,
                reps=set_in.reps,
                weight_kg=round(set_in.weight_kg, 2),
                rpe=set_in.rpe,
                is_warmup=set_in.is_warmup,
                estimated_1rm=est_1rm,
            )
        )

    await db.commit()
    reloaded = (
        await db.execute(
            select(Workout)
            .where(Workout.id == workout.id)
            .options(selectinload(Workout.sets).selectinload(WorkoutSet.exercise))
        )
    ).scalar_one()
    return _serialize_workout(reloaded)


@router.post("/{workout_id}/sets", response_model=WorkoutSetOut, status_code=status.HTTP_201_CREATED)
async def add_workout_set(
    workout_id: uuid.UUID,
    payload: WorkoutSetCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkoutSetOut:
    workout = (
        await db.execute(
            select(Workout).where(Workout.id == workout_id, Workout.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if workout is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout not found.")

    exercise = (
        await db.execute(select(Exercise).where(Exercise.id == payload.exercise_id))
    ).scalar_one_or_none()
    if exercise is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exercise not found.")

    if payload.client_id is not None:
        existing_set = (
            await db.execute(
                select(WorkoutSet).where(
                    WorkoutSet.client_id == payload.client_id,
                    WorkoutSet.workout_id == workout.id,
                )
            )
        ).scalar_one_or_none()
        if existing_set is not None:
            return _serialize_set(existing_set, exercise.name)

    entry = WorkoutSet(
        client_id=payload.client_id,
        workout_id=workout.id,
        exercise_id=payload.exercise_id,
        set_number=payload.set_number,
        reps=payload.reps,
        weight_kg=round(payload.weight_kg, 2),
        rpe=payload.rpe,
        is_warmup=payload.is_warmup,
        estimated_1rm=calculate_estimated_1rm(payload.weight_kg, payload.reps),
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return _serialize_set(entry, exercise.name)


@router.delete("/{workout_id}/sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workout_set(
    workout_id: uuid.UUID,
    set_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    workout = (
        await db.execute(
            select(Workout).where(Workout.id == workout_id, Workout.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if workout is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout not found.")

    entry = (
        await db.execute(
            select(WorkoutSet).where(WorkoutSet.id == set_id, WorkoutSet.workout_id == workout.id)
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Set not found.")

    await db.delete(entry)
    await db.commit()


@router.get("/overload/{exercise_id}", response_model=list[OverloadPointOut])
async def get_progressive_overload(
    exercise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[OverloadPointOut]:
    """Return chronological per-session progressive overload metrics for one exercise."""
    rows = (
        await db.execute(
            select(WorkoutSet, Workout.started_at)
            .join(Workout, WorkoutSet.workout_id == Workout.id)
            .where(
                Workout.user_id == current_user.id,
                WorkoutSet.exercise_id == exercise_id,
                WorkoutSet.is_warmup.is_(False),
            )
            .order_by(Workout.started_at.asc(), WorkoutSet.set_number.asc())
        )
    ).all()

    by_workout: dict[uuid.UUID, dict] = defaultdict(
        lambda: {
            "session_date": None,
            "max_weight_kg": 0.0,
            "best_estimated_1rm": 0.0,
            "total_volume_kg": 0.0,
            "total_reps": 0,
            "working_sets": 0,
        }
    )

    for ws, started_at in rows:
        bucket = by_workout[ws.workout_id]
        bucket["session_date"] = started_at.date()
        bucket["max_weight_kg"] = max(bucket["max_weight_kg"], ws.weight_kg)
        bucket["best_estimated_1rm"] = max(bucket["best_estimated_1rm"], ws.estimated_1rm)
        # For bodyweight lifts (weight_kg == 0), count reps as volume fallback.
        set_volume = (ws.weight_kg * ws.reps) if ws.weight_kg > 0 else float(ws.reps)
        bucket["total_volume_kg"] = round(bucket["total_volume_kg"] + set_volume, 1)
        bucket["total_reps"] += ws.reps
        bucket["working_sets"] += 1

    points = [
        OverloadPointOut(workout_id=wid, **metrics)
        for wid, metrics in by_workout.items()
        if metrics["session_date"] is not None
    ]
    points.sort(key=lambda p: p.session_date)
    return points

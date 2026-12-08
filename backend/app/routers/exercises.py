import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.exercise import Exercise
from app.schemas.exercise import ExerciseOut

router = APIRouter(prefix="/api/v1/exercises", tags=["exercises"])


@router.get("", response_model=list[ExerciseOut])
async def list_exercises(
    q: str = Query(default="", max_length=100),
    muscle: str | None = Query(default=None, max_length=64),
    equipment: str | None = Query(default=None, max_length=64),
    form_check_only: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
) -> list[ExerciseOut]:
    stmt = select(Exercise)
    if q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Exercise.name.ilike(pattern),
                Exercise.primary_muscle.ilike(pattern),
                Exercise.equipment.ilike(pattern),
            )
        )
    if muscle and muscle.lower() != "all":
        stmt = stmt.where(Exercise.primary_muscle == muscle.lower())
    if equipment and equipment.lower() != "all":
        stmt = stmt.where(Exercise.equipment == equipment.lower())
    if form_check_only:
        stmt = stmt.where(Exercise.supports_form_check.is_(True))

    stmt = stmt.order_by(Exercise.primary_muscle, Exercise.name)
    rows = (await db.execute(stmt)).scalars().all()
    return [ExerciseOut.model_validate(r) for r in rows]


@router.get("/{exercise_id}", response_model=ExerciseOut)
async def get_exercise(
    exercise_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ExerciseOut:
    exercise = (
        await db.execute(select(Exercise).where(Exercise.id == exercise_id))
    ).scalar_one_or_none()
    if exercise is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exercise not found.")
    return ExerciseOut.model_validate(exercise)

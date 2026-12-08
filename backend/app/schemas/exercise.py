import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class ExerciseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    name: str
    primary_muscle: str
    secondary_muscles: list[str]
    equipment: str
    difficulty: str
    steps: list[str]
    form_tips: list[str]
    common_mistakes: list[str]
    demo_media_url: str | None
    demo_media_type: str
    supports_form_check: bool


class WorkoutSetCreate(BaseModel):
    client_id: uuid.UUID | None = None
    exercise_id: uuid.UUID
    set_number: int = Field(default=1, ge=1, le=50)
    reps: int = Field(ge=1, le=500)
    weight_kg: float = Field(default=0.0, ge=0, le=1000)
    rpe: float | None = Field(default=None, ge=1.0, le=10.0)
    is_warmup: bool = False


class WorkoutSetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID | None
    workout_id: uuid.UUID
    exercise_id: uuid.UUID
    exercise_name: str = ""
    set_number: int
    reps: int
    weight_kg: float
    rpe: float | None
    is_warmup: bool
    estimated_1rm: float
    logged_at: datetime


class WorkoutCreate(BaseModel):
    client_id: uuid.UUID | None = None
    title: str = Field(default="Workout", min_length=1, max_length=160)
    notes: str = Field(default="", max_length=1000)
    started_at: datetime | None = None
    completed_at: datetime | None = None
    sets: list[WorkoutSetCreate] = Field(default_factory=list)


class WorkoutOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID | None
    title: str
    notes: str
    started_at: datetime
    completed_at: datetime | None
    sets: list[WorkoutSetOut] = Field(default_factory=list)


class OverloadPointOut(BaseModel):
    session_date: date
    workout_id: uuid.UUID
    max_weight_kg: float
    best_estimated_1rm: float
    total_volume_kg: float
    total_reps: int
    working_sets: int

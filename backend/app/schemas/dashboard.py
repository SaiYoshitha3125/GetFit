import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.exercise import WorkoutCreate
from app.schemas.food import FoodLogCreate


class WaterLogCreate(BaseModel):
    client_id: uuid.UUID | None = None
    amount_ml: int = Field(gt=0, le=5000)
    logged_date: date | None = None


class WaterLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID | None
    amount_ml: int
    logged_date: date
    logged_at: datetime


class WeightLogCreate(BaseModel):
    client_id: uuid.UUID | None = None
    weight_kg: float = Field(gt=25.0, le=350.0)
    logged_date: date | None = None


class WeightLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID | None
    weight_kg: float
    logged_date: date
    logged_at: datetime


class DailyProteinPointOut(BaseModel):
    date: date
    protein_g: float
    goal_g: int
    hit_goal: bool


class SuggestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: str
    status: str
    title: str
    reasoning: str
    payload: dict[str, Any]
    created_at: datetime
    resolved_at: datetime | None


class DashboardOut(BaseModel):
    date: date
    protein_g: float
    protein_goal_g: int
    protein_remaining_g: float
    calories: float
    calories_goal: int
    carbs_g: float
    carbs_goal_g: int
    fat_g: float
    fat_goal_g: int
    water_ml: int
    water_target_ml: int
    current_streak: int
    best_streak: int
    hit_today: bool
    history_7d: list[DailyProteinPointOut]
    pending_suggestions: list[SuggestionOut]


class SyncBatchRequest(BaseModel):
    food_logs: list[FoodLogCreate] = Field(default_factory=list)
    water_logs: list[WaterLogCreate] = Field(default_factory=list)
    weight_logs: list[WeightLogCreate] = Field(default_factory=list)
    workouts: list[WorkoutCreate] = Field(default_factory=list)


class SyncBatchResponse(BaseModel):
    synced_food_logs: int
    synced_water_logs: int
    synced_weight_logs: int
    synced_workouts: int

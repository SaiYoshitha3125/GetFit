import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

GoalType = Literal["build", "maintain", "lose"]
ActivityLevel = Literal["sedentary", "light", "moderate", "active", "very_active"]
DietType = Literal["non_veg", "veg", "vegan"]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(default="", max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    daily_protein_g: int
    protein_per_kg: float
    daily_calories: int
    daily_carbs_g: int
    daily_fat_g: int
    source: str
    reasoning: str
    is_active: bool
    effective_from: datetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    name: str
    weight_kg: float | None
    goal_type: str
    activity_level: str
    diet_type: str
    water_target_ml: int
    onboarding_completed: bool
    active_goal: GoalOut | None = None


class AuthResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class GoalPreviewOut(BaseModel):
    daily_protein_g: int
    protein_per_kg: float
    daily_calories: int
    daily_carbs_g: int
    daily_fat_g: int
    water_target_ml: int
    reasoning: str


class OnboardingRequest(BaseModel):
    name: str = Field(default="", max_length=120)
    weight_kg: float = Field(gt=25.0, le=350.0)
    goal_type: GoalType
    activity_level: ActivityLevel
    diet_type: DietType = "non_veg"
    custom_protein_g: int | None = Field(default=None, ge=30, le=400)


class GoalUpdateRequest(BaseModel):
    daily_protein_g: int = Field(ge=30, le=400)
    daily_calories: int | None = Field(default=None, ge=1000, le=8000)
    daily_carbs_g: int | None = Field(default=None, ge=0, le=1000)
    daily_fat_g: int | None = Field(default=None, ge=10, le=400)
    diet_type: DietType | None = None
    water_target_ml: int | None = Field(default=None, ge=1000, le=6000)

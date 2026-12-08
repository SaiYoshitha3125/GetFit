import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

DietType = Literal["non_veg", "veg", "vegan"]
MealType = Literal["breakfast", "lunch", "dinner", "snack"]


class FoodCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    brand: str = Field(default="", max_length=120)
    barcode: str | None = Field(default=None, max_length=64)
    serving_size_g: float = Field(default=100.0, gt=0)
    serving_label: str = Field(default="1 serving", max_length=80)
    protein_g: float = Field(ge=0)
    calories: float = Field(default=0.0, ge=0)
    carbs_g: float = Field(default=0.0, ge=0)
    fat_g: float = Field(default=0.0, ge=0)
    diet_type: DietType = "non_veg"
    is_favorite: bool = False


class FoodOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    brand: str
    barcode: str | None
    off_id: str | None
    serving_size_g: float
    serving_label: str
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    diet_type: str
    is_favorite: bool
    is_custom: bool


class FoodSearchItem(BaseModel):
    id: uuid.UUID | None = None
    off_id: str | None = None
    barcode: str | None = None
    name: str
    brand: str = ""
    serving_size_g: float = 100.0
    serving_label: str = "1 serving"
    protein_g: float
    calories: float = 0.0
    carbs_g: float = 0.0
    fat_g: float = 0.0
    diet_type: str = "non_veg"
    is_favorite: bool = False
    is_custom: bool = False
    source: str = "local"


class FoodLogCreate(BaseModel):
    client_id: uuid.UUID | None = None
    food_id: uuid.UUID | None = None
    food_name: str = Field(min_length=1, max_length=200)
    servings: float = Field(default=1.0, gt=0, le=50)
    protein_g: float = Field(ge=0)
    calories: float = Field(default=0.0, ge=0)
    carbs_g: float = Field(default=0.0, ge=0)
    fat_g: float = Field(default=0.0, ge=0)
    meal_type: MealType = "snack"
    source: str = Field(default="manual", max_length=32)
    logged_date: date | None = None


class FoodLogUpdate(BaseModel):
    servings: float | None = Field(default=None, gt=0, le=50)
    protein_g: float | None = Field(default=None, ge=0)
    calories: float | None = Field(default=None, ge=0)
    carbs_g: float | None = Field(default=None, ge=0)
    fat_g: float | None = Field(default=None, ge=0)
    meal_type: MealType | None = None


class FoodLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID | None
    food_id: uuid.UUID | None
    food_name: str
    servings: float
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    meal_type: str
    source: str
    logged_date: date
    logged_at: datetime

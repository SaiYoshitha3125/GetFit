import uuid
from datetime import date

from pydantic import BaseModel

from app.schemas.dashboard import SuggestionOut


class DetectedMealItemOut(BaseModel):
    name: str
    portion_label: str
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    confidence: float


class MealPhotoAnalysisOut(BaseModel):
    items: list[DetectedMealItemOut]
    provider: str
    notes: str
    photo_stored: bool = False


class ProteinGapOptionOut(BaseModel):
    food_id: str | None
    food_name: str
    recommended_servings: float
    serving_label: str
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    diet_type: str
    from_user_history: bool
    log_count: int
    reasoning: str


class ProteinGapResponse(BaseModel):
    date: date
    protein_logged_g: float
    protein_goal_g: int
    protein_remaining_g: float
    diet_type: str
    suggestions: list[ProteinGapOptionOut]


class AdaptiveGoalEvaluationOut(BaseModel):
    should_adjust: bool
    current_protein_g: int
    proposed_protein_g: int
    delta_g: int
    proposed_g_per_kg: float
    title: str
    reasoning: str
    suggestion: SuggestionOut | None = None


class PlateauOut(BaseModel):
    exercise_id: uuid.UUID
    exercise_name: str
    primary_muscle: str
    stalled_sessions: int
    strategy: str
    title: str
    reasoning: str
    suggested_variation: str | None = None
    suggestion_id: uuid.UUID | None = None

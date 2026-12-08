import uuid
from datetime import date, datetime, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.goal import Goal
from app.models.tracking import WeightLog
from app.models.user import User
from app.schemas.auth import (
    ActivityLevel,
    AuthResponse,
    GoalOut,
    GoalPreviewOut,
    GoalType,
    GoalUpdateRequest,
    LoginRequest,
    OnboardingRequest,
    RefreshRequest,
    RegisterRequest,
    UserOut,
)
from app.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.services.goal_calculator import calculate_starting_goal

router = APIRouter(prefix="/api/v1", tags=["auth & goals"])


async def _get_active_goal(db: AsyncSession, user_id: uuid.UUID) -> Goal | None:
    result = await db.execute(
        select(Goal)
        .where(Goal.user_id == user_id, Goal.is_active.is_(True))
        .order_by(Goal.effective_from.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def _serialize_user(db: AsyncSession, user: User) -> UserOut:
    active_goal = await _get_active_goal(db, user.id)
    user_out = UserOut.model_validate(user)
    user_out.active_goal = GoalOut.model_validate(active_goal) if active_goal else None
    return user_out


@router.post("/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    email = payload.email.lower().strip()
    existing = await db.execute(select(User).where(User.email == email))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        name=payload.name.strip() or email.split("@")[0],
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    return AuthResponse(
        access_token=create_access_token(str(user.id)),
        refresh_token=create_refresh_token(str(user.id)),
        user=await _serialize_user(db, user),
    )


@router.post("/auth/login", response_model=AuthResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    email = payload.email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    return AuthResponse(
        access_token=create_access_token(str(user.id)),
        refresh_token=create_refresh_token(str(user.id)),
        user=await _serialize_user(db, user),
    )


@router.post("/auth/refresh", response_model=AuthResponse)
async def refresh(payload: RefreshRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    try:
        decoded = decode_token(payload.refresh_token)
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token.",
        )

    if decoded.get("type") != "refresh" or not decoded.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token is not a valid refresh token.",
        )

    try:
        user_id = uuid.UUID(str(decoded["sub"]))
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed token.")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found.")

    return AuthResponse(
        access_token=create_access_token(str(user.id)),
        refresh_token=create_refresh_token(str(user.id)),
        user=await _serialize_user(db, user),
    )


@router.get("/auth/me", response_model=UserOut)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    return await _serialize_user(db, current_user)


@router.get("/goals/calculate", response_model=GoalPreviewOut)
async def preview_goal_calculation(
    weight_kg: float = Query(..., gt=25.0, le=350.0),
    goal_type: GoalType = Query(...),
    activity_level: ActivityLevel = Query(...),
    custom_protein_g: int | None = Query(default=None, ge=30, le=400),
) -> GoalPreviewOut:
    try:
        calc = calculate_starting_goal(
            weight_kg=weight_kg,
            goal_type=goal_type,
            activity_level=activity_level,
            custom_protein_g=custom_protein_g,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))
    return GoalPreviewOut(**calc.__dict__)


@router.post("/onboarding", response_model=UserOut)
async def complete_onboarding(
    payload: OnboardingRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    calc = calculate_starting_goal(
        weight_kg=payload.weight_kg,
        goal_type=payload.goal_type,
        activity_level=payload.activity_level,
        custom_protein_g=payload.custom_protein_g,
    )

    if payload.name.strip():
        current_user.name = payload.name.strip()
    current_user.weight_kg = payload.weight_kg
    current_user.goal_type = payload.goal_type
    current_user.activity_level = payload.activity_level
    current_user.diet_type = payload.diet_type
    current_user.water_target_ml = calc.water_target_ml
    current_user.onboarding_completed = True

    # Deactivate any prior active goal so we keep a clean versioned goal history.
    await db.execute(
        update(Goal).where(Goal.user_id == current_user.id, Goal.is_active.is_(True)).values(is_active=False)
    )
    goal = Goal(
        user_id=current_user.id,
        daily_protein_g=calc.daily_protein_g,
        protein_per_kg=calc.protein_per_kg,
        daily_calories=calc.daily_calories,
        daily_carbs_g=calc.daily_carbs_g,
        daily_fat_g=calc.daily_fat_g,
        source="manual" if payload.custom_protein_g is not None else "onboarding",
        reasoning=calc.reasoning,
        is_active=True,
        effective_from=datetime.now(timezone.utc),
    )
    db.add(goal)

    # Record initial body weight check-in for weekly trend tracking.
    db.add(
        WeightLog(
            user_id=current_user.id,
            weight_kg=payload.weight_kg,
            logged_date=date.today(),
        )
    )
    await db.commit()
    await db.refresh(current_user)
    return await _serialize_user(db, current_user)


@router.put("/goals/current", response_model=UserOut)
async def update_current_goal(
    payload: GoalUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    existing_goal = await _get_active_goal(db, current_user.id)
    weight_kg = current_user.weight_kg or 75.0
    protein_per_kg = round(payload.daily_protein_g / weight_kg, 2)

    if payload.diet_type is not None:
        current_user.diet_type = payload.diet_type
    if payload.water_target_ml is not None:
        current_user.water_target_ml = payload.water_target_ml

    await db.execute(
        update(Goal).where(Goal.user_id == current_user.id, Goal.is_active.is_(True)).values(is_active=False)
    )
    new_goal = Goal(
        user_id=current_user.id,
        daily_protein_g=payload.daily_protein_g,
        protein_per_kg=protein_per_kg,
        daily_calories=payload.daily_calories or (existing_goal.daily_calories if existing_goal else 2200),
        daily_carbs_g=payload.daily_carbs_g
        if payload.daily_carbs_g is not None
        else (existing_goal.daily_carbs_g if existing_goal else 200),
        daily_fat_g=payload.daily_fat_g
        if payload.daily_fat_g is not None
        else (existing_goal.daily_fat_g if existing_goal else 65),
        source="manual",
        reasoning=f"Manually updated by user to {payload.daily_protein_g} g/day ({protein_per_kg} g/kg).",
        is_active=True,
        effective_from=datetime.now(timezone.utc),
    )
    db.add(new_goal)
    await db.commit()
    await db.refresh(current_user)
    return await _serialize_user(db, current_user)

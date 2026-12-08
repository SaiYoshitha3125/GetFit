import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.food import Food, FoodLog
from app.models.user import User
from app.schemas.food import (
    FoodCreate,
    FoodLogCreate,
    FoodLogOut,
    FoodLogUpdate,
    FoodOut,
    FoodSearchItem,
)
from app.services.open_food_facts import (
    lookup_barcode_open_food_facts,
    search_open_food_facts,
)

router = APIRouter(prefix="/api/v1", tags=["foods & logging"])


@router.get("/foods/search", response_model=list[FoodSearchItem])
async def search_foods(
    q: str = Query(default="", max_length=120),
    include_remote: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FoodSearchItem]:
    query = q.strip()
    stmt = select(Food).where(or_(Food.user_id == current_user.id, Food.user_id.is_(None)))
    if query:
        pattern = f"%{query}%"
        stmt = stmt.where(or_(Food.name.ilike(pattern), Food.brand.ilike(pattern)))
    stmt = stmt.order_by(desc(Food.is_favorite), desc(Food.protein_g)).limit(20)
    local_rows = (await db.execute(stmt)).scalars().all()

    results: list[FoodSearchItem] = [
        FoodSearchItem(
            id=item.id,
            off_id=item.off_id,
            barcode=item.barcode,
            name=item.name,
            brand=item.brand,
            serving_size_g=item.serving_size_g,
            serving_label=item.serving_label,
            protein_g=item.protein_g,
            calories=item.calories,
            carbs_g=item.carbs_g,
            fat_g=item.fat_g,
            diet_type=item.diet_type,
            is_favorite=item.is_favorite,
            is_custom=item.is_custom,
            source="custom" if item.is_custom else "staple",
        )
        for item in local_rows
    ]

    if include_remote and len(query) >= 2:
        remote_items = await search_open_food_facts(query, limit=10)
        seen_names = {r.name.lower() for r in results}
        for remote in remote_items:
            if remote["name"].lower() not in seen_names:
                results.append(FoodSearchItem(**remote))
                seen_names.add(remote["name"].lower())

    return results


@router.get("/foods/barcode/{barcode}", response_model=FoodSearchItem)
async def lookup_barcode(
    barcode: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FoodSearchItem:
    clean_code = "".join(ch for ch in barcode if ch.isdigit())
    if not clean_code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid barcode.")

    local_result = await db.execute(
        select(Food)
        .where(
            Food.barcode == clean_code,
            or_(Food.user_id == current_user.id, Food.user_id.is_(None)),
        )
        .limit(1)
    )
    local_food = local_result.scalar_one_or_none()
    if local_food is not None:
        return FoodSearchItem(
            id=local_food.id,
            off_id=local_food.off_id,
            barcode=local_food.barcode,
            name=local_food.name,
            brand=local_food.brand,
            serving_size_g=local_food.serving_size_g,
            serving_label=local_food.serving_label,
            protein_g=local_food.protein_g,
            calories=local_food.calories,
            carbs_g=local_food.carbs_g,
            fat_g=local_food.fat_g,
            diet_type=local_food.diet_type,
            is_favorite=local_food.is_favorite,
            is_custom=local_food.is_custom,
            source="cached",
        )

    remote = await lookup_barcode_open_food_facts(clean_code)
    if remote is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Barcode not found in Open Food Facts. You can add it as a custom food.",
        )

    # Cache the fetched barcode item globally so future scans work instantaneously.
    cached = Food(
        user_id=None,
        name=remote["name"],
        brand=remote["brand"],
        barcode=clean_code,
        off_id=remote["off_id"],
        serving_size_g=remote["serving_size_g"],
        serving_label=remote["serving_label"],
        protein_g=remote["protein_g"],
        calories=remote["calories"],
        carbs_g=remote["carbs_g"],
        fat_g=remote["fat_g"],
        diet_type=remote["diet_type"],
        is_favorite=False,
        is_custom=False,
    )
    db.add(cached)
    await db.commit()
    await db.refresh(cached)
    return FoodSearchItem(
        id=cached.id,
        off_id=cached.off_id,
        barcode=cached.barcode,
        name=cached.name,
        brand=cached.brand,
        serving_size_g=cached.serving_size_g,
        serving_label=cached.serving_label,
        protein_g=cached.protein_g,
        calories=cached.calories,
        carbs_g=cached.carbs_g,
        fat_g=cached.fat_g,
        diet_type=cached.diet_type,
        is_favorite=cached.is_favorite,
        is_custom=cached.is_custom,
        source="open_food_facts",
    )


@router.get("/foods/favorites", response_model=list[FoodSearchItem])
async def list_quick_add_foods(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FoodSearchItem]:
    """Return user's favorites first, followed by frequently logged foods and diet-compatible staples."""
    fav_rows = (
        await db.execute(
            select(Food)
            .where(Food.user_id == current_user.id, Food.is_favorite.is_(True))
            .order_by(desc(Food.protein_g))
            .limit(12)
        )
    ).scalars().all()

    results: list[FoodSearchItem] = [
        FoodSearchItem(
            id=f.id,
            name=f.name,
            brand=f.brand,
            barcode=f.barcode,
            serving_size_g=f.serving_size_g,
            serving_label=f.serving_label,
            protein_g=f.protein_g,
            calories=f.calories,
            carbs_g=f.carbs_g,
            fat_g=f.fat_g,
            diet_type=f.diet_type,
            is_favorite=True,
            is_custom=f.is_custom,
            source="favorite",
        )
        for f in fav_rows
    ]
    seen_names = {r.name.lower() for r in results}

    # Add user's top frequently logged foods for instant 2-tap re-logging.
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
            .order_by(desc("cnt"))
            .limit(8)
        )
    ).all()

    for row in freq_rows:
        if row.food_name.lower() in seen_names:
            continue
        results.append(
            FoodSearchItem(
                name=row.food_name,
                protein_g=round(float(row.avg_p or 0.0), 1),
                calories=round(float(row.avg_cal or 0.0), 1),
                carbs_g=round(float(row.avg_c or 0.0), 1),
                fat_g=round(float(row.avg_f or 0.0), 1),
                diet_type=current_user.diet_type,
                source="frequent",
            )
        )
        seen_names.add(row.food_name.lower())

    # Fill up to 8 quick-add suggestions with diet-compatible high-protein staples for new users.
    if len(results) < 8:
        allowed_diets = (
            ["vegan"]
            if current_user.diet_type == "vegan"
            else ["vegan", "veg"]
            if current_user.diet_type == "veg"
            else ["vegan", "veg", "non_veg"]
        )
        staples = (
            await db.execute(
                select(Food)
                .where(Food.user_id.is_(None), Food.diet_type.in_(allowed_diets))
                .order_by(desc(Food.protein_g))
                .limit(10)
            )
        ).scalars().all()
        for s in staples:
            if s.name.lower() in seen_names:
                continue
            results.append(
                FoodSearchItem(
                    id=s.id,
                    name=s.name,
                    brand=s.brand,
                    serving_size_g=s.serving_size_g,
                    serving_label=s.serving_label,
                    protein_g=s.protein_g,
                    calories=s.calories,
                    carbs_g=s.carbs_g,
                    fat_g=s.fat_g,
                    diet_type=s.diet_type,
                    is_favorite=False,
                    is_custom=False,
                    source="staple",
                )
            )
            seen_names.add(s.name.lower())
            if len(results) >= 12:
                break

    return results


@router.post("/foods", response_model=FoodOut, status_code=status.HTTP_201_CREATED)
async def create_custom_food(
    payload: FoodCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FoodOut:
    food = Food(
        user_id=current_user.id,
        name=payload.name.strip(),
        brand=payload.brand.strip(),
        barcode=payload.barcode.strip() if payload.barcode else None,
        serving_size_g=payload.serving_size_g,
        serving_label=payload.serving_label.strip(),
        protein_g=round(payload.protein_g, 1),
        calories=round(payload.calories, 1),
        carbs_g=round(payload.carbs_g, 1),
        fat_g=round(payload.fat_g, 1),
        diet_type=payload.diet_type,
        is_favorite=payload.is_favorite,
        is_custom=True,
    )
    db.add(food)
    await db.commit()
    await db.refresh(food)
    return FoodOut.model_validate(food)


@router.patch("/foods/{food_id}/favorite", response_model=FoodOut)
async def toggle_favorite_food(
    food_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FoodOut:
    result = await db.execute(
        select(Food).where(
            Food.id == food_id,
            or_(Food.user_id == current_user.id, Food.user_id.is_(None)),
        )
    )
    food = result.scalar_one_or_none()
    if food is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food not found.")

    # If user favorites a shared staple, clone it into their personal favorites cleanly.
    if food.user_id is None:
        existing_clone = (
            await db.execute(
                select(Food).where(Food.user_id == current_user.id, Food.name == food.name).limit(1)
            )
        ).scalar_one_or_none()
        if existing_clone is not None:
            existing_clone.is_favorite = not existing_clone.is_favorite
            target = existing_clone
        else:
            target = Food(
                user_id=current_user.id,
                name=food.name,
                brand=food.brand,
                barcode=food.barcode,
                off_id=food.off_id,
                serving_size_g=food.serving_size_g,
                serving_label=food.serving_label,
                protein_g=food.protein_g,
                calories=food.calories,
                carbs_g=food.carbs_g,
                fat_g=food.fat_g,
                diet_type=food.diet_type,
                is_favorite=True,
                is_custom=False,
            )
            db.add(target)
    else:
        food.is_favorite = not food.is_favorite
        target = food

    await db.commit()
    await db.refresh(target)
    return FoodOut.model_validate(target)


@router.get("/food-logs", response_model=list[FoodLogOut])
async def list_food_logs(
    logged_date: date = Query(default_factory=date.today, alias="date"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FoodLogOut]:
    rows = (
        await db.execute(
            select(FoodLog)
            .where(FoodLog.user_id == current_user.id, FoodLog.logged_date == logged_date)
            .order_by(desc(FoodLog.logged_at))
        )
    ).scalars().all()
    return [FoodLogOut.model_validate(r) for r in rows]


@router.post("/food-logs", response_model=FoodLogOut, status_code=status.HTTP_201_CREATED)
async def create_food_log(
    payload: FoodLogCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FoodLogOut:
    if payload.client_id is not None:
        existing = (
            await db.execute(
                select(FoodLog).where(
                    FoodLog.client_id == payload.client_id,
                    FoodLog.user_id == current_user.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return FoodLogOut.model_validate(existing)

    entry = FoodLog(
        client_id=payload.client_id,
        user_id=current_user.id,
        food_id=payload.food_id,
        food_name=payload.food_name.strip(),
        servings=round(payload.servings, 2),
        protein_g=round(payload.protein_g, 1),
        calories=round(payload.calories, 1),
        carbs_g=round(payload.carbs_g, 1),
        fat_g=round(payload.fat_g, 1),
        meal_type=payload.meal_type,
        source=payload.source,
        logged_date=payload.logged_date or date.today(),
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return FoodLogOut.model_validate(entry)


@router.patch("/food-logs/{log_id}", response_model=FoodLogOut)
async def update_food_log(
    log_id: uuid.UUID,
    payload: FoodLogUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FoodLogOut:
    entry = (
        await db.execute(
            select(FoodLog).where(FoodLog.id == log_id, FoodLog.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food log not found.")

    for field in ("servings", "protein_g", "calories", "carbs_g", "fat_g", "meal_type"):
        val = getattr(payload, field)
        if val is not None:
            setattr(entry, field, round(val, 2) if isinstance(val, float) else val)

    await db.commit()
    await db.refresh(entry)
    return FoodLogOut.model_validate(entry)


@router.delete("/food-logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_food_log(
    log_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    entry = (
        await db.execute(
            select(FoodLog).where(FoodLog.id == log_id, FoodLog.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food log not found.")
    await db.delete(entry)
    await db.commit()

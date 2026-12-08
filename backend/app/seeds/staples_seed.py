from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.food import Food

# Everyday protein-rich staples across non_veg, veg, and vegan diets.
STAPLE_FOODS: list[dict] = [
    # Non-veg staples
    {
        "name": "Grilled Chicken Breast",
        "brand": "Whole Food",
        "serving_size_g": 150.0,
        "serving_label": "150 g cooked",
        "protein_g": 46.5,
        "calories": 248.0,
        "carbs_g": 0.0,
        "fat_g": 5.4,
        "diet_type": "non_veg",
    },
    {
        "name": "Canned Tuna in Water",
        "brand": "Whole Food",
        "serving_size_g": 112.0,
        "serving_label": "1 drained can",
        "protein_g": 26.0,
        "calories": 120.0,
        "carbs_g": 0.0,
        "fat_g": 1.0,
        "diet_type": "non_veg",
    },
    {
        "name": "Baked Salmon Fillet",
        "brand": "Whole Food",
        "serving_size_g": 140.0,
        "serving_label": "140 g fillet",
        "protein_g": 31.0,
        "calories": 290.0,
        "carbs_g": 0.0,
        "fat_g": 17.5,
        "diet_type": "non_veg",
    },
    {
        "name": "Boiled Eggs (2 Large)",
        "brand": "Whole Food",
        "serving_size_g": 100.0,
        "serving_label": "2 large eggs",
        "protein_g": 12.6,
        "calories": 155.0,
        "carbs_g": 1.1,
        "fat_g": 10.6,
        "diet_type": "non_veg",
    },
    {
        "name": "Egg Whites Scramble",
        "brand": "Whole Food",
        "serving_size_g": 180.0,
        "serving_label": "180 g liquid whites",
        "protein_g": 20.0,
        "calories": 95.0,
        "carbs_g": 1.5,
        "fat_g": 0.3,
        "diet_type": "non_veg",
    },
    {
        "name": "Lean Turkey Wrap",
        "brand": "Whole Food",
        "serving_size_g": 170.0,
        "serving_label": "1 wrap",
        "protein_g": 28.0,
        "calories": 310.0,
        "carbs_g": 29.0,
        "fat_g": 8.0,
        "diet_type": "non_veg",
    },
    # Vegetarian staples (dairy + whey)
    {
        "name": "Non-Fat Greek Yogurt",
        "brand": "Staple",
        "serving_size_g": 200.0,
        "serving_label": "200 g bowl",
        "protein_g": 20.0,
        "calories": 118.0,
        "carbs_g": 7.2,
        "fat_g": 0.4,
        "diet_type": "veg",
    },
    {
        "name": "Low-Fat Cottage Cheese (Paneer/Curd)",
        "brand": "Staple",
        "serving_size_g": 150.0,
        "serving_label": "150 g cup",
        "protein_g": 18.0,
        "calories": 135.0,
        "carbs_g": 5.5,
        "fat_g": 3.5,
        "diet_type": "veg",
    },
    {
        "name": "Whey Protein Isolate Shake",
        "brand": "Supplement",
        "serving_size_g": 32.0,
        "serving_label": "1 scoop in water",
        "protein_g": 25.0,
        "calories": 120.0,
        "carbs_g": 2.0,
        "fat_g": 1.0,
        "diet_type": "veg",
    },
    {
        "name": "Grilled Paneer Cubes",
        "brand": "Whole Food",
        "serving_size_g": 100.0,
        "serving_label": "100 g paneer",
        "protein_g": 18.3,
        "calories": 265.0,
        "carbs_g": 3.6,
        "fat_g": 20.0,
        "diet_type": "veg",
    },
    {
        "name": "Skim Milk Latte / Glass",
        "brand": "Staple",
        "serving_size_g": 300.0,
        "serving_label": "300 ml glass",
        "protein_g": 10.5,
        "calories": 105.0,
        "carbs_g": 15.0,
        "fat_g": 0.3,
        "diet_type": "veg",
    },
    # Vegan staples (plant-based — also valid for veg & non_veg)
    {
        "name": "Extra-Firm Tofu Stir-Fry",
        "brand": "Whole Food",
        "serving_size_g": 150.0,
        "serving_label": "150 g block",
        "protein_g": 18.0,
        "calories": 165.0,
        "carbs_g": 3.5,
        "fat_g": 9.0,
        "diet_type": "vegan",
    },
    {
        "name": "Steamed Shelled Edamame",
        "brand": "Whole Food",
        "serving_size_g": 155.0,
        "serving_label": "1 cup shelled",
        "protein_g": 18.5,
        "calories": 188.0,
        "carbs_g": 14.0,
        "fat_g": 8.0,
        "diet_type": "vegan",
    },
    {
        "name": "Pea & Rice Plant Protein Shake",
        "brand": "Supplement",
        "serving_size_g": 35.0,
        "serving_label": "1 scoop in water",
        "protein_g": 24.0,
        "calories": 130.0,
        "carbs_g": 4.0,
        "fat_g": 2.0,
        "diet_type": "vegan",
    },
    {
        "name": "Cooked Red Lentils (Dal)",
        "brand": "Whole Food",
        "serving_size_g": 200.0,
        "serving_label": "1 cup cooked",
        "protein_g": 18.0,
        "calories": 230.0,
        "carbs_g": 40.0,
        "fat_g": 0.8,
        "diet_type": "vegan",
    },
    {
        "name": "Tempeh Slices",
        "brand": "Whole Food",
        "serving_size_g": 100.0,
        "serving_label": "100 g tempeh",
        "protein_g": 20.0,
        "calories": 195.0,
        "carbs_g": 7.6,
        "fat_g": 11.0,
        "diet_type": "vegan",
    },
    {
        "name": "Roasted Chickpeas Snack",
        "brand": "Whole Food",
        "serving_size_g": 100.0,
        "serving_label": "100 g snack pack",
        "protein_g": 14.5,
        "calories": 265.0,
        "carbs_g": 41.0,
        "fat_g": 5.5,
        "diet_type": "vegan",
    },
    {
        "name": "Seitan Strips",
        "brand": "Whole Food",
        "serving_size_g": 100.0,
        "serving_label": "100 g seitan",
        "protein_g": 25.0,
        "calories": 140.0,
        "carbs_g": 6.0,
        "fat_g": 1.8,
        "diet_type": "vegan",
    },
]


async def seed_staple_foods(db: AsyncSession) -> int:
    """Idempotently seed shared high-protein staple foods (user_id=None)."""
    result = await db.execute(select(Food.name).where(Food.user_id.is_(None)))
    existing_names = set(result.scalars().all())
    added = 0
    for item in STAPLE_FOODS:
        if item["name"] in existing_names:
            continue
        db.add(Food(user_id=None, is_custom=False, is_favorite=False, **item))
        added += 1
    if added:
        await db.commit()
    return added

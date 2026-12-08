from typing import Any

import httpx

from app.config import get_settings


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        parsed = float(value)
        return round(parsed, 1) if parsed >= 0 else default
    except (TypeError, ValueError):
        return default


def _infer_diet_type(product: dict[str, Any]) -> str:
    """Infer veg/vegan/non_veg from Open Food Facts analysis tags when present."""
    tags = [str(t).lower() for t in product.get("ingredients_analysis_tags") or []]
    if "en:vegan" in tags:
        return "vegan"
    if "en:vegetarian" in tags:
        return "veg"
    return "non_veg"


def normalize_off_product(product: dict[str, Any]) -> dict[str, Any] | None:
    """Normalize an Open Food Facts product payload into GetFit's protein-first schema."""
    name = (product.get("product_name") or product.get("generic_name") or "").strip()
    if not name:
        return None

    nutriments = product.get("nutriments") or {}
    # Prefer per-serving values if available; otherwise fall back to per-100g.
    has_serving = nutriments.get("proteins_serving") is not None
    if has_serving:
        protein_g = _safe_float(nutriments.get("proteins_serving"))
        calories = _safe_float(nutriments.get("energy-kcal_serving"))
        carbs_g = _safe_float(nutriments.get("carbohydrates_serving"))
        fat_g = _safe_float(nutriments.get("fat_serving"))
        serving_size_g = _safe_float(product.get("serving_quantity"), default=100.0) or 100.0
        serving_label = (product.get("serving_size") or f"{int(serving_size_g)} g").strip()[:80]
    else:
        protein_g = _safe_float(nutriments.get("proteins_100g"))
        calories = _safe_float(nutriments.get("energy-kcal_100g"))
        carbs_g = _safe_float(nutriments.get("carbohydrates_100g"))
        fat_g = _safe_float(nutriments.get("fat_100g"))
        serving_size_g = 100.0
        serving_label = "100 g"

    return {
        "off_id": str(product.get("code") or product.get("_id") or ""),
        "barcode": str(product.get("code") or "") or None,
        "name": name[:200],
        "brand": str(product.get("brands") or "").split(",")[0].strip()[:120],
        "serving_size_g": serving_size_g,
        "serving_label": serving_label,
        "protein_g": protein_g,
        "calories": calories,
        "carbs_g": carbs_g,
        "fat_g": fat_g,
        "diet_type": _infer_diet_type(product),
        "is_favorite": False,
        "is_custom": False,
        "source": "open_food_facts",
    }


async def search_open_food_facts(query: str, limit: int = 12) -> list[dict[str, Any]]:
    """Search Open Food Facts asynchronously; gracefully returns [] on network timeout."""
    if not query.strip():
        return []
    settings = get_settings()
    url = f"{settings.open_food_facts_base_url.rstrip('/')}/cgi/search.pl"
    params = {
        "search_terms": query.strip(),
        "search_simple": 1,
        "action": "process",
        "json": 1,
        "page_size": limit,
        "fields": (
            "code,product_name,generic_name,brands,serving_size,serving_quantity,"
            "nutriments,ingredients_analysis_tags"
        ),
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, params=params, headers={"User-Agent": "GetFitPWA/1.0"})
            resp.raise_for_status()
            data = resp.json()
    except (httpx.HTTPError, ValueError):
        return []

    results: list[dict[str, Any]] = []
    for raw in data.get("products") or []:
        normalized = normalize_off_product(raw)
        if normalized is not None:
            results.append(normalized)
    return results


async def lookup_barcode_open_food_facts(barcode: str) -> dict[str, Any] | None:
    """Look up a single product by EAN/UPC barcode on Open Food Facts."""
    clean_code = "".join(ch for ch in barcode if ch.isdigit())
    if not clean_code:
        return None
    settings = get_settings()
    url = f"{settings.open_food_facts_base_url.rstrip('/')}/api/v2/product/{clean_code}.json"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, headers={"User-Agent": "GetFitPWA/1.0"})
            resp.raise_for_status()
            data = resp.json()
    except (httpx.HTTPError, ValueError):
        return None

    if data.get("status") != 1 or not data.get("product"):
        return None
    return normalize_off_product(data["product"])

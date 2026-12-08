import base64
import json
import re
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import get_settings

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB

VISION_PROMPT = (
    "You are a nutrition estimation assistant. Identify each distinct food item on the plate "
    "with an estimated portion label and macros (protein_g, calories, carbs_g, fat_g, confidence 0-1). "
    "Return STRICT JSON ONLY with schema: "
    '{"items": [{"name": str, "portion_label": str, "protein_g": float, '
    '"calories": float, "carbs_g": float, "fat_g": float, "confidence": float}], '
    '"notes": str}. Do not include markdown fences.'
)


@dataclass(frozen=True)
class DetectedMealItem:
    name: str
    portion_label: str
    protein_g: float
    calories: float
    carbs_g: float
    fat_g: float
    confidence: float


@dataclass(frozen=True)
class MealPhotoAnalysis:
    items: list[DetectedMealItem]
    provider: str
    notes: str
    photo_stored: bool = False


def _extract_json_block(text: str) -> dict[str, Any]:
    """Parse JSON even if a vision model wraps it in markdown code fences."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    return json.loads(cleaned)


def _normalize_items(raw_items: list[dict[str, Any]]) -> list[DetectedMealItem]:
    items: list[DetectedMealItem] = []
    for raw in raw_items:
        name = str(raw.get("name") or "").strip()
        if not name:
            continue
        items.append(
            DetectedMealItem(
                name=name[:160],
                portion_label=str(raw.get("portion_label") or "1 serving").strip()[:80],
                protein_g=round(max(0.0, float(raw.get("protein_g") or 0.0)), 1),
                calories=round(max(0.0, float(raw.get("calories") or 0.0)), 1),
                carbs_g=round(max(0.0, float(raw.get("carbs_g") or 0.0)), 1),
                fat_g=round(max(0.0, float(raw.get("fat_g") or 0.0)), 1),
                confidence=round(min(1.0, max(0.0, float(raw.get("confidence") or 0.75))), 2),
            )
        )
    return items


def _mock_meal_analysis(filename: str) -> MealPhotoAnalysis:
    """Deterministic local fallback when VISION_PROVIDER=mock or no API key is configured."""
    lower = (filename or "").lower()
    if "veg" in lower or "paneer" in lower or "tofu" in lower:
        items = [
            DetectedMealItem("Grilled Paneer / Tofu Cubes", "120 g portion", 21.5, 250.0, 5.0, 15.0, 0.84),
            DetectedMealItem("Steamed Basmati Rice", "1 cup cooked", 4.2, 205.0, 45.0, 0.5, 0.88),
            DetectedMealItem("Mixed Stir-Fry Greens", "1 cup", 3.0, 65.0, 10.0, 1.5, 0.82),
        ]
    else:
        items = [
            DetectedMealItem("Grilled Chicken Breast", "150 g cooked", 46.0, 248.0, 0.0, 5.4, 0.89),
            DetectedMealItem("Roasted Sweet Potato", "150 g serving", 2.4, 135.0, 31.0, 0.2, 0.85),
            DetectedMealItem("Steamed Broccoli", "1 cup", 2.6, 55.0, 11.0, 0.6, 0.91),
        ]
    return MealPhotoAnalysis(
        items=items,
        provider="mock",
        notes=(
            "Estimated locally in mock vision mode (set VISION_PROVIDER=gemini or openai with an API "
            "key for live plate recognition). Review and edit portions before saving."
        ),
        photo_stored=False,
    )


async def _analyze_with_gemini(image_b64: str, content_type: str, api_key: str) -> MealPhotoAnalysis:
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={api_key}"
    )
    body = {
        "contents": [
            {
                "parts": [
                    {"text": VISION_PROMPT},
                    {"inline_data": {"mime_type": content_type, "data": image_b64}},
                ]
            }
        ],
        "generationConfig": {"temperature": 0.2},
    }
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(url, json=body)
        resp.raise_for_status()
        payload = resp.json()

    text = payload["candidates"][0]["content"]["parts"][0]["text"]
    parsed = _extract_json_block(text)
    return MealPhotoAnalysis(
        items=_normalize_items(parsed.get("items") or []),
        provider="gemini",
        notes=str(parsed.get("notes") or "Review estimated portions and macros before saving."),
        photo_stored=False,
    )


async def _analyze_with_openai(image_b64: str, content_type: str, api_key: str) -> MealPhotoAnalysis:
    url = "https://api.openai.com/v1/chat/completions"
    body = {
        "model": "gpt-4o-mini",
        "temperature": 0.2,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": VISION_PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{content_type};base64,{image_b64}"},
                    },
                ],
            }
        ],
    }
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            url,
            json=body,
            headers={"Authorization": f"Bearer {api_key}"},
        )
        resp.raise_for_status()
        payload = resp.json()

    text = payload["choices"][0]["message"]["content"]
    parsed = _extract_json_block(text)
    return MealPhotoAnalysis(
        items=_normalize_items(parsed.get("items") or []),
        provider="openai",
        notes=str(parsed.get("notes") or "Review estimated portions and macros before saving."),
        photo_stored=False,
    )


async def analyze_meal_photo_in_memory(
    image_bytes: bytes,
    content_type: str,
    filename: str = "",
) -> MealPhotoAnalysis:
    """Analyze a plate photo completely in RAM without ever writing bytes to disk or DB."""
    if content_type.lower() not in ALLOWED_IMAGE_TYPES:
        raise ValueError("Unsupported image format. Please upload JPEG, PNG, or WebP.")
    if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Image must be non-empty and under 8 MB.")

    settings = get_settings()
    provider = settings.vision_provider.lower().strip()
    image_b64 = base64.b64encode(image_bytes).decode("ascii")

    try:
        if provider == "gemini" and settings.gemini_api_key:
            return await _analyze_with_gemini(image_b64, content_type, settings.gemini_api_key)
        if provider == "openai" and settings.openai_api_key:
            return await _analyze_with_openai(image_b64, content_type, settings.openai_api_key)
        return _mock_meal_analysis(filename)
    finally:
        # Explicitly clear in-memory references; photo bytes are never persisted anywhere.
        del image_b64
        del image_bytes

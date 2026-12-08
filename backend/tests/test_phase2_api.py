from datetime import date, timedelta

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_phase2_standout_features_end_to_end(client: AsyncClient):
    # Register & onboard as vegetarian on a fat-loss goal
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "priya@getfit.app", "password": "strongpassword123", "name": "Priya"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    await client.post(
        "/api/v1/onboarding",
        headers=headers,
        json={
            "name": "Priya",
            "weight_kg": 70.0,
            "goal_type": "lose",
            "activity_level": "moderate",
            "diet_type": "veg",
        },
    )

    # 1. Photo meal analysis (stateless, photo_stored MUST be False)
    fake_jpeg = b"\xff\xd8\xff\xe0" + b"\x00" * 64
    photo_resp = await client.post(
        "/api/v1/meals/analyze-photo",
        headers=headers,
        files={"photo": ("veg_paneer_plate.jpg", fake_jpeg, "image/jpeg")},
    )
    assert photo_resp.status_code == 200
    photo_data = photo_resp.json()
    assert photo_data["photo_stored"] is False
    assert len(photo_data["items"]) >= 2

    # 2. Log Greek Yogurt twice so it becomes user's most-logged food, then ask for protein gap
    today = date.today()
    for offset in (2, 1):
        await client.post(
            "/api/v1/food-logs",
            headers=headers,
            json={
                "food_name": "Non-Fat Greek Yogurt",
                "servings": 1.0,
                "protein_g": 20.0,
                "calories": 118.0,
                "carbs_g": 7.2,
                "fat_g": 0.4,
                "meal_type": "snack",
                "logged_date": (today - timedelta(days=offset)).isoformat(),
            },
        )

    gap_resp = await client.get(
        f"/api/v1/suggestions/protein-gap?date={today.isoformat()}",
        headers=headers,
    )
    assert gap_resp.status_code == 200
    gap = gap_resp.json()
    assert gap["diet_type"] == "veg"
    assert len(gap["suggestions"]) == 3
    assert gap["suggestions"][0]["food_name"] == "Non-Fat Greek Yogurt"
    assert all(opt["diet_type"] in {"veg", "vegan"} for opt in gap["suggestions"])

    # 3. Create 5 days of low-adherence logs + evaluate adaptive goal -> requires explicit approval
    for offset in range(1, 6):
        await client.post(
            "/api/v1/food-logs",
            headers=headers,
            json={
                "food_name": "Light Snack",
                "servings": 1.0,
                "protein_g": 40.0,
                "calories": 300.0,
                "meal_type": "lunch",
                "logged_date": (today - timedelta(days=offset)).isoformat(),
            },
        )

    eval_resp = await client.post("/api/v1/suggestions/adaptive-goal/evaluate", headers=headers)
    assert eval_resp.status_code == 200
    ev = eval_resp.json()
    assert ev["should_adjust"] is True
    assert ev["suggestion"] is not None
    suggestion_id = ev["suggestion"]["id"]

    # Confirm goal did NOT change before approval
    me_before = (await client.get("/api/v1/auth/me", headers=headers)).json()
    assert me_before["active_goal"]["daily_protein_g"] == ev["current_protein_g"]

    # Approve the suggestion -> new goal becomes active
    accept_resp = await client.post(
        f"/api/v1/suggestions/{suggestion_id}/accept", headers=headers
    )
    assert accept_resp.status_code == 200
    assert accept_resp.json()["status"] == "accepted"

    me_after = (await client.get("/api/v1/auth/me", headers=headers)).json()
    assert me_after["active_goal"]["daily_protein_g"] == ev["proposed_protein_g"]
    assert me_after["active_goal"]["source"] == "adaptive"

    # 4. Log 3 stalled Bench Press sessions and detect plateau
    exercises = (await client.get("/api/v1/exercises")).json()
    bench = next(e for e in exercises if e["slug"] == "barbell-bench-press")
    for days_back in (9, 6, 3):
        ts = (today - timedelta(days=days_back)).isoformat() + "T10:00:00+00:00"
        await client.post(
            "/api/v1/workouts",
            headers=headers,
            json={
                "title": "Push Day",
                "started_at": ts,
                "sets": [
                    {"exercise_id": bench["id"], "set_number": 1, "reps": 5, "weight_kg": 70.0}
                ],
            },
        )

    plateaus = (await client.get("/api/v1/suggestions/plateaus", headers=headers)).json()
    assert len(plateaus) == 1
    assert plateaus[0]["exercise_name"] == "Barbell Bench Press"
    assert plateaus[0]["stalled_sessions"] == 3
    assert plateaus[0]["strategy"] == "rep_range_change"

import uuid
from datetime import date, timedelta

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_phase1_core_user_journey(client: AsyncClient):
    # 1. Register user
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "alex@getfit.app", "password": "strongpassword123", "name": "Alex"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Complete onboarding with 75 kg, build, active
    onboard = await client.post(
        "/api/v1/onboarding",
        headers=headers,
        json={
            "name": "Alex",
            "weight_kg": 75.0,
            "goal_type": "build",
            "activity_level": "active",
            "diet_type": "veg",
        },
    )
    assert onboard.status_code == 200
    goal = onboard.json()["active_goal"]
    assert goal["daily_protein_g"] == 150  # 75 * (1.8 + 0.2) = 150 g

    # 3. Verify >= 40 exercises seeded & filterable
    ex_resp = await client.get("/api/v1/exercises")
    assert ex_resp.status_code == 200
    exercises = ex_resp.json()
    assert len(exercises) >= 40

    squat = next(e for e in exercises if e["slug"] == "barbell-back-squat")
    assert len(squat["steps"]) >= 4
    assert len(squat["common_mistakes"]) >= 2

    # 4. Log food idempotently (same client_id twice -> only counted once)
    cid = str(uuid.uuid4())
    today = date.today()
    for _ in range(2):
        log_resp = await client.post(
            "/api/v1/food-logs",
            headers=headers,
            json={
                "client_id": cid,
                "food_name": "Whey Protein Isolate Shake",
                "servings": 2.0,
                "protein_g": 50.0,
                "calories": 240.0,
                "carbs_g": 4.0,
                "fat_g": 2.0,
                "meal_type": "breakfast",
                "logged_date": today.isoformat(),
            },
        )
        assert log_resp.status_code == 201

    # 5. Log water
    w_resp = await client.post(
        "/api/v1/water-logs",
        headers=headers,
        json={"amount_ml": 500, "logged_date": today.isoformat()},
    )
    assert w_resp.status_code == 201

    # 6. Check dashboard reflects 50g protein, 100g remaining, 500ml water, 7-day history
    dash = await client.get(f"/api/v1/dashboard?date={today.isoformat()}", headers=headers)
    assert dash.status_code == 200
    d = dash.json()
    assert d["protein_g"] == 50.0
    assert d["protein_remaining_g"] == 100.0
    assert d["water_ml"] == 500
    assert len(d["history_7d"]) == 7

    # 7. Log two workouts and verify progressive overload series
    yesterday = (today - timedelta(days=1)).isoformat() + "T10:00:00+00:00"
    now_iso = today.isoformat() + "T10:00:00+00:00"
    for started_at, weight in [(yesterday, 80.0), (now_iso, 85.0)]:
        wk = await client.post(
            "/api/v1/workouts",
            headers=headers,
            json={
                "title": "Leg Day",
                "started_at": started_at,
                "sets": [
                    {"exercise_id": squat["id"], "set_number": 1, "reps": 5, "weight_kg": weight}
                ],
            },
        )
        assert wk.status_code == 201

    overload = await client.get(f"/api/v1/workouts/overload/{squat['id']}", headers=headers)
    assert overload.status_code == 200
    points = overload.json()
    assert len(points) == 2
    assert points[1]["max_weight_kg"] == 85.0
    assert points[1]["best_estimated_1rm"] > points[0]["best_estimated_1rm"]

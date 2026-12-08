from datetime import date, timedelta

from app.services.plateau_detector import ExerciseSessionSummary, detect_exercise_plateau


def _make_sessions(specs: list[tuple[float, float, float, float]]) -> list[ExerciseSessionSummary]:
    start = date(2026, 11, 1)
    return [
        ExerciseSessionSummary(
            session_date=start + timedelta(days=idx * 3),
            best_estimated_1rm=est_1rm,
            max_weight_kg=max_w,
            total_volume_kg=vol,
            avg_reps=reps,
        )
        for idx, (est_1rm, max_w, vol, reps) in enumerate(specs)
    ]


def test_no_plateau_when_fewer_than_3_sessions():
    sessions = _make_sessions([(100.0, 85.0, 1275.0, 5.0), (100.0, 85.0, 1275.0, 5.0)])
    assert detect_exercise_plateau("ex-1", "Barbell Back Squat", "legs", sessions) is None


def test_no_plateau_when_lift_is_progressing():
    sessions = _make_sessions(
        [
            (95.0, 80.0, 1200.0, 5.0),
            (100.0, 85.0, 1275.0, 5.0),
            (105.0, 90.0, 1350.0, 5.0),
        ]
    )
    assert detect_exercise_plateau("ex-1", "Barbell Back Squat", "legs", sessions) is None


def test_low_rep_3_session_stall_suggests_rep_range_change():
    sessions = _make_sessions(
        [
            (100.0, 85.0, 1275.0, 5.0),
            (100.0, 85.0, 1275.0, 5.0),
            (99.5, 85.0, 1250.0, 5.0),
        ]
    )
    finding = detect_exercise_plateau(
        "ex-1",
        "Barbell Bench Press",
        "chest",
        sessions,
        alternative_exercise_name="Incline Dumbbell Press",
    )
    assert finding is not None
    assert finding.stalled_sessions == 3
    assert finding.strategy == "rep_range_change"
    assert "8–10" in finding.title
    assert "3 sessions" in finding.reasoning


def test_moderate_rep_3_session_stall_suggests_variation():
    sessions = _make_sessions(
        [
            (88.0, 70.0, 2100.0, 10.0),
            (88.0, 70.0, 2100.0, 10.0),
            (88.0, 70.0, 2100.0, 10.0),
        ]
    )
    finding = detect_exercise_plateau(
        "ex-2",
        "Barbell Bent-Over Row",
        "back",
        sessions,
        alternative_exercise_name="Chest-Supported Dumbbell Row",
    )
    assert finding is not None
    assert finding.stalled_sessions == 3
    assert finding.strategy == "variation"
    assert finding.suggested_variation == "Chest-Supported Dumbbell Row"
    assert "Chest-Supported Dumbbell Row" in finding.reasoning


def test_extended_5_session_stall_suggests_deload():
    sessions = _make_sessions(
        [
            (120.0, 100.0, 1500.0, 5.0),
            (120.0, 100.0, 1500.0, 5.0),
            (120.0, 100.0, 1500.0, 5.0),
            (119.0, 100.0, 1480.0, 5.0),
            (120.0, 100.0, 1500.0, 5.0),
        ]
    )
    finding = detect_exercise_plateau("ex-3", "Barbell Back Squat", "legs", sessions)
    assert finding is not None
    assert finding.stalled_sessions == 5
    assert finding.strategy == "deload"
    assert "90.0 kg" in finding.reasoning

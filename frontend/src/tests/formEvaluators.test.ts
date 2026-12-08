import { describe, expect, it } from "vitest";
import { POSE_INDEX, type PoseLandmark } from "../lib/pose/angles";
import {
  createInitialTrackerState,
  evaluateRowFrame,
  evaluateSquatFrame,
} from "../lib/pose/formEvaluators";

function blankLandmarks(): PoseLandmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
}

function squatPose(kneeY: number, hipY: number, kneeSpread: number): PoseLandmark[] {
  const lm = blankLandmarks();
  lm[POSE_INDEX.LEFT_HIP] = { x: 0.4, y: hipY };
  lm[POSE_INDEX.RIGHT_HIP] = { x: 0.6, y: hipY };
  lm[POSE_INDEX.LEFT_KNEE] = { x: 0.5 - kneeSpread / 2, y: kneeY };
  lm[POSE_INDEX.RIGHT_KNEE] = { x: 0.5 + kneeSpread / 2, y: kneeY };
  lm[POSE_INDEX.LEFT_ANKLE] = { x: 0.35, y: 0.9 };
  lm[POSE_INDEX.RIGHT_ANKLE] = { x: 0.65, y: 0.9 };
  return lm;
}

describe("Camera Form Evaluators (On-Device MediaPipe Pose)", () => {
  it("counts a full squat rep and flags knee cave (valgus) when knees collapse inward", () => {
    let state = createInitialTrackerState();

    // Standing tall
    const stand = evaluateSquatFrame(squatPose(0.65, 0.4, 0.3), state);
    state = stand.nextState;
    expect(state.reps).toBe(0);

    // Deep squat (hips at knee level, ~80 deg knee flexion) WITH knee cave (0.12 vs 0.30 ankle width)
    const bottomCave = blankLandmarks();
    bottomCave[POSE_INDEX.LEFT_HIP] = { x: 0.34, y: 0.74 };
    bottomCave[POSE_INDEX.RIGHT_HIP] = { x: 0.66, y: 0.74 };
    bottomCave[POSE_INDEX.LEFT_KNEE] = { x: 0.44, y: 0.72 };
    bottomCave[POSE_INDEX.RIGHT_KNEE] = { x: 0.56, y: 0.72 };
    bottomCave[POSE_INDEX.LEFT_ANKLE] = { x: 0.35, y: 0.92 };
    bottomCave[POSE_INDEX.RIGHT_ANKLE] = { x: 0.65, y: 0.92 };

    const down = evaluateSquatFrame(bottomCave, state);
    state = down.nextState;
    expect(state.phase).toBe("down");
    expect(down.cues.some((c) => c.code === "knee_cave" && c.severity === "warning")).toBe(true);
    expect(state.faultCounts.knee_cave).toBe(1);

    // Stand back up -> completes rep 1
    const finish = evaluateSquatFrame(squatPose(0.65, 0.4, 0.3), state);
    expect(finish.nextState.reps).toBe(1);
  });

  it("flags rounded back on bent-over rows and counts reps on full pull + return", () => {
    let state = createInitialTrackerState();

    // Rounded spine (ear curls downward relative to shoulder -> hip line) + elbows pulled (< 90 deg)
    const roundedPull = blankLandmarks();
    roundedPull[POSE_INDEX.LEFT_EAR] = { x: 0.28, y: 0.48 };
    roundedPull[POSE_INDEX.RIGHT_EAR] = { x: 0.28, y: 0.48 };
    roundedPull[POSE_INDEX.LEFT_SHOULDER] = { x: 0.38, y: 0.38 };
    roundedPull[POSE_INDEX.RIGHT_SHOULDER] = { x: 0.38, y: 0.38 };
    roundedPull[POSE_INDEX.LEFT_HIP] = { x: 0.65, y: 0.52 };
    roundedPull[POSE_INDEX.RIGHT_HIP] = { x: 0.65, y: 0.52 };
    roundedPull[POSE_INDEX.LEFT_ELBOW] = { x: 0.50, y: 0.34 };
    roundedPull[POSE_INDEX.RIGHT_ELBOW] = { x: 0.50, y: 0.34 };
    roundedPull[POSE_INDEX.LEFT_WRIST] = { x: 0.42, y: 0.48 };
    roundedPull[POSE_INDEX.RIGHT_WRIST] = { x: 0.42, y: 0.48 };

    const pullRes = evaluateRowFrame(roundedPull, state);
    state = pullRes.nextState;
    expect(state.phase).toBe("down");
    expect(pullRes.cues.some((c) => c.code === "rounded_back" && c.severity === "warning")).toBe(true);

    // Extend arms with flat neutral back -> completes rep 1 with good cue
    const neutralExtend = blankLandmarks();
    neutralExtend[POSE_INDEX.LEFT_EAR] = { x: 0.24, y: 0.31 };
    neutralExtend[POSE_INDEX.RIGHT_EAR] = { x: 0.24, y: 0.31 };
    neutralExtend[POSE_INDEX.LEFT_SHOULDER] = { x: 0.38, y: 0.38 };
    neutralExtend[POSE_INDEX.RIGHT_SHOULDER] = { x: 0.38, y: 0.38 };
    neutralExtend[POSE_INDEX.LEFT_HIP] = { x: 0.66, y: 0.52 };
    neutralExtend[POSE_INDEX.RIGHT_HIP] = { x: 0.66, y: 0.52 };
    neutralExtend[POSE_INDEX.LEFT_ELBOW] = { x: 0.38, y: 0.58 };
    neutralExtend[POSE_INDEX.RIGHT_ELBOW] = { x: 0.38, y: 0.58 };
    neutralExtend[POSE_INDEX.LEFT_WRIST] = { x: 0.38, y: 0.78 };
    neutralExtend[POSE_INDEX.RIGHT_WRIST] = { x: 0.38, y: 0.78 };

    const extRes = evaluateRowFrame(neutralExtend, state);
    expect(extRes.nextState.reps).toBe(1);
    expect(extRes.cues.some((c) => c.severity === "good")).toBe(true);
  });
});

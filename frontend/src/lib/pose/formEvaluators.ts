import { calculateAngleDeg, midpoint, POSE_INDEX, type PoseLandmark } from "./angles";

export type FormExerciseType = "squat" | "row" | "pushup";
export type CueSeverity = "good" | "info" | "warning";

export interface FormCue {
  code: string;
  message: string;
  severity: CueSeverity;
}

export interface RepTrackerState {
  phase: "up" | "down";
  reps: number;
  faultCounts: Record<string, number>;
}

export interface FrameEvaluation {
  nextState: RepTrackerState;
  primaryAngleDeg: number;
  cues: FormCue[];
}

export function createInitialTrackerState(): RepTrackerState {
  return { phase: "up", reps: 0, faultCounts: {} };
}

function bumpFault(counts: Record<string, number>, code: string): Record<string, number> {
  return { ...counts, [code]: (counts[code] ?? 0) + 1 };
}

/**
 * Evaluate a single pose frame for Barbell/Goblet/Bodyweight Squat.
 * Counts reps via knee flexion angle and flags knee cave (valgus) when knees collapse inward.
 */
export function evaluateSquatFrame(
  landmarks: PoseLandmark[],
  state: RepTrackerState
): FrameEvaluation {
  const lHip = landmarks[POSE_INDEX.LEFT_HIP];
  const rHip = landmarks[POSE_INDEX.RIGHT_HIP];
  const lKnee = landmarks[POSE_INDEX.LEFT_KNEE];
  const rKnee = landmarks[POSE_INDEX.RIGHT_KNEE];
  const lAnkle = landmarks[POSE_INDEX.LEFT_ANKLE];
  const rAnkle = landmarks[POSE_INDEX.RIGHT_ANKLE];

  if (!lHip || !rHip || !lKnee || !rKnee || !lAnkle || !rAnkle) {
    return {
      nextState: state,
      primaryAngleDeg: 180,
      cues: [{ code: "no_body", message: "Step back so hips, knees, and ankles are visible.", severity: "info" }],
    };
  }

  const leftKneeAngle = calculateAngleDeg(lHip, lKnee, lAnkle);
  const rightKneeAngle = calculateAngleDeg(rHip, rKnee, rAnkle);
  const avgKneeAngle = Math.round((leftKneeAngle + rightKneeAngle) / 2);

  let phase = state.phase;
  let reps = state.reps;
  let faultCounts = state.faultCounts;
  const cues: FormCue[] = [];

  // Rep state machine
  if (phase === "up" && avgKneeAngle <= 105) {
    phase = "down";
  } else if (phase === "down" && avgKneeAngle >= 155) {
    phase = "up";
    reps += 1;
  }

  // Knee cave (valgus) detection while descending or in the hole (knee angle < 140 deg)
  const ankleWidth = Math.abs(lAnkle.x - rAnkle.x);
  const kneeWidth = Math.abs(lKnee.x - rKnee.x);
  if (avgKneeAngle < 140 && ankleWidth > 0.06 && kneeWidth < ankleWidth * 0.78) {
    cues.push({
      code: "knee_cave",
      message: "Knee cave detected — push knees outward over your toes!",
      severity: "warning",
    });
    faultCounts = bumpFault(faultCounts, "knee_cave");
  }

  if (cues.length === 0) {
    if (avgKneeAngle <= 105) {
      cues.push({ code: "good_depth", message: "Great depth — drive evenly through mid-foot!", severity: "good" });
    } else if (avgKneeAngle < 135) {
      cues.push({ code: "descending", message: "Controlled descent — keep chest proud.", severity: "info" });
    } else {
      cues.push({ code: "ready", message: "Strong stance — brace core and squat.", severity: "good" });
    }
  }

  return {
    nextState: { phase, reps, faultCounts },
    primaryAngleDeg: avgKneeAngle,
    cues,
  };
}

/**
 * Evaluate a single pose frame for Bent-Over Row (side-view recommended).
 * Counts reps via elbow flexion and flags rounded back via ear-shoulder-hip alignment.
 */
export function evaluateRowFrame(
  landmarks: PoseLandmark[],
  state: RepTrackerState
): FrameEvaluation {
  const ear = midpoint(landmarks[POSE_INDEX.LEFT_EAR], landmarks[POSE_INDEX.RIGHT_EAR]);
  const shoulder = midpoint(landmarks[POSE_INDEX.LEFT_SHOULDER], landmarks[POSE_INDEX.RIGHT_SHOULDER]);
  const elbow = midpoint(landmarks[POSE_INDEX.LEFT_ELBOW], landmarks[POSE_INDEX.RIGHT_ELBOW]);
  const wrist = midpoint(landmarks[POSE_INDEX.LEFT_WRIST], landmarks[POSE_INDEX.RIGHT_WRIST]);
  const hip = midpoint(landmarks[POSE_INDEX.LEFT_HIP], landmarks[POSE_INDEX.RIGHT_HIP]);

  const elbowAngle = calculateAngleDeg(shoulder, elbow, wrist);
  const spineAlignmentAngle = calculateAngleDeg(ear, shoulder, hip);

  let phase = state.phase;
  let reps = state.reps;
  let faultCounts = state.faultCounts;
  const cues: FormCue[] = [];

  if (phase === "up" && elbowAngle <= 95) {
    phase = "down"; // Top of row pull
  } else if (phase === "down" && elbowAngle >= 145) {
    phase = "up"; // Arms extended back down -> rep complete
    reps += 1;
  }

  // Rounded thoracic/lumbar spine causes the ear-shoulder-hip line to curve below 145 deg.
  if (spineAlignmentAngle < 145) {
    cues.push({
      code: "rounded_back",
      message: "Rounded back detected — brace abs, lift chest, and flatten spine!",
      severity: "warning",
    });
    faultCounts = bumpFault(faultCounts, "rounded_back");
  } else if (elbowAngle <= 95) {
    cues.push({
      code: "good_pull",
      message: "Solid pull — squeeze shoulder blades back!",
      severity: "good",
    });
  } else {
    cues.push({
      code: "neutral_spine",
      message: "Neutral spine looks good — pull elbows toward hips.",
      severity: "good",
    });
  }

  return {
    nextState: { phase, reps, faultCounts },
    primaryAngleDeg: elbowAngle,
    cues,
  };
}

/**
 * Evaluate a single pose frame for Push-Ups (side-view).
 * Counts reps via elbow angle and flags sagging hips (shoulder-hip-ankle < 155 deg).
 */
export function evaluatePushUpFrame(
  landmarks: PoseLandmark[],
  state: RepTrackerState
): FrameEvaluation {
  const shoulder = midpoint(landmarks[POSE_INDEX.LEFT_SHOULDER], landmarks[POSE_INDEX.RIGHT_SHOULDER]);
  const elbow = midpoint(landmarks[POSE_INDEX.LEFT_ELBOW], landmarks[POSE_INDEX.RIGHT_ELBOW]);
  const wrist = midpoint(landmarks[POSE_INDEX.LEFT_WRIST], landmarks[POSE_INDEX.RIGHT_WRIST]);
  const hip = midpoint(landmarks[POSE_INDEX.LEFT_HIP], landmarks[POSE_INDEX.RIGHT_HIP]);
  const ankle = midpoint(landmarks[POSE_INDEX.LEFT_ANKLE], landmarks[POSE_INDEX.RIGHT_ANKLE]);

  const elbowAngle = calculateAngleDeg(shoulder, elbow, wrist);
  const bodyLineAngle = calculateAngleDeg(shoulder, hip, ankle);

  let phase = state.phase;
  let reps = state.reps;
  let faultCounts = state.faultCounts;
  const cues: FormCue[] = [];

  if (phase === "up" && elbowAngle <= 95) {
    phase = "down";
  } else if (phase === "down" && elbowAngle >= 155) {
    phase = "up";
    reps += 1;
  }

  if (bodyLineAngle < 155) {
    cues.push({
      code: "hip_sag",
      message: "Hips sagging — squeeze glutes and brace your core!",
      severity: "warning",
    });
    faultCounts = bumpFault(faultCounts, "hip_sag");
  } else {
    cues.push({
      code: "good_plank",
      message: elbowAngle <= 95 ? "Good depth — press smoothly!" : "Straight plank line!",
      severity: "good",
    });
  }

  return {
    nextState: { phase, reps, faultCounts },
    primaryAngleDeg: elbowAngle,
    cues,
  };
}

export function evaluateFormFrame(
  exercise: FormExerciseType,
  landmarks: PoseLandmark[],
  state: RepTrackerState
): FrameEvaluation {
  if (exercise === "squat") return evaluateSquatFrame(landmarks, state);
  if (exercise === "row") return evaluateRowFrame(landmarks, state);
  return evaluatePushUpFrame(landmarks, state);
}

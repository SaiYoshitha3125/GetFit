import { useEffect, useRef, useState } from "react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { AlertTriangle, Camera, CheckCircle2, RotateCcw, ShieldCheck, Video, VideoOff } from "lucide-react";
import { POSE_INDEX, type PoseLandmark } from "../lib/pose/angles";
import {
  createInitialTrackerState,
  evaluateFormFrame,
  type FormCue,
  type FormExerciseType,
  type RepTrackerState,
} from "../lib/pose/formEvaluators";
import { Button, Card, ErrorBanner } from "../components/ui/Primitives";

const SKELETON_EDGES: Array<[number, number]> = [
  [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.RIGHT_SHOULDER],
  [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.LEFT_ELBOW],
  [POSE_INDEX.LEFT_ELBOW, POSE_INDEX.LEFT_WRIST],
  [POSE_INDEX.RIGHT_SHOULDER, POSE_INDEX.RIGHT_ELBOW],
  [POSE_INDEX.RIGHT_ELBOW, POSE_INDEX.RIGHT_WRIST],
  [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.LEFT_HIP],
  [POSE_INDEX.RIGHT_SHOULDER, POSE_INDEX.RIGHT_HIP],
  [POSE_INDEX.LEFT_HIP, POSE_INDEX.RIGHT_HIP],
  [POSE_INDEX.LEFT_HIP, POSE_INDEX.LEFT_KNEE],
  [POSE_INDEX.LEFT_KNEE, POSE_INDEX.LEFT_ANKLE],
  [POSE_INDEX.RIGHT_HIP, POSE_INDEX.RIGHT_KNEE],
  [POSE_INDEX.RIGHT_KNEE, POSE_INDEX.RIGHT_ANKLE],
];

const EXERCISE_LABELS: Array<{ id: FormExerciseType; label: string; tip: string }> = [
  { id: "squat", label: "Squat", tip: "Face camera · Checks depth & knee cave" },
  { id: "row", label: "Bent-Over Row", tip: "Side view · Checks pull & rounded back" },
  { id: "pushup", label: "Push-Up", tip: "Side view · Checks depth & hip sag" },
];

export function FormCheckPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<RepTrackerState>(createInitialTrackerState());

  const [exercise, setExercise] = useState<FormExerciseType>("squat");
  const exerciseRef = useRef<FormExerciseType>("squat");
  const [cameraOn, setCameraOn] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [reps, setReps] = useState(0);
  const [angleDeg, setAngleDeg] = useState(180);
  const [cues, setCues] = useState<FormCue[]>([
    { code: "idle", message: "Start camera to begin real-time on-device form analysis.", severity: "info" },
  ]);
  const [faults, setFaults] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    exerciseRef.current = exercise;
    trackerRef.current = createInitialTrackerState();
    setReps(0);
    setFaults({});
  }, [exercise]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current?.close();
    };
  }, []);

  const drawSkeleton = (landmarks: PoseLandmark[], hasWarning: boolean) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 4;
    ctx.strokeStyle = hasWarning ? "#f43f5e" : "#10b981";
    ctx.fillStyle = hasWarning ? "#fb7185" : "#34d399";

    for (const [aIdx, bIdx] of SKELETON_EDGES) {
      const a = landmarks[aIdx];
      const b = landmarks[bIdx];
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * canvas.width, a.y * canvas.height);
      ctx.lineTo(b.x * canvas.width, b.y * canvas.height);
      ctx.stroke();
    }

    for (const idx of Object.values(POSE_INDEX)) {
      const pt = landmarks[idx];
      if (!pt) continue;
      ctx.beginPath();
      ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const startCamera = async () => {
    setError(null);
    setLoadingModel(true);
    try {
      if (!landmarkerRef.current) {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
        );
        landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        });
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);

      let lastVideoTime = -1;
      const detectLoop = () => {
        const video = videoRef.current;
        const landmarker = landmarkerRef.current;
        if (!video || !landmarker || !streamRef.current) return;

        if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const result = landmarker.detectForVideo(video, performance.now());
          const pose = result.landmarks?.[0] as PoseLandmark[] | undefined;

          if (pose && pose.length >= 29) {
            const evalRes = evaluateFormFrame(exerciseRef.current, pose, trackerRef.current);
            trackerRef.current = evalRes.nextState;
            setReps(evalRes.nextState.reps);
            setFaults(evalRes.nextState.faultCounts);
            setAngleDeg(evalRes.primaryAngleDeg);
            setCues(evalRes.cues);
            drawSkeleton(
              pose,
              evalRes.cues.some((c) => c.severity === "warning")
            );
          }
        }
        rafRef.current = requestAnimationFrame(detectLoop);
      };

      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      stopCamera();
      setError(
        err instanceof Error
          ? `Camera or on-device pose model failed: ${err.message}`
          : "Could not access camera. Check browser camera permissions."
      );
    } finally {
      setLoadingModel(false);
    }
  };

  const handleReset = () => {
    trackerRef.current = createInitialTrackerState();
    setReps(0);
    setFaults({});
  };

  const activeWarning = cues.find((c) => c.severity === "warning");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight">Camera Form Check</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          MediaPipe Pose rep counter & real-time biomechanical cues—100% on-device.
        </p>
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
        <span>
          <strong>100% On-Device Privacy:</strong> Video frames are processed locally inside your
          browser via WebAssembly/WebGL and never leave your device.
        </span>
      </div>

      {/* Exercise Selector */}
      <div className="grid grid-cols-3 gap-2">
        {EXERCISE_LABELS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setExercise(item.id)}
            className={`min-h-[48px] px-2 py-2 rounded-xl border text-center font-bold text-xs transition cursor-pointer ${
              exercise === item.id
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Setup: {EXERCISE_LABELS.find((e) => e.id === exercise)?.tip}
      </p>

      {error && <ErrorBanner message={error} />}

      {/* Live Video + Skeleton Canvas */}
      <Card className="p-0 overflow-hidden">
        <div className="relative bg-slate-950 aspect-[4/3] w-full flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraOn ? "block" : "hidden"}`}
          />
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 w-full h-full pointer-events-none ${
              cameraOn ? "block" : "hidden"
            }`}
          />

          {!cameraOn && (
            <div className="text-center p-6 space-y-2 text-slate-300">
              <Camera className="w-10 h-10 mx-auto text-emerald-400" />
              <div className="font-bold text-sm">Ready for Form Check</div>
              <p className="text-xs text-slate-400 max-w-xs">
                Prop your phone up so your full body is visible in frame, then tap Start Camera.
              </p>
            </div>
          )}

          {/* Live HUD Overlay */}
          {cameraOn && (
            <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 text-white backdrop-blur">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">Reps</div>
                <div className="text-2xl font-black leading-none">{reps}</div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 text-white backdrop-blur text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">Joint Angle</div>
                <div className="text-lg font-extrabold leading-none">{angleDeg}°</div>
              </div>
            </div>
          )}
        </div>

        {/* Live On-Screen Cue Banner */}
        <div className="p-3.5 space-y-3">
          {cues.map((cue, idx) => (
            <div
              key={`${cue.code}-${idx}`}
              className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold ${
                cue.severity === "warning"
                  ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                  : cue.severity === "good"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              }`}
            >
              {activeWarning ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{cue.message}</span>
            </div>
          ))}

          <div className="flex gap-2">
            {cameraOn ? (
              <Button variant="danger" fullWidth onClick={stopCamera}>
                <VideoOff className="w-4 h-4" /> Stop Camera
              </Button>
            ) : (
              <Button fullWidth onClick={() => void startCamera()} disabled={loadingModel}>
                <Video className="w-4 h-4" />
                {loadingModel ? "Loading MediaPipe Pose..." : "Start On-Device Camera"}
              </Button>
            )}
            <Button variant="secondary" onClick={handleReset} aria-label="Reset rep counter">
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>

          {Object.keys(faults).length > 0 && (
            <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              Session cues flagged:{" "}
              {Object.entries(faults)
                .map(([k, v]) => `${k.replace("_", " ")} (${v} frames)`)
                .join(", ")}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

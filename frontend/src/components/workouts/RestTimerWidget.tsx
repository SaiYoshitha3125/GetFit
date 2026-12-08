import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { Card } from "../ui/Primitives";

const PRESETS = [60, 90, 120, 180];

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Ignore audio context blocks
  }
}

export function RestTimerWidget() {
  const [durationSec, setDurationSec] = useState(90);
  const [remainingSec, setRemainingSec] = useState(90);
  const [running, setRunning] = useState(false);
  const beepedRef = useRef(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (!beepedRef.current) {
            beepedRef.current = true;
            playBeep();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const selectPreset = (sec: number) => {
    beepedRef.current = false;
    setDurationSec(sec);
    setRemainingSec(sec);
    setRunning(true);
  };

  const nudge = (delta: number) => {
    setRemainingSec((prev) => {
      const next = Math.max(0, prev + delta);
      if (next > durationSec) setDurationSec(next);
      return next;
    });
  };

  const pct = Math.max(0, Math.min(100, (remainingSec / Math.max(1, durationSec)) * 100));
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-extrabold text-sm">
          <Timer className="w-4 h-4 text-richblack dark:text-pear" />
          <span>Rest Timer</span>
        </div>
        <div className="text-2xl font-black tabular-nums tracking-tight">
          {remainingSec === 0 ? "GO!" : `${mm}:${ss}`}
        </div>
      </div>

      <div className="h-2.5 rounded-full bg-celeste dark:bg-richcard-elevated overflow-hidden">
        <div
          className="h-full bg-pear rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-1.5">
        <div className="flex gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => selectPreset(p)}
              className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                durationSec === p && running
                  ? "bg-pear text-richblack"
                  : "bg-celeste/60 dark:bg-richcard-elevated text-richblack dark:text-ceiling"
              }`}
            >
              {p}s
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => nudge(15)}
            className="min-h-[38px] px-2 rounded-xl bg-celeste/60 dark:bg-richcard-elevated text-xs font-bold cursor-pointer"
          >
            +15s
          </button>
          <button
            type="button"
            onClick={() => {
              beepedRef.current = false;
              if (remainingSec === 0) setRemainingSec(durationSec);
              setRunning((v) => !v);
            }}
            aria-label={running ? "Pause rest timer" : "Start rest timer"}
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-pear text-richblack cursor-pointer"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setRemainingSec(durationSec);
            }}
            aria-label="Reset rest timer"
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-celeste/60 dark:bg-richcard-elevated cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </Card>
  );
}

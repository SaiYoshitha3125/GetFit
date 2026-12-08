import { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiFetch } from "../../lib/api";
import type { AdaptiveGoalEvaluation, Suggestion } from "../../types/api";
import { Button, Card, ErrorBanner } from "../ui/Primitives";

interface AdaptiveGoalCardProps {
  pendingSuggestion?: Suggestion | null;
  onResolved?: () => void;
}

export function AdaptiveGoalCard({ pendingSuggestion, onResolved }: AdaptiveGoalCardProps) {
  const { refreshUser } = useAuth();
  const [evaluation, setEvaluation] = useState<AdaptiveGoalEvaluation | null>(null);
  const [activeSuggestion, setActiveSuggestion] = useState<Suggestion | null>(
    pendingSuggestion ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestion = activeSuggestion ?? pendingSuggestion ?? null;

  const handleEvaluate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdaptiveGoalEvaluation>(
        "/api/v1/suggestions/adaptive-goal/evaluate",
        { method: "POST" }
      );
      setEvaluation(res);
      if (res.suggestion) setActiveSuggestion(res.suggestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run weekly check.");
    } finally {
      setLoading(false);
    }
  };

  const handleDecision = async (action: "accept" | "dismiss") => {
    if (!suggestion) return;
    setLoading(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/suggestions/${suggestion.id}/${action}`, { method: "POST" });
      setActiveSuggestion(null);
      setEvaluation(null);
      if (action === "accept") {
        await refreshUser();
      }
      onResolved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update suggestion.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Sparkles className="w-4 h-4 text-violet-500" />
          <span>Weekly Adaptive Protein Check</span>
        </div>
        {!suggestion && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleEvaluate()}
            className="px-3 py-1.5 rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300 text-xs font-bold cursor-pointer"
          >
            {loading ? "Checking..." : "Run Check"}
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {suggestion ? (
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 space-y-3">
          <div>
            <div className="font-extrabold text-sm">{suggestion.title}</div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {suggestion.reasoning}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => void handleDecision("accept")} disabled={loading}>
              <Check className="w-4 h-4" /> Approve Change
            </Button>
            <Button
              variant="secondary"
              onClick={() => void handleDecision("dismiss")}
              disabled={loading}
            >
              <X className="w-4 h-4" /> Dismiss
            </Button>
          </div>
        </div>
      ) : evaluation ? (
        <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="font-bold mb-1">{evaluation.title}</div>
          {evaluation.reasoning}
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Compares your weekly weight trend, training volume, and protein adherence. Any proposed
          change requires your approval.
        </p>
      )}
    </Card>
  );
}

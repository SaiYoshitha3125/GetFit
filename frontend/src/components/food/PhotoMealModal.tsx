import { useState, type ChangeEvent } from "react";
import { Camera, Check, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { apiFetch, generateClientId } from "../../lib/api";
import { todayIsoDate } from "../../lib/goalCalculator";
import type { DetectedMealItem, MealPhotoAnalysis, MealType } from "../../types/api";
import { Button, ErrorBanner } from "../ui/Primitives";

interface PhotoMealModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function PhotoMealModal({ open, onClose, onSaved }: PhotoMealModalProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [items, setItems] = useState<DetectedMealItem[]>([]);
  const [notes, setNotes] = useState<string>("");
  const [provider, setProvider] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAnalyzing(true);
    setItems([]);

    try {
      const form = new FormData();
      form.append("photo", file);
      const result = await apiFetch<MealPhotoAnalysis>("/api/v1/meals/analyze-photo", {
        method: "POST",
        body: form,
      });
      setItems(result.items);
      setNotes(result.notes);
      setProvider(result.provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze meal photo.");
    } finally {
      setAnalyzing(false);
      e.target.value = "";
    }
  };

  const updateItem = (idx: number, field: keyof DetectedMealItem, rawValue: string) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === "name" || field === "portion_label") {
          return { ...item, [field]: rawValue };
        }
        return { ...item, [field]: Math.max(0, Number(rawValue) || 0) };
      })
    );
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirmSave = async () => {
    if (!items.length) return;
    setSaving(true);
    setError(null);
    const loggedDate = todayIsoDate();
    try {
      await Promise.all(
        items.map((item) =>
          apiFetch("/api/v1/food-logs", {
            method: "POST",
            body: JSON.stringify({
              client_id: generateClientId(),
              food_name: `${item.name} (${item.portion_label})`,
              servings: 1,
              protein_g: item.protein_g,
              calories: item.calories,
              carbs_g: item.carbs_g,
              fat_g: item.fat_g,
              meal_type: mealType,
              source: "photo",
              logged_date: loggedDate,
            }),
          })
        )
      );
      setItems([]);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save meal items.");
    } finally {
      setSaving(false);
    }
  };

  const totalProtein = Math.round(items.reduce((acc, it) => acc + it.protein_g, 0) * 10) / 10;
  const totalCalories = Math.round(items.reduce((acc, it) => acc + it.calories, 0));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 font-extrabold">
            <Camera className="w-5 h-5 text-emerald-500" />
            <span>Snap Meal Photo</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo meal logger"
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            <span>
              <strong>Zero Photo Storage:</strong> Your plate photo is analyzed in memory and
              discarded immediately. Only the food text you confirm is saved.
            </span>
          </div>

          {error && <ErrorBanner message={error} />}

          {/* Upload / Camera Capture Trigger */}
          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 text-center cursor-pointer hover:border-emerald-500 transition">
            <Upload className="w-8 h-8 text-emerald-500" />
            <div className="font-bold text-sm">
              {analyzing ? "Analyzing plate macros..." : "Take Photo or Choose from Gallery"}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              JPEG, PNG, or WebP · Max 8 MB
            </div>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={analyzing}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>

          {items.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Review & Edit Before Saving ({provider})
                </span>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as MealType)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold capitalize"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
              </div>

              {notes && <p className="text-xs text-slate-500 dark:text-slate-400">{notes}</p>}

              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/60"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateItem(idx, "name", e.target.value)}
                      className="flex-1 min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-bold text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Remove ${item.name}`}
                      className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <label className="block font-bold text-emerald-600 dark:text-emerald-400 mb-0.5">
                        Protein g
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={item.protein_g}
                        onChange={(e) => updateItem(idx, "protein_g", e.target.value)}
                        className="w-full min-h-[38px] px-2 rounded-lg border border-emerald-500 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-0.5">Kcal</label>
                      <input
                        type="number"
                        value={item.calories}
                        onChange={(e) => updateItem(idx, "calories", e.target.value)}
                        className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-0.5">Carbs g</label>
                      <input
                        type="number"
                        step="0.5"
                        value={item.carbs_g}
                        onChange={(e) => updateItem(idx, "carbs_g", e.target.value)}
                        className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-0.5">Fat g</label>
                      <input
                        type="number"
                        step="0.5"
                        value={item.fat_g}
                        onChange={(e) => updateItem(idx, "fat_g", e.target.value)}
                        className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <Button fullWidth onClick={() => void handleConfirmSave()} disabled={saving}>
                <Check className="w-5 h-5" />
                {saving
                  ? "Saving Meal..."
                  : `Confirm & Log +${totalProtein}g Protein (${totalCalories} kcal)`}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

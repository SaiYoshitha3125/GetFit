import { useEffect, useState, type FormEvent } from "react";
import { Barcode, Plus, Search, Star, X } from "lucide-react";
import { apiFetch, generateClientId, isStandaloneLocalMode } from "../../lib/api";
import {
  cacheFavorites,
  enqueueFoodLog,
  getCachedFavorites,
} from "../../lib/db";
import { todayIsoDate } from "../../lib/goalCalculator";
import { useSync } from "../../context/SyncContext";
import type { DietType, FoodSearchItem, MealType } from "../../types/api";
import { Button, ErrorBanner } from "../ui/Primitives";
import { BarcodeScannerModal } from "./BarcodeScannerModal";

interface QuickLogSheetProps {
  open: boolean;
  onClose: () => void;
  onLogged: () => void;
}

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export function QuickLogSheet({ open, onClose, onLogged }: QuickLogSheetProps) {
  const { isOnline, refreshPendingCount } = useSync();
  const [tab, setTab] = useState<"quick" | "search" | "custom">("quick");
  const [favorites, setFavorites] = useState<FoodSearchItem[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoodSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodSearchItem | null>(null);
  const [servings, setServings] = useState("1");
  const [mealType, setMealType] = useState<MealType>("snack");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Custom food form fields
  const [customName, setCustomName] = useState("");
  const [customProtein, setCustomProtein] = useState("");
  const [customCalories, setCustomCalories] = useState("");
  const [customCarbs, setCustomCarbs] = useState("");
  const [customFat, setCustomFat] = useState("");
  const [customDiet, setCustomDiet] = useState<DietType>("non_veg");
  const [customFavorite, setCustomFavorite] = useState(true);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSelectedFood(null);
    setServings("1");

    const loadFavorites = async () => {
      const cached = await getCachedFavorites();
      if (cached.length) setFavorites(cached);
      if (isOnline || isStandaloneLocalMode()) {
        try {
          const fresh = await apiFetch<FoodSearchItem[]>("/api/v1/foods/favorites");
          setFavorites(fresh);
          await cacheFavorites(fresh);
        } catch {
          // Keep cached favorites when offline or server temporarily unreachable
        }
      }
    };
    void loadFavorites();
  }, [open, isOnline]);

  useEffect(() => {
    if (!open || tab !== "search") return;
    const trimmed = query.trim();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        if (!isOnline && !isStandaloneLocalMode()) {
          const cached = await getCachedFavorites();
          setResults(
            trimmed
              ? cached.filter((f) => f.name.toLowerCase().includes(trimmed.toLowerCase()))
              : cached
          );
          return;
        }
        const items = await apiFetch<FoodSearchItem[]>(
          `/api/v1/foods/search?q=${encodeURIComponent(trimmed)}`
        );
        setResults(items);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not search foods.");
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [open, tab, query, isOnline]);

  if (!open) return null;

  const persistFoodLog = async (
    item: {
      food_id?: string | null;
      food_name: string;
      servings: number;
      protein_g: number;
      calories: number;
      carbs_g: number;
      fat_g: number;
      source: string;
    }
  ) => {
    setSaving(true);
    setError(null);
    const clientId = generateClientId();
    const loggedDate = todayIsoDate();
    const payload = {
      client_id: clientId,
      food_id: item.food_id ?? null,
      food_name: item.food_name,
      servings: item.servings,
      protein_g: Math.round(item.protein_g * 10) / 10,
      calories: Math.round(item.calories * 10) / 10,
      carbs_g: Math.round(item.carbs_g * 10) / 10,
      fat_g: Math.round(item.fat_g * 10) / 10,
      meal_type: mealType,
      source: item.source,
      logged_date: loggedDate,
    };

    try {
      if (!isOnline && !isStandaloneLocalMode()) {
        await enqueueFoodLog({ ...payload, created_at: new Date().toISOString() });
        await refreshPendingCount();
      } else {
        try {
          await apiFetch("/api/v1/food-logs", {
            method: "POST",
            body: JSON.stringify(payload),
          });
        } catch (err) {
          const status = (err as { status?: number })?.status;
          if (status === 0) {
            await enqueueFoodLog({ ...payload, created_at: new Date().toISOString() });
            await refreshPendingCount();
          } else {
            throw err;
          }
        }
      }
      onLogged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log food.");
    } finally {
      setSaving(false);
    }
  };

  // 2-Tap Fast Path: Tap "+ Log Food" -> Tap Favorite Quick-Add "+"
  const handleInstantQuickAdd = (item: FoodSearchItem) => {
    void persistFoodLog({
      food_id: item.id ?? null,
      food_name: item.name,
      servings: 1,
      protein_g: item.protein_g,
      calories: item.calories,
      carbs_g: item.carbs_g,
      fat_g: item.fat_g,
      source: item.is_favorite ? "favorite" : "quick_add",
    });
  };

  // 3-Tap Standard Path: Tap "+ Log Food" -> Tap Food -> Tap "Log Protein"
  const handleConfirmSelected = () => {
    if (!selectedFood) return;
    const mult = Math.max(0.25, Number(servings) || 1);
    void persistFoodLog({
      food_id: selectedFood.id ?? null,
      food_name: selectedFood.name,
      servings: mult,
      protein_g: selectedFood.protein_g * mult,
      calories: selectedFood.calories * mult,
      carbs_g: selectedFood.carbs_g * mult,
      fat_g: selectedFood.fat_g * mult,
      source: selectedFood.source || "manual",
    });
  };

  const handleBarcodeFound = async (code: string) => {
    setScannerOpen(false);
    setError(null);
    setSearching(true);
    try {
      const item = await apiFetch<FoodSearchItem>(`/api/v1/foods/barcode/${encodeURIComponent(code)}`);
      setSelectedFood(item);
      setServings("1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Barcode not found.");
    } finally {
      setSearching(false);
    }
  };

  const handleCreateCustom = async (e: FormEvent) => {
    e.preventDefault();
    const p = Number(customProtein);
    if (!customName.trim() || Number.isNaN(p) || p < 0) {
      setError("Enter a food name and valid protein grams.");
      return;
    }
    const cal = Number(customCalories) || Math.round(p * 4);
    const carbs = Number(customCarbs) || 0;
    const fat = Number(customFat) || 0;

    let createdId: string | null = null;
    if (isOnline || isStandaloneLocalMode()) {
      try {
        const created = await apiFetch<{ id: string }>("/api/v1/foods", {
          method: "POST",
          body: JSON.stringify({
            name: customName.trim(),
            protein_g: p,
            calories: cal,
            carbs_g: carbs,
            fat_g: fat,
            diet_type: customDiet,
            is_favorite: customFavorite,
          }),
        });
        createdId = created.id;
      } catch {
        // Proceed to log even if saving catalog entry failed while offline
      }
    }

    await persistFoodLog({
      food_id: createdId,
      food_name: customName.trim(),
      servings: 1,
      protein_g: p,
      calories: cal,
      carbs_g: carbs,
      fat_g: fat,
      source: "custom",
    });
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs">
        <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-lg font-extrabold">Log Food</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                <Barcode className="w-4 h-4 text-emerald-500" />
                Scan
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close food logger"
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Meal Selector + Tabs */}
          <div className="px-4 pt-3 space-y-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {MEAL_TYPES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMealType(m)}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold capitalize transition cursor-pointer ${
                    mealType === m
                      ? "bg-emerald-500 text-slate-950 font-bold"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {!selectedFood && (
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    ["quick", "Quick Add"],
                    ["search", "Search DB"],
                    ["custom", "Custom"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTab(id);
                      setError(null);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-bold transition cursor-pointer ${
                      tab === id
                        ? "bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {error && <ErrorBanner message={error} />}

            {/* Selected Food Confirmation (Tap 3) */}
            {selectedFood ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-base">{selectedFood.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedFood.brand ? `${selectedFood.brand} · ` : ""}
                        {selectedFood.serving_label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFood(null)}
                      className="text-xs font-semibold underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <label className="text-sm font-semibold">Servings:</label>
                    <input
                      type="number"
                      step="0.25"
                      min={0.25}
                      max={20}
                      value={servings}
                      onChange={(e) => setServings(e.target.value)}
                      className="w-24 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold text-center"
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl bg-emerald-500/20 p-2">
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        Protein
                      </div>
                      <div className="text-lg font-black">
                        {Math.round(selectedFood.protein_g * (Number(servings) || 1))}g
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 p-2">
                      <div className="text-[11px] text-slate-500">Calories</div>
                      <div className="text-base font-bold">
                        {Math.round(selectedFood.calories * (Number(servings) || 1))}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 p-2">
                      <div className="text-[11px] text-slate-500">Carbs</div>
                      <div className="text-base font-bold">
                        {Math.round(selectedFood.carbs_g * (Number(servings) || 1))}g
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 p-2">
                      <div className="text-[11px] text-slate-500">Fat</div>
                      <div className="text-base font-bold">
                        {Math.round(selectedFood.fat_g * (Number(servings) || 1))}g
                      </div>
                    </div>
                  </div>
                </div>

                <Button fullWidth onClick={handleConfirmSelected} disabled={saving}>
                  <Plus className="w-5 h-5" />
                  {saving
                    ? "Logging..."
                    : `Log +${Math.round(selectedFood.protein_g * (Number(servings) || 1))}g Protein`}
                </Button>
              </div>
            ) : tab === "quick" ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap <strong>+</strong> for 2-tap instant logging, or tap a row to adjust servings.
                </p>
                {favorites.map((item) => (
                  <div
                    key={`${item.id ?? item.name}`}
                    className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedFood(item)}
                      className="flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-sm">
                        {item.is_favorite && (
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                        )}
                        <span className="truncate">{item.name}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {item.protein_g}g P
                        </strong>{" "}
                        · {Math.round(item.calories)} kcal · {item.carbs_g}g C · {item.fat_g}g F
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleInstantQuickAdd(item)}
                      aria-label={`Quick add ${item.name}`}
                      className="w-12 h-12 shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold active:scale-95 transition cursor-pointer"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : tab === "search" ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Open Food Facts or staples (e.g., Greek yogurt)..."
                    autoFocus
                    className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>

                {searching && (
                  <p className="text-xs text-slate-500 text-center py-4">Searching foods...</p>
                )}

                {!searching && results.length === 0 && (
                  <p className="text-sm text-slate-500 text-center py-6">
                    No matches found. Try another term or add it under <strong>Custom</strong>.
                  </p>
                )}

                <div className="space-y-2">
                  {results.map((item, idx) => (
                    <button
                      key={`${item.id ?? item.off_id ?? item.name}-${idx}`}
                      type="button"
                      onClick={() => setSelectedFood(item)}
                      className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{item.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.brand ? `${item.brand} · ` : ""}
                          {item.serving_label} · {Math.round(item.calories)} kcal
                        </div>
                      </div>
                      <span className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold text-sm">
                        {item.protein_g}g P
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateCustom} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Food Name *</label>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g., Homemade Paneer Bhurji"
                    className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                      Protein (g) *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      required
                      value={customProtein}
                      onChange={(e) => setCustomProtein(e.target.value)}
                      placeholder="30"
                      className="w-full min-h-[48px] px-3 rounded-xl border border-emerald-500 bg-slate-50 dark:bg-slate-950 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Calories (kcal)</label>
                    <input
                      type="number"
                      min={0}
                      value={customCalories}
                      onChange={(e) => setCustomCalories(e.target.value)}
                      placeholder="250"
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Carbs (g)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={customCarbs}
                      onChange={(e) => setCustomCarbs(e.target.value)}
                      placeholder="12"
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fat (g)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={customFat}
                      onChange={(e) => setCustomFat(e.target.value)}
                      placeholder="8"
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={customDiet}
                    onChange={(e) => setCustomDiet(e.target.value as DietType)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="non_veg">Non-Veg</option>
                    <option value="veg">Vegetarian</option>
                    <option value="vegan">Vegan</option>
                  </select>

                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customFavorite}
                      onChange={(e) => setCustomFavorite(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500"
                    />
                    Save to Favorites
                  </label>
                </div>

                <Button type="submit" fullWidth disabled={saving}>
                  <Plus className="w-5 h-5" />
                  {saving ? "Saving..." : "Save & Log Food"}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>

      {scannerOpen && (
        <BarcodeScannerModal
          onDetected={(code) => void handleBarcodeFound(code)}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </>
  );
}

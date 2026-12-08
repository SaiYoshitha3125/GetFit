import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { DashboardData, Exercise, FoodSearchItem, MealType } from "../types/api";

export interface QueuedFoodLog {
  client_id: string;
  food_id?: string | null;
  food_name: string;
  servings: number;
  protein_g: number;
  calories: number;
  carbs_g: number;
  fat_g: number;
  meal_type: MealType;
  source: string;
  logged_date: string;
  created_at: string;
}

export interface QueuedWaterLog {
  client_id: string;
  amount_ml: number;
  logged_date: string;
  created_at: string;
}

export interface QueuedWeightLog {
  client_id: string;
  weight_kg: number;
  logged_date: string;
  created_at: string;
}

export interface QueuedWorkout {
  client_id: string;
  title: string;
  notes: string;
  started_at: string;
  completed_at?: string | null;
  sets: Array<{
    client_id: string;
    exercise_id: string;
    set_number: number;
    reps: number;
    weight_kg: number;
    is_warmup: boolean;
  }>;
}

interface GetFitDB extends DBSchema {
  exercises: {
    key: string;
    value: Exercise;
  };
  favorites: {
    key: string;
    value: FoodSearchItem;
  };
  cache: {
    key: string;
    value: { key: string; data: unknown; updated_at: string };
  };
  queue_food_logs: {
    key: string;
    value: QueuedFoodLog;
  };
  queue_water_logs: {
    key: string;
    value: QueuedWaterLog;
  };
  queue_weight_logs: {
    key: string;
    value: QueuedWeightLog;
  };
  queue_workouts: {
    key: string;
    value: QueuedWorkout;
  };
}

let dbPromise: Promise<IDBPDatabase<GetFitDB>> | null = null;

export function getLocalDb(): Promise<IDBPDatabase<GetFitDB>> {
  if (!dbPromise) {
    dbPromise = openDB<GetFitDB>("getfit-offline-v1", 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("exercises")) {
          db.createObjectStore("exercises", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("favorites")) {
          db.createObjectStore("favorites", { keyPath: "name" });
        }
        if (!db.objectStoreNames.contains("cache")) {
          db.createObjectStore("cache", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("queue_food_logs")) {
          db.createObjectStore("queue_food_logs", { keyPath: "client_id" });
        }
        if (!db.objectStoreNames.contains("queue_water_logs")) {
          db.createObjectStore("queue_water_logs", { keyPath: "client_id" });
        }
        if (!db.objectStoreNames.contains("queue_weight_logs")) {
          db.createObjectStore("queue_weight_logs", { keyPath: "client_id" });
        }
        if (!db.objectStoreNames.contains("queue_workouts")) {
          db.createObjectStore("queue_workouts", { keyPath: "client_id" });
        }
      },
    });
  }
  return dbPromise;
}

export async function cacheExercises(exercises: Exercise[]): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction("exercises", "readwrite");
  await Promise.all(exercises.map((ex) => tx.store.put(ex)));
  await tx.done;
}

export async function getCachedExercises(): Promise<Exercise[]> {
  const db = await getLocalDb();
  return db.getAll("exercises");
}

export async function cacheFavorites(items: FoodSearchItem[]): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction("favorites", "readwrite");
  await tx.store.clear();
  await Promise.all(items.map((item) => tx.store.put(item)));
  await tx.done;
}

export async function getCachedFavorites(): Promise<FoodSearchItem[]> {
  const db = await getLocalDb();
  return db.getAll("favorites");
}

export async function cacheDashboard(date: string, data: DashboardData): Promise<void> {
  const db = await getLocalDb();
  await db.put("cache", { key: `dashboard:${date}`, data, updated_at: new Date().toISOString() });
}

export async function getCachedDashboard(date: string): Promise<DashboardData | null> {
  const db = await getLocalDb();
  const row = await db.get("cache", `dashboard:${date}`);
  return (row?.data as DashboardData) ?? null;
}

export async function enqueueFoodLog(log: QueuedFoodLog): Promise<void> {
  const db = await getLocalDb();
  await db.put("queue_food_logs", log);
}

export async function enqueueWaterLog(log: QueuedWaterLog): Promise<void> {
  const db = await getLocalDb();
  await db.put("queue_water_logs", log);
}

export async function enqueueWeightLog(log: QueuedWeightLog): Promise<void> {
  const db = await getLocalDb();
  await db.put("queue_weight_logs", log);
}

export async function enqueueWorkout(workout: QueuedWorkout): Promise<void> {
  const db = await getLocalDb();
  await db.put("queue_workouts", workout);
}

export async function getQueuedFoodLogs(date?: string): Promise<QueuedFoodLog[]> {
  const db = await getLocalDb();
  const all = await db.getAll("queue_food_logs");
  return date ? all.filter((item) => item.logged_date === date) : all;
}

export async function getQueuedWaterLogs(date?: string): Promise<QueuedWaterLog[]> {
  const db = await getLocalDb();
  const all = await db.getAll("queue_water_logs");
  return date ? all.filter((item) => item.logged_date === date) : all;
}

export async function getAllPendingQueues(): Promise<{
  food_logs: QueuedFoodLog[];
  water_logs: QueuedWaterLog[];
  weight_logs: QueuedWeightLog[];
  workouts: QueuedWorkout[];
}> {
  const db = await getLocalDb();
  const [food_logs, water_logs, weight_logs, workouts] = await Promise.all([
    db.getAll("queue_food_logs"),
    db.getAll("queue_water_logs"),
    db.getAll("queue_weight_logs"),
    db.getAll("queue_workouts"),
  ]);
  return { food_logs, water_logs, weight_logs, workouts };
}

export async function clearAllPendingQueues(): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction(
    ["queue_food_logs", "queue_water_logs", "queue_weight_logs", "queue_workouts"],
    "readwrite"
  );
  await Promise.all([
    tx.objectStore("queue_food_logs").clear(),
    tx.objectStore("queue_water_logs").clear(),
    tx.objectStore("queue_weight_logs").clear(),
    tx.objectStore("queue_workouts").clear(),
  ]);
  await tx.done;
}

export async function getPendingCount(): Promise<number> {
  const q = await getAllPendingQueues();
  return q.food_logs.length + q.water_logs.length + q.weight_logs.length + q.workouts.length;
}

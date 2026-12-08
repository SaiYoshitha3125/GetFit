import { useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SyncProvider } from "./context/SyncContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AppShell, type NavTab } from "./components/layout/AppShell";
import { PhotoMealModal } from "./components/food/PhotoMealModal";
import { QuickLogSheet } from "./components/food/QuickLogSheet";
import { LoadingSkeleton } from "./components/ui/Primitives";
import type { PlannedExercise } from "./lib/planners";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ExerciseLibraryPage } from "./pages/ExerciseLibraryPage";
import { FoodLogPage } from "./pages/FoodLogPage";
import { FormCheckPage } from "./pages/FormCheckPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { PlanPage } from "./pages/PlanPage";
import { ProfilePage } from "./pages/ProfilePage";
import { WorkoutPage } from "./pages/WorkoutPage";

function AuthenticatedApp() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [showFormCheck, setShowFormCheck] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [photoMealOpen, setPhotoMealOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [plannedSession, setPlannedSession] = useState<{
    title: string;
    exercises: PlannedExercise[];
  } | null>(null);

  if (loading) {
    return (
      <div className="max-w-lg mx-auto p-6">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!user.onboarding_completed) {
    return <OnboardingPage />;
  }

  const bumpRefresh = () => setRefreshSignal((n) => n + 1);

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setShowFormCheck(false);
          setActiveTab(tab);
        }}
        onQuickLogFood={() => setQuickLogOpen(true)}
      >
        {showFormCheck ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowFormCheck(false)}
              className="text-xs font-black text-richblack dark:text-pear underline cursor-pointer"
            >
              ← Back to Train
            </button>
            <FormCheckPage />
          </div>
        ) : (
          <>
            {activeTab === "dashboard" && (
              <DashboardPage
                refreshSignal={refreshSignal}
                onOpenQuickLog={() => setQuickLogOpen(true)}
                onOpenPhotoMeal={() => setPhotoMealOpen(true)}
                onOpenFoodLogs={() => setActiveTab("food")}
                onOpenPlan={() => setActiveTab("plan")}
                onLogged={bumpRefresh}
              />
            )}
            {activeTab === "food" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  className="text-xs font-black text-richblack dark:text-pear underline cursor-pointer"
                >
                  ← Back to Today
                </button>
                <FoodLogPage
                  refreshSignal={refreshSignal}
                  onOpenQuickLog={() => setQuickLogOpen(true)}
                  onOpenPhotoMeal={() => setPhotoMealOpen(true)}
                  onChanged={bumpRefresh}
                />
              </div>
            )}
            {activeTab === "plan" && (
              <PlanPage
                onStartPlannedWorkout={(title, exercises) => {
                  setPlannedSession({ title, exercises });
                  setActiveTab("workouts");
                }}
                onMealLogged={bumpRefresh}
              />
            )}
            {activeTab === "exercises" && <ExerciseLibraryPage />}
            {activeTab === "workouts" && (
              <WorkoutPage
                onOpenFormCheck={() => setShowFormCheck(true)}
                plannedSession={plannedSession}
                onClearPlannedSession={() => setPlannedSession(null)}
              />
            )}
            {activeTab === "profile" && <ProfilePage />}
          </>
        )}
      </AppShell>

      <QuickLogSheet
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        onLogged={bumpRefresh}
      />

      <PhotoMealModal
        open={photoMealOpen}
        onClose={() => setPhotoMealOpen(false)}
        onSaved={bumpRefresh}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SyncProvider>
        <AuthProvider>
          <AuthenticatedApp />
        </AuthProvider>
      </SyncProvider>
    </ThemeProvider>
  );
}

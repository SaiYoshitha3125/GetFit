import { useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SyncProvider } from "./context/SyncContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AppShell, type NavTab } from "./components/layout/AppShell";
import { QuickLogSheet } from "./components/food/QuickLogSheet";
import { LoadingSkeleton } from "./components/ui/Primitives";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ExerciseLibraryPage } from "./pages/ExerciseLibraryPage";
import { FoodLogPage } from "./pages/FoodLogPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { ProfilePage } from "./pages/ProfilePage";
import { WorkoutPage } from "./pages/WorkoutPage";

function AuthenticatedApp() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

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
        onSelectTab={setActiveTab}
        onQuickLogFood={() => setQuickLogOpen(true)}
      >
        {activeTab === "dashboard" && (
          <DashboardPage
            refreshSignal={refreshSignal}
            onOpenQuickLog={() => setQuickLogOpen(true)}
          />
        )}
        {activeTab === "food" && (
          <FoodLogPage
            refreshSignal={refreshSignal}
            onOpenQuickLog={() => setQuickLogOpen(true)}
            onChanged={bumpRefresh}
          />
        )}
        {activeTab === "exercises" && <ExerciseLibraryPage />}
        {activeTab === "workouts" && <WorkoutPage />}
        {activeTab === "profile" && <ProfilePage />}
      </AppShell>

      <QuickLogSheet
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        onLogged={bumpRefresh}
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

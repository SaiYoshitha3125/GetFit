import type { ReactNode } from "react";
import {
  BookOpen,
  CloudOff,
  Dumbbell,
  Home,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  User as UserIcon,
  Utensils,
} from "lucide-react";
import { useSync } from "../../context/SyncContext";
import { useTheme } from "../../context/ThemeContext";
import { isStandaloneLocalMode } from "../../lib/api";
import { DisclaimerBanner } from "../ui/Primitives";

export type NavTab = "dashboard" | "food" | "exercises" | "workouts" | "profile";

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onQuickLogFood: () => void;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  onQuickLogFood,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const { isOnline, pendingCount, syncing, syncNow } = useSync();

  const navItems: Array<{ id: NavTab; label: string; icon: ReactNode }> = [
    { id: "dashboard", label: "Today", icon: <Home className="w-5 h-5" /> },
    { id: "food", label: "Food", icon: <Utensils className="w-5 h-5" /> },
    { id: "exercises", label: "Library", icon: <BookOpen className="w-5 h-5" /> },
    { id: "workouts", label: "Train", icon: <Dumbbell className="w-5 h-5" /> },
    { id: "profile", label: "Profile", icon: <UserIcon className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 font-black text-sm">
              GF
            </span>
            <span className="font-extrabold tracking-tight text-lg">GetFit</span>
          </div>

          <div className="flex items-center gap-2">
            {isStandaloneLocalMode() ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                On-Device
              </span>
            ) : (
              (!isOnline || pendingCount > 0) && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={!isOnline || syncing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                  title={isOnline ? "Tap to sync queued offline logs" : "Offline mode active"}
                >
                  {isOnline ? (
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5" />
                  )}
                  {!isOnline ? "Offline" : `${pendingCount} pending`}
                </button>
              )
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-4 pb-28 space-y-4">
        {children}
        <DisclaimerBanner />
      </main>

      {/* One-Handed Quick Log Floating Action Button (Tap 1 of <= 3-tap food logging) */}
      <button
        type="button"
        onClick={onQuickLogFood}
        aria-label="Quick log food"
        className="fixed bottom-20 right-4 sm:right-[max(1rem,calc(50%-15rem))] z-40 inline-flex items-center gap-2 h-14 px-5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold shadow-lg shadow-emerald-500/25 active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-5 h-5 stroke-[2.5]" />
        <span>Log Food</span>
      </button>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur safe-bottom"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-xs font-medium transition cursor-pointer ${
                  active
                    ? "text-emerald-600 dark:text-emerald-400 font-bold"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

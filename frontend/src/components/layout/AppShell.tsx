import type { ReactNode } from "react";
import {
  BookOpen,
  CalendarRange,
  CloudOff,
  Dumbbell,
  Home,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  User as UserIcon,
} from "lucide-react";
import { useSync } from "../../context/SyncContext";
import { useTheme } from "../../context/ThemeContext";
import { isStandaloneLocalMode } from "../../lib/api";
import { DisclaimerBanner } from "../ui/Primitives";

export type NavTab = "dashboard" | "plan" | "exercises" | "workouts" | "profile" | "food";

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
    { id: "plan", label: "Plan", icon: <CalendarRange className="w-5 h-5" /> },
    { id: "exercises", label: "Muscles", icon: <BookOpen className="w-5 h-5" /> },
    { id: "workouts", label: "Train", icon: <Dumbbell className="w-5 h-5" /> },
    { id: "profile", label: "Profile", icon: <UserIcon className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-ceiling dark:bg-richblack text-richblack dark:text-ceiling">
      {/* Compact Athletic Top Bar */}
      <header className="sticky top-0 z-30 border-b border-celeste dark:border-laurel/20 bg-ceiling/90 dark:bg-richblack/90 backdrop-blur">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-pear text-richblack font-black text-sm tracking-tighter shadow-xs">
              GF
            </span>
            <span className="font-black tracking-tight text-lg">GetFit</span>
          </div>

          <div className="flex items-center gap-2">
            {isStandaloneLocalMode() ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-pear/25 text-richblack dark:text-pear border border-pear/40">
                <span className="w-1.5 h-1.5 rounded-full bg-richblack dark:bg-pear" />
                On-Device
              </span>
            ) : (
              (!isOnline || pendingCount > 0) && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={!isOnline || syncing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold bg-pear/20 text-richblack dark:text-pear border border-pear/40 cursor-pointer"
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
              className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-ceiling-card dark:bg-richcard border border-celeste dark:border-laurel/20 text-richblack dark:text-ceiling cursor-pointer"
            >
              {theme === "dark" ? <Sun className="w-5 h-5 text-pear" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-4 pb-28 space-y-4">
        {children}
        <DisclaimerBanner />
      </main>

      {/* One-Handed Quick Log Floating Action Button */}
      <button
        type="button"
        onClick={onQuickLogFood}
        aria-label="Quick log food"
        className="fixed bottom-20 right-4 sm:right-[max(1rem,calc(50%-15rem))] z-40 inline-flex items-center gap-2 h-14 px-5 rounded-full bg-pear hover:brightness-95 text-richblack font-black shadow-lg shadow-richblack/25 dark:shadow-pear/20 active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-5 h-5 stroke-[2.75]" />
        <span>Log Food</span>
      </button>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-celeste dark:border-laurel/20 bg-ceiling-card/95 dark:bg-richblack/95 backdrop-blur safe-bottom"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5">
          {navItems.map((item) => {
            const active =
              activeTab === item.id || (item.id === "dashboard" && activeTab === "food");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-[58px] text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? "text-richblack dark:text-pear"
                    : "text-laurel"
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full transition ${
                    active ? "bg-pear text-richblack" : ""
                  }`}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

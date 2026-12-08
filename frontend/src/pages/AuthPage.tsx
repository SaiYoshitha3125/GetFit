import { useState, type FormEvent } from "react";
import { Capacitor } from "@capacitor/core";
import { Dumbbell, Moon, Server, Smartphone, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getApiBaseUrl, setApiBaseUrlOverride } from "../lib/api";
import { Button, Card, DisclaimerBanner, ErrorBanner } from "../components/ui/Primitives";

export function AuthPage() {
  const { login, register, startOffline } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const isNative = Capacitor.isNativePlatform();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(email.trim(), password, name.trim());
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-md w-full mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950">
              <Dumbbell className="w-6 h-6" />
            </span>
            <div>
              <h1 className="text-2xl font-black tracking-tight">GetFit</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hit your daily protein. Master your lifts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>

        <Card className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition cursor-pointer ${
                mode === "register"
                  ? "bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition cursor-pointer ${
                mode === "login"
                  ? "bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Sign In
            </button>
          </div>

          {error && <ErrorBanner message={error} />}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && (
              <div>
                <label className="block text-sm font-medium mb-1">First Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <Button type="submit" fullWidth disabled={submitting}>
              {submitting
                ? "Please wait..."
                : mode === "register"
                ? "Start Onboarding"
                : "Sign In to GetFit"}
            </Button>
          </form>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              disabled={submitting}
              onClick={() => void startOffline(name.trim() || "Athlete")}
            >
              <Smartphone className="w-4 h-4 text-emerald-500" />
              Continue Offline (No Network Needed)
            </Button>

            {isNative && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowServerConfig((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  Cloud Server (Optional): {apiUrl || "Off · Running 100% On-Device"}
                </button>
                {showServerConfig && (
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={apiUrl}
                      onChange={(e) => setApiUrl(e.target.value)}
                      placeholder="Leave blank for offline mode"
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setApiBaseUrlOverride(apiUrl);
                        setShowServerConfig(false);
                      }}
                    >
                      Save
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>

        <DisclaimerBanner />
      </div>
    </div>
  );
}

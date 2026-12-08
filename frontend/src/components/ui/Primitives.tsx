import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, Info, RefreshCw } from "lucide-react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  fullWidth = false,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-2xl font-bold text-sm tracking-tight transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer";
  const variants = {
    primary: "bg-pear hover:brightness-95 text-richblack shadow-sm shadow-pear/20",
    secondary:
      "bg-celeste/70 hover:bg-celeste text-richblack dark:bg-richcard-elevated dark:hover:bg-laurel/25 dark:text-ceiling border border-celeste dark:border-laurel/20",
    ghost:
      "bg-transparent hover:bg-celeste/50 dark:hover:bg-richcard-elevated text-richblack dark:text-ceiling",
    danger: "bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400",
  };
  return (
    <button
      className={`${base} ${variants[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-3xl border border-celeste dark:border-laurel/20 bg-ceiling-card dark:bg-richcard p-4 shadow-xs ${className}`}
    >
      {children}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-20 rounded-3xl bg-celeste/70 dark:bg-richcard-elevated" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 rounded-3xl border border-dashed border-laurel/50 bg-ceiling-card/60 dark:bg-richcard/50">
      {icon && <div className="mb-3 text-laurel">{icon}</div>}
      <h3 className="text-base font-extrabold text-richblack dark:text-ceiling">{title}</h3>
      <p className="mt-1 text-sm text-laurel max-w-xs">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-300"
    >
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function DisclaimerBanner() {
  return (
    <div className="flex items-start gap-2 rounded-2xl bg-celeste/45 dark:bg-richcard border border-celeste dark:border-laurel/20 px-3.5 py-2.5 text-xs text-richblack/75 dark:text-laurel">
      <Info className="w-4 h-4 shrink-0 mt-0.5 text-richblack dark:text-pear" />
      <span>
        <strong>General Information Only:</strong> Nutrition targets, diet plans, and training
        guidance in GetFit are general fitness information, not medical advice.
      </span>
    </div>
  );
}

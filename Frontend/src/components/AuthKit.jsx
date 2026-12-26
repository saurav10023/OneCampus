import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, RefreshCw, WifiOff } from "lucide-react";
import BrandLogo from "./BrandLogo";
import { cx } from "./Ui";

export const FadeIn = ({ delay = 0, className, children }) => (
  <div className={cx("oc-fade-up", className)} style={{ animationDelay: `${delay}ms` }}>
    {children}
  </div>
);

export const useShake = () => {
  const [shaking, setShaking] = useState(false);
  const timer = useRef(null);
  const shake = useCallback(() => {
    setShaking(false);
    requestAnimationFrame(() => {
      setShaking(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShaking(false), 420);
    });
  }, []);
  return { shaking, shake };
};

export const useSubmitElapsed = (startedAt) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
};

export const AuthTabs = ({ current }) => (
  <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-1.5 mb-5">
    <Link
      to="/login"
      className={cx(
        "h-10 rounded-xl flex items-center justify-center text-[13.5px] font-semibold transition-all",
        current === "login"
          ? "bg-[color:var(--surface)] text-[color:var(--ink)] sh-card border border-[color:var(--line)]"
          : "text-[color:var(--muted)] hover:text-[color:var(--ink)]"
      )}
    >
      Log in
    </Link>
    <Link
      to="/register"
      className={cx(
        "h-10 rounded-xl flex items-center justify-center text-[13.5px] font-semibold transition-all",
        current === "register"
          ? "bg-[color:var(--surface)] text-[color:var(--ink)] sh-card border border-[color:var(--line)]"
          : "text-[color:var(--muted)] hover:text-[color:var(--ink)]"
      )}
    >
      Create account
    </Link>
  </div>
);

export const AuthHero = ({ title, subtitle }) => (
  <div className="mb-5">
    <div className="inline-flex items-center gap-2.5 mb-3">
      <BrandLogo className="w-10 h-10 rounded-2xl" />
      <span className="text-[18px] font-bold tracking-tight text-[color:var(--ink)]">BitAttend</span>
    </div>
    <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-[color:var(--ink)] leading-tight">{title}</h1>
    {subtitle && <p className="text-[14px] text-[color:var(--muted)] mt-1 leading-relaxed">{subtitle}</p>}
  </div>
);

export const AuthInput = ({ label, icon: Icon, hint, rightSlot, className, ...props }) => (
  <label className="block min-w-0">
    {label && <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">{label}</span>}
    <div className="relative flex items-center">
      {Icon && (
        <Icon className="w-4 h-4 text-[color:var(--muted)] absolute left-3.5 pointer-events-none" aria-hidden="true" />
      )}
      <input
        {...props}
        className={cx(
          "w-full h-11 rounded-xl bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.06)] border border-[color:var(--line)] text-[15px] sm:text-[14px] text-[color:var(--ink)] placeholder:text-[color:var(--faint)] transition-colors",
          "hover:border-[color:var(--line-strong)] focus:outline-none focus:bg-[color:var(--surface)] dark:focus:bg-[rgba(255,255,255,0.09)] focus:border-[color:var(--ring)] focus:ring-2 focus:ring-[color:var(--accent-tint)] disabled:opacity-60",
          Icon ? "pl-10" : "pl-3.5",
          rightSlot ? "pr-11" : "pr-3.5",
          className
        )}
      />
      {rightSlot && <div className="absolute right-2 flex items-center">{rightSlot}</div>}
    </div>
    {hint && <span className="block text-[12px] text-[color:var(--muted)] mt-1">{hint}</span>}
  </label>
);

export const AuthServerStatus = ({ status, isWarming, showReadyBanner, elapsedSec, onRetry }) => {
  if (isWarming && elapsedSec >= 2) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-4 rounded-xl bg-[color:var(--warn-bg)] border border-[color:var(--warn-line)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-[12.5px]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[color:var(--warn-solid)] animate-pulse shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold text-[color:var(--warn-ink)] truncate">Connecting to BitAttend...</p>
            <p className="text-[11.5px] text-[color:var(--warn-fg)] opacity-90">
              Starting up your workspace (~20–40s on first visit).
            </p>
          </div>
        </div>
        <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[color:var(--warn-fg)] tabular-nums">
          {elapsedSec}s
        </span>
      </div>
    );
  }

  if (showReadyBanner) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-4 rounded-xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] px-3.5 py-2 flex items-center gap-2 text-[12.5px] font-semibold text-[color:var(--ok-ink)]"
      >
        <CheckCircle2 className="w-4 h-4 text-[color:var(--ok-icon)] shrink-0" aria-hidden="true" />
        <span>Connected and ready</span>
      </div>
    );
  }

  if (status === "unreachable") {
    return (
      <div
        role="status"
        className="mb-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-[12.5px]"
      >
        <div className="flex items-center gap-2 min-w-0 text-[color:var(--muted)]">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Taking longer than usual to connect.</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold text-[color:var(--accent-soft)] hover:underline"
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    );
  }

  return null;
};

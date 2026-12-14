import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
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

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export const cx = (...a) => a.filter(Boolean).join(" ");

export const card =
  "min-w-0 rounded-[22px] bg-[color:var(--surface)] border border-[color:var(--line)] sh-card dark:backdrop-blur-xl";

const FOCUS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const inputCls =
  "w-full h-11 px-3.5 rounded-xl bg-[color:var(--inset)] dark:bg-[#131926] border border-[color:var(--line)] " +
  "text-[16px] sm:text-[14px] min-w-0 text-[color:var(--ink)] placeholder:text-[color:var(--faint)] transition-colors " +
  "hover:border-[color:var(--line-strong)] focus:outline-none focus:bg-[color:var(--surface)] dark:focus:bg-[#182030] focus:border-[color:var(--ring)] focus:ring-2 focus:ring-[color:var(--accent-tint)] disabled:opacity-60 disabled:bg-[color:var(--inset)] " +
  "aria-[invalid=true]:border-[color:var(--bad-line)] aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-rose-400/20";

export const Card = ({ className, children, ...rest }) => (
  <div className={cx(card, className)} {...rest}>
    {children}
  </div>
);

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 " +
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1 disabled:opacity-55 disabled:cursor-not-allowed active:scale-[0.98]";

const variants = {
  primary:
    "text-white bg-[color:var(--accent)] border border-[color:var(--accent)] hover:bg-[color:var(--accent-hover)] hover:border-[color:var(--accent-hover)] shadow-sm",
  glass:
    "text-[color:var(--ink)] bg-[color:var(--surface)] dark:bg-[rgba(255,255,255,0.07)] backdrop-blur-md border border-[color:var(--line)] hover:bg-[color:var(--hover)] hover:border-[color:var(--line-strong)]",
  danger:
    "text-white bg-[color:var(--bad-btn)] border border-[color:var(--bad-btn)] hover:brightness-95 shadow-sm",
  ghost:
    "text-[color:var(--body)] hover:text-[color:var(--ink)] hover:bg-[color:var(--inset)]",
};

const sizes = { sm: "h-9 px-3.5 text-[13px]", md: "h-11 px-5 text-[14px]" };

export const Button = ({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  type = "button",
  children,
  className,
  ...rest
}) => (
  <button
    type={type}
    className={cx(btnBase, variants[variant] || variants.primary, sizes[size] || sizes.md, className)}
    {...rest}
    disabled={Boolean(loading || disabled)}
    aria-busy={loading || undefined}
  >
    {loading && <Spinner className="w-4 h-4" />}
    {children}
  </button>
);

export const Spinner = ({ className = "w-6 h-6" }) => (
  <span
    aria-hidden="true"
    className={cx("inline-block rounded-full border-2 border-current/25 border-t-current animate-spin", className)}
  />
);

export const Field = ({ label, hint, error, as: Tag = "input", className, children, ...props }) => (
  <label className="block min-w-0">
    {label && <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">{label}</span>}
    <Tag {...props} aria-invalid={error ? true : undefined} className={cx(inputCls, className)}>
      {children}
    </Tag>
    {error ? (
      <span className="block text-[12.5px] text-[color:var(--bad-fg)] mt-1">{error}</span>
    ) : (
      hint && <span className="block text-[12.5px] text-[color:var(--muted)] mt-1">{hint}</span>
    )}
  </label>
);

const alertStyles = {
  error: "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]",
  success: "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-ink)]",
  warning: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-ink)]",
  info: "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--brand-fg)]",
};

export const Alert = ({ type = "info", children, className }) =>
  children ? (
    <div
      className={cx("rounded-xl border px-4 py-3 text-[13.5px] leading-snug", alertStyles[type] || alertStyles.info, className)}
      role={type === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  ) : null;

export const Warnings = ({ data }) => {
  const list = Array.isArray(data?.warnings) ? data.warnings : [];
  if (!list.length) return null;
  return (
    <Alert type="warning" className="space-y-1">
      {list.map((w, i) => (
        <p key={i}>{typeof w === "string" ? w : w.message || JSON.stringify(w)}</p>
      ))}
    </Alert>
  );
};

export const Badge = ({ tone = "neutral", children, className }) => {
  const tones = {
    neutral: "bg-[color:var(--inset)] text-[color:var(--body)] border-[color:var(--line)]",
    brand: "bg-[color:var(--brand-bg)] text-[color:var(--brand-fg)] border-[color:var(--brand-line)]",
    green: "bg-[color:var(--ok-bg)] text-[color:var(--ok-fg)] border-[color:var(--ok-line)]",
    amber: "bg-[color:var(--warn-bg)] text-[color:var(--warn-fg)] border-[color:var(--warn-line)]",
    red: "bg-[color:var(--bad-bg)] text-[color:var(--bad-fg)] border-[color:var(--bad-line)]",
    info: "bg-[color:var(--info-bg)] text-[color:var(--info-fg)] border-[color:var(--info-line)]",
    violet: "bg-[color:var(--violet-bg)] text-[color:var(--violet-fg)] border-[color:var(--violet-line)]",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold", tones[tone] || tones.neutral, className)}>
      {children}
    </span>
  );
};

export const PageHeader = ({ title, subtitle, status, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 mb-6 sm:mb-8 min-w-0">
    <div className="min-w-0 flex-1 basis-52">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[color:var(--ink)] leading-tight break-words">{title}</h1>
        {status}
      </div>
      {subtitle && <p className="text-[14.5px] text-[color:var(--muted)] mt-1.5 max-w-xl break-words">{subtitle}</p>}
    </div>
    {action && <div className="max-w-full shrink-0">{action}</div>}
  </div>
);

export const EmptyState = ({ icon: Icon, title, text, action }) => (
  <Card className="p-8 sm:p-10 text-center">
    {Icon && (
      <span className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] flex items-center justify-center">
        <Icon className="w-6 h-6" aria-hidden="true" />
      </span>
    )}
    <h3 className="text-[17px] font-semibold text-[color:var(--ink)]">{title}</h3>
    {text && <p className="text-[14px] leading-relaxed text-[color:var(--muted)] mt-1.5 max-w-md mx-auto">{text}</p>}
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </Card>
);

export const Modal = ({ open, onClose, title, children, footer, size = "lg" }) => {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e) => {
      if (e.key === "Escape") closeRef.current?.();
    };
    document.addEventListener("keydown", onKey);

    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-[color:var(--overlay)] backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          "relative w-full flex flex-col max-h-[92dvh] sm:max-h-[90vh] rounded-t-[26px] rounded-b-none sm:rounded-[26px] bg-[color:var(--surface)] dark:bg-[#0D111A] border border-[color:var(--line)] dark:border-white/15 sh-pop focus:outline-none",
          size === "xl" ? "sm:max-w-2xl" : size === "2xl" ? "sm:max-w-4xl" : "sm:max-w-lg"
        )}
      >
        <span aria-hidden="true" className="sm:hidden mx-auto mt-2.5 block h-1 w-10 rounded-full bg-[color:var(--grabber)]" />
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-3 sm:pt-5 pb-3 shrink-0 border-b border-[color:var(--line-soft)]">
          <h2 id={titleId} className="text-[18px] font-bold text-[color:var(--ink)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={cx("w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--inset)] hover:text-[color:var(--ink)] transition-colors", FOCUS)}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-[color:var(--line-soft)] bg-[color:var(--surface)] dark:bg-[#0D111A] px-5 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-[26px]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export const PageSpinner = ({ message = "Loading...", subtext = "Just a moment", compact = false }) => (
  <div
    role="status"
    aria-live="polite"
    aria-busy="true"
    className={cx("w-full flex items-center justify-center px-4", compact ? "min-h-[36vh]" : "min-h-[calc(100vh-var(--nav-h,64px))]")}
  >
    <div className="inline-flex flex-col items-center gap-3.5 rounded-[22px] bg-[color:var(--surface)] border border-[color:var(--line)] sh-card px-7 py-6 text-center max-w-xs w-full">
      <span
        aria-hidden="true"
        className="w-9 h-9 rounded-full border-[3px] border-[color:var(--brand-line)] border-t-[color:var(--accent-soft)] animate-spin motion-reduce:animate-none"
      />
      <div className="space-y-1">
        <p className="text-[14.5px] font-semibold text-[color:var(--ink)] leading-snug">{message}</p>
        {subtext && <p className="text-[12.5px] text-[color:var(--muted)]">{subtext}</p>}
      </div>
    </div>
  </div>
);

export const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "-";

export const ProgressBar = ({ value = 0, target }) => {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const ok = target == null || v >= Number(target);
  return (
    <div
      className="relative h-2 rounded-full bg-[color:var(--track)]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
    >
      <div
        className={cx("h-full rounded-full transition-all duration-700 motion-reduce:transition-none", ok ? "bg-[color:var(--ok-solid)]" : "bg-[color:var(--warn-solid)]")}
        style={{ width: `${v}%` }}
      />
      {target != null && (
        <span aria-hidden="true" className="absolute -top-[3px] -bottom-[3px] w-0.5 rounded bg-[color:var(--tick-strong)]" style={{ left: `${Math.min(100, Number(target))}%` }} />
      )}
    </div>
  );
};

const isPrim = (v) => ["string", "number", "boolean"].includes(typeof v);
const prettyKey = (k) => k.replace(/([A-Z])/g, " $1").replace(/[_.]/g, " ").replace(/^./, (c) => c.toUpperCase());
const showVal = (v) => (typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));
const itemLabel = (it) => it?.name || it?.title || it?.label || it?.subjectName || it?.code;
const MAX_CHIPS = 12;

export const Summary = ({ data }) => {
  if (!data || typeof data !== "object") return null;
  const rows = [];
  Object.entries(data).forEach(([k, v]) => {
    if (k.startsWith("_") || k === "__v" || k === "warnings") return;
    if (isPrim(v)) rows.push({ k: prettyKey(k), v: showVal(v) });
    else if (Array.isArray(v)) {
      const labels = v.map(itemLabel).filter(Boolean);
      rows.push({ k: prettyKey(k), v: `${v.length}`, chips: labels.slice(0, MAX_CHIPS), more: Math.max(0, labels.length - MAX_CHIPS) });
    } else if (v && typeof v === "object") {
      Object.entries(v).forEach(([ck, cv]) => {
        if (isPrim(cv) && !ck.startsWith("_")) rows.push({ k: `${prettyKey(k)} - ${prettyKey(ck)}`, v: showVal(cv) });
      });
    }
  });
  if (!rows.length) return null;
  return (
    <dl className="grid sm:grid-cols-2 gap-2">
      {rows.map((r, i) => (
        <div key={i} className="rounded-xl bg-[color:var(--inset)] px-3.5 py-2.5 border border-[color:var(--line-soft)]">
          <dt className="text-[12px] text-[color:var(--muted)]">{r.k}</dt>
          <dd className="text-[14.5px] font-semibold text-[color:var(--ink)] mt-0.5 break-words">{r.v}</dd>
          {r.chips?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {r.chips.map((c, i2) => (
                <Badge key={i2}>{c}</Badge>
              ))}
              {r.more > 0 && <Badge tone="brand">+{r.more} more</Badge>}
            </div>
          )}
        </div>
      ))}
    </dl>
  );
};

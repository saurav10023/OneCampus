import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Modal, cx } from "./Ui";
import { semesterProgress } from "../lib/dateui";

if (typeof document !== "undefined") {
  let el = document.getElementById("oc-ux-styles");
  if (!el) {
    el = document.createElement("style");
    el.id = "oc-ux-styles";
    document.head.appendChild(el);
  }
  el.textContent = `
    @keyframes oc-fade-up { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    .oc-fade-up { animation: oc-fade-up .38s cubic-bezier(.32,.72,0,1) both; }
    @keyframes oc-shimmer { 100% { transform: translateX(100%); } }
    .oc-skel { position: relative; overflow: hidden; background: var(--inset); }
    .oc-skel::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%);
      background: linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent); animation: oc-shimmer 1.4s infinite; }
    :root.dark .oc-skel::after {
      background: linear-gradient(90deg, transparent, rgba(255,255,255,.08), transparent); }
    .oc-noscroll::-webkit-scrollbar { display: none; } .oc-noscroll { scrollbar-width: none; }
    @media (prefers-reduced-motion: reduce) { .oc-fade-up { animation: none; } .oc-skel::after { animation: none; } }
  `;
}

export const FadeIn = ({ delay = 0, className, children }) => (
  <div className={cx("oc-fade-up", className)} style={{ animationDelay: `${delay}ms` }}>
    {children}
  </div>
);

export const Skeleton = ({ className }) => <div className={cx("oc-skel rounded-xl", className)} aria-hidden="true" />;

export const SkeletonCards = ({ count = 4, cols = "md:grid-cols-2", height = "h-44" }) => (
  <div className={cx("grid gap-4", cols)} role="status" aria-busy="true" aria-label="Loading">
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} className={cx("rounded-[22px] border border-[color:var(--line)]", height)} />
    ))}
  </div>
);

export const SkeletonList = ({ count = 4, height = "h-[84px]" }) => (
  <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading">
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} className={cx("rounded-[22px] border border-[color:var(--line)]", height)} />
    ))}
  </div>
);

export const Tabs = ({ items, value, onChange, size = "md", className, label = "Sections" }) => (
  <div
    role="tablist"
    aria-label={label}
    className={cx(
      "oc-noscroll flex gap-1 rounded-2xl bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.05)] border border-[color:var(--line)] overflow-x-auto max-w-full",
      size === "sm" ? "p-1" : "p-1.5",
      className
    )}
  >
    {items.map(({ key, label: itemLabel, icon: Icon, count }) => {
      const on = value === key;
      return (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={on}
          onClick={() => onChange(key)}
          className={cx(
            "flex items-center gap-2 rounded-xl font-semibold whitespace-nowrap transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
            size === "sm" ? "h-8 px-3.5 text-[12.5px]" : "h-10 px-4 text-[13.5px]",
            on
              ? "text-white bg-[color:var(--accent)] shadow-sm dark:bg-[#F4F4F5] dark:text-[#111113]"
              : "text-[color:var(--body)] hover:bg-[color:var(--surface)] hover:text-[color:var(--ink)]"
          )}
        >
          {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
          {itemLabel}
          {count != null && (
            <span
              className={cx(
                "min-w-[20px] h-5 px-1.5 rounded-full text-[11px] leading-5 text-center tabular-nums",
                on ? "bg-white/25 dark:bg-black/15" : "bg-[color:var(--line)] text-[color:var(--muted)]"
              )}
            >
              {count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export const ConfirmDialog = ({ open, title, children, confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "danger", busy, onConfirm, onClose }) => (
  <Modal open={open} onClose={() => !busy && onClose()} title={title}>
    <div className="space-y-5">
      <div className="text-[14px] leading-relaxed text-[color:var(--body)]">{children}</div>
      <div className="flex flex-wrap gap-3">
        <Button variant={tone} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        <Button variant="glass" disabled={busy} onClick={onClose}>{cancelLabel}</Button>
      </div>
    </div>
  </Modal>
);

export const useFlash = (ms = 4000) => {
  const [msg, setMsg] = useState("");
  const timer = useRef(null);
  const flash = useCallback(
    (text) => {
      setMsg(text);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setMsg(""), ms);
    },
    [ms]
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return [msg, flash];
};

export const Flash = ({ message }) =>
  message ? (
    <div role="status" className="oc-fade-up flex items-center gap-2.5 rounded-xl border border-[color:var(--ok-line)] bg-[color:var(--ok-bg)] text-[color:var(--ok-ink)] px-4 py-3 text-[13.5px] font-medium">
      <CheckCircle2 className="w-4 h-4 shrink-0 text-[color:var(--ok-icon)]" aria-hidden="true" />
      {message}
    </div>
  ) : null;

export const SemesterBar = ({ start, end, dark = false }) => {
  const p = semesterProgress(start, end);
  if (p.state === "unknown") return null;
  return (
    <div>
      <div
        className={cx("h-2 rounded-full overflow-hidden", dark ? "bg-white/20" : "bg-[color:var(--track)]")}
        role="progressbar"
        aria-label="Semester progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(p.pct)}
      >
        <div
          className={cx("h-full rounded-full transition-all duration-700 motion-reduce:transition-none", dark ? "bg-white" : "bg-[color:var(--accent)]")}
          style={{ width: `${p.pct}%` }}
        />
      </div>
      <p className={cx("text-[12.5px] mt-1.5", dark ? "text-white/80" : "text-[color:var(--muted)]")}>{p.label}</p>
    </div>
  );
};

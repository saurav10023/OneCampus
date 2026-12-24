import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarClock, Check, CheckCircle2, ChevronDown, Info, Minus, Plus, TrendingDown, TrendingUp, XCircle } from "lucide-react";
import { Badge, Card, ProgressBar, cx } from "./Ui";
import {
  STATUS_META,
  afterAttend,
  afterSkip,
  needToAttend,
  pctOf,
  plural,
  round1,
  semesterPlan,
  skipBudget,
  statusOf,
  toneBox,
  toneDot,
  toneText,
} from "../lib/attendance";

const MAX = 10;
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const fmtPct = (n) => (n == null ? "-" : `${round1(n)}%`);
const clamp = (v) => Math.max(0, Math.min(100, v));

// Inset tile: grey block, no border.
const Stat = ({ label, value, hint, tone = "ink", loading }) => (
  <div className="rounded-xl bg-[color:var(--inset)] px-3 py-2.5 min-w-0">
    <p className="text-[12px] leading-snug text-[color:var(--muted)]">{label}</p>
    <div className={cx("text-[20px] font-semibold leading-tight mt-0.5 tabular-nums", toneText[tone])}>
      {loading ? (
        <span className="inline-block h-5 w-10 rounded-lg bg-[color:var(--line-soft)] animate-pulse align-middle motion-reduce:animate-none" />
      ) : (
        value
      )}
    </div>
    {hint && <p className="text-[11.5px] leading-snug text-[color:var(--muted)]">{hint}</p>}
  </div>
);

// Collapsible subject menu. Opens in the page flow, so nothing gets clipped on small screens.
const SubjectSelect = ({ options, current, target, onSelect }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const listId = useId();

  const toneFor = (o) => STATUS_META[statusOf(o.pct, Number(o.target ?? target ?? 75))].tone;
  const isOn = (o) => String(o.id) === String(current.id);

  useEffect(() => {
    if (!open) return undefined;
    rootRef.current?.querySelector('[data-option][aria-pressed="true"]')?.focus();
    const onOutside = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (!open) return setOpen(true);
    const items = Array.from(rootRef.current.querySelectorAll("[data-option]"));
    const i = items.indexOf(document.activeElement);
    const step = e.key === "ArrowDown" ? 1 : -1;
    items[(i + step + items.length) % items.length]?.focus();
  };

  const dot = (o) => (
    <span
      className={cx("w-2.5 h-2.5 rounded-full shrink-0", !o.color && toneDot[toneFor(o)])}
      style={o.color ? { background: o.color } : undefined}
      aria-hidden="true"
    />
  );

  return (
    <div ref={rootRef} onKeyDown={onKeyDown} className="min-w-0">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={cx(
          "w-full min-h-12 flex items-center gap-2.5 rounded-xl border bg-[color:var(--surface)] px-3.5 py-2 text-left transition-colors hover:bg-[color:var(--inset)] motion-reduce:transition-none",
          open ? "border-[color:var(--accent)]" : "border-[color:var(--line)]",
          FOCUS
        )}
      >
        {dot(current)}
        <span className="min-w-0 flex-1">
          <span className="block text-[11.5px] leading-tight text-[color:var(--muted)]">Subject</span>
          <span className="block truncate text-[14.5px] font-semibold text-[color:var(--ink)]">{current.name}</span>
        </span>
        <span className={cx("shrink-0 text-[14px] font-semibold tabular-nums", toneText[toneFor(current)])}>
          {current.pct == null ? "-" : `${Math.round(current.pct)}%`}
        </span>
        <ChevronDown className={cx("w-4 h-4 shrink-0 text-[color:var(--muted)] transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
      </button>

      <div id={listId} hidden={!open} className="mt-1.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)]">
        <ul className="grid grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-3 gap-1 max-h-72 overflow-y-auto overscroll-contain p-1.5" aria-label="Subjects">
          {options.map((o) => {
            const on = isOn(o);
            return (
              <li key={o.id || "all"} className="min-w-0">
                <button
                  type="button"
                  data-option
                  aria-pressed={on}
                  onClick={() => {
                    onSelect(o.id);
                    close();
                  }}
                  className={cx(
                    "w-full min-h-11 flex items-center gap-2.5 rounded-lg px-3 text-left text-[13.5px] transition-colors motion-reduce:transition-none",
                    FOCUS,
                    on ? "bg-[color:var(--accent)] text-white font-semibold" : "text-[color:var(--body)] hover:bg-[color:var(--inset)]"
                  )}
                >
                  {dot(o)}
                  <span className="min-w-0 flex-1 truncate">{o.name}</span>
                  <span className={cx("shrink-0 tabular-nums", on ? "text-white" : toneText[toneFor(o)])}>
                    {o.pct == null ? "-" : `${Math.round(o.pct)}%`}
                  </span>
                  <Check className={cx("w-4 h-4 shrink-0", !on && "invisible")} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

// Where you are now, where the target sits, and the range you can still finish in.
const Outlook = ({ plan, now, t }) => {
  const low = Math.min(plan.worst, t, now ?? 100);
  const lo = Math.max(0, Math.floor((low - 8) / 10) * 10);
  const pos = (v) => clamp(((v - lo) / (100 - lo)) * 100);
  const from = pos(plan.worst);
  const to = pos(plan.best);

  return (
    <div>
      <div
        role="img"
        aria-label={`You can finish anywhere from ${fmtPct(plan.worst)} to ${fmtPct(plan.best)}. Your target is ${t}%.`}
        className="relative h-3 rounded-full bg-[color:var(--track)] mt-3"
      >
        <div className="absolute inset-y-0 rounded-full bg-[color:var(--accent)]" style={{ left: `${from}%`, width: `${Math.max(1.5, to - from)}%` }} />
        <div className="absolute -top-1.5 -bottom-1.5 w-0.5 rounded bg-[color:var(--tick-strong)]" style={{ left: `${pos(t)}%` }} />
        {now != null && (
          <div
            className="absolute top-1/2 w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--surface)] border-[3px] border-[color:var(--ink)]"
            style={{ left: `${pos(now)}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[11.5px] text-[color:var(--muted)] mt-1.5 tabular-nums">
        <span>{lo}%</span>
        <span>100%</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[12px] text-[color:var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full bg-[color:var(--surface)] border-[3px] border-[color:var(--ink)]" />You now
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-0.5 h-3 rounded bg-[color:var(--tick-strong)]" />Target
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-4 h-2 rounded-full bg-[color:var(--accent)]" />Where you can finish
        </span>
      </div>
    </div>
  );
};

// The headline answer to "can I skip?"
const buildVerdict = ({ hasData, now, t, known, left, plan, budget, need, a, h }) => {
  if (!hasData) {
    return {
      tone: "neutral",
      icon: Info,
      title: "Nothing to predict yet",
      text: "Once some classes are marked (or you match your college record), this will tell you how many you can safely skip.",
    };
  }

  if (known && left === 0) {
    const met = now >= t;
    return {
      tone: met ? "green" : "red",
      icon: met ? CheckCircle2 : XCircle,
      title: met ? "No classes left, and you met your target" : "No classes left, and you finished below target",
      text: `You finish at ${fmtPct(now)} against a ${t}% target.`,
    };
  }

  if (plan) {
    if (!plan.canReach) {
      return {
        tone: "red",
        icon: XCircle,
        title: "The target can't be reached this semester",
        text: `Even if you attend all ${plural(left, "remaining class")}, you finish at ${fmtPct(plan.best)}, below ${t}%. Lower the target in your setup settings if that is expected.`,
      };
    }
    if (now >= t) {
      if (plan.canSkip > 0) {
        return {
          tone: "green",
          icon: CheckCircle2,
          title: `You can skip ${plural(plan.canSkip, "class")} of the ${left} left`,
          text: `Attend at least ${plan.mustAttend} of them and you finish at ${t}% or above.`,
        };
      }
      return {
        tone: "amber",
        icon: AlertTriangle,
        title: "No room to skip",
        text: `You are at ${fmtPct(now)}, but you need all ${plural(left, "remaining class")} to finish at ${t}%.`,
      };
    }
    return {
      tone: "red",
      icon: AlertTriangle,
      title: `Attend at least ${plan.mustAttend} of the ${plural(left, "class")} left`,
      text: `You are ${round1(t - now)} points below your ${t}% target. ${
        plan.canSkip > 0 ? `You can still skip ${plural(plan.canSkip, "class")} along the way.` : "Every remaining class counts."
      }`,
    };
  }

  // Fallback when the number of remaining classes is not known.
  if (now >= t) {
    if (budget === Infinity) return { tone: "green", icon: CheckCircle2, title: "No limit", text: "Your target is 0%, so skipping never puts you below it." };
    if (budget > 0) {
      return {
        tone: "green",
        icon: CheckCircle2,
        title: `You can skip up to ${plural(budget, "class")}`,
        text: `You would still be at or above ${t}%. Skipping ${budget + 1} would take you to ${fmtPct(afterSkip(a, h, budget + 1))}.`,
      };
    }
    return {
      tone: "amber",
      icon: AlertTriangle,
      title: "Right at your target, so don't skip",
      text: `You are at ${fmtPct(now)}. Skipping even one class would take you below ${t}%.`,
    };
  }
  if (Number.isFinite(need)) {
    return {
      tone: "red",
      icon: AlertTriangle,
      title: `Attend the next ${plural(need, "class")} in a row`,
      text: `You are ${round1(t - now)} points below your ${t}% target. Attending ${need} in a row brings you back to ${t}%.`,
    };
  }
  return {
    tone: "red",
    icon: XCircle,
    title: "The target can't be reached again",
    text: "A 100% target is impossible once a class has been missed. Lower the target in your setup settings to get a useful prediction.",
  };
};

// Plain-language "what if" tool for skipping or attending the next few classes.
//   rows:            subject rows from readRow(), each with `left` (class units still to happen, or null)
//   overall:         { held, attended, pct, left } across all subjects
//   target:          the setup's target percentage
//   selectedId:      "" = all subjects, otherwise a subject id
//   remainingStatus: "loading" | "ready" | "error"
const AttendancePlanner = ({ rows, overall, target, selectedId, onSelect, remainingStatus = "ready", remainingMessage = "" }) => {
  const [mode, setMode] = useState("skip"); // "skip" | "attend"
  const [rawCount, setCount] = useState(2);

  const options = [
    { id: "", name: "All subjects", color: "", held: overall?.held ?? 0, attended: overall?.attended ?? 0, pct: overall?.pct ?? null, target, left: overall?.left ?? null },
    ...rows.filter((r) => r.id),
  ];
  const cur = options.find((o) => String(o.id) === String(selectedId)) || options[0];

  const t = Number(cur.target ?? target ?? 75);
  const a = cur.attended;
  const h = cur.held;
  const left = cur.left ?? null;
  const known = left != null;
  const hasData = h > 0;

  const now = pctOf(a, h);
  const nowStatus = statusOf(now, t);
  const budget = skipBudget(a, h, t);
  const need = needToAttend(a, h, t);
  const plan = known && hasData ? semesterPlan(a, h, left, t) : null;

  const showSim = hasData && !(known && left === 0);
  const cap = known ? Math.max(1, Math.min(MAX, left)) : MAX;
  const count = Math.min(rawCount, cap);
  const setCountSafe = (n) => setCount(Math.max(1, Math.min(cap, n)));

  const afterFn = mode === "skip" ? afterSkip : afterAttend;
  const after = afterFn(a, h, count);
  const delta = after != null && now != null ? after - now : null;
  const afterTone = STATUS_META[statusOf(after, t)].tone;

  // What is still possible once this scenario has played out.
  const planAfter = known && showSim ? semesterPlan(mode === "skip" ? a : a + count, h + count, left - count, t) : null;

  const strip = Array.from({ length: cap }, (_, i) => {
    const k = i + 1;
    const p = afterFn(a, h, k);
    return { k, p, s: statusOf(p, t) };
  });

  const verdict = buildVerdict({ hasData, now, t, known, left, plan, budget, need, a, h });
  const VerdictIcon = verdict.icon;

  const thirdStat = !hasData
    ? { label: "Safe skips left", value: "-" }
    : plan
    ? { label: "You can skip", value: plan.canReach ? plan.canSkip : "-", hint: plan.canReach ? `of ${left} left` : "target out of reach" }
    : now >= t
    ? { label: "Safe skips left", value: budget === Infinity ? "Any" : budget }
    : { label: "Classes to recover", value: Number.isFinite(need) ? need : "-" };

  const stepBtn = cx("w-11 h-11 rounded-full flex items-center justify-center hover:bg-[color:var(--inset)] disabled:opacity-40", FOCUS);

  return (
    // @container: every layout switch below follows the width of its container, not the screen
    <Card className="@container p-3.5 sm:p-5 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[18px] font-semibold tracking-tight text-[color:var(--ink)]">Attendance planner</h2>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5">See how skipping or attending changes your percentage.</p>
        </div>
        <span className="shrink-0"><Badge tone="brand">Target {t}%</Badge></span>
      </div>

      <div className="mt-4">
        <SubjectSelect options={options} current={cur} target={target} onSelect={onSelect} />
      </div>

      {/* one column on small cards, two side by side on wide ones */}
      <div className={cx("mt-3 grid grid-cols-1 items-start gap-4", showSim && "@4xl:grid-cols-2 @4xl:gap-6")}>
        {/* ---------------- where you stand ---------------- */}
        <div className="@container min-w-0 space-y-3">
          <div className={cx("rounded-xl border px-3.5 py-3 flex gap-3 min-w-0", toneBox[verdict.tone])} role="status">
            <VerdictIcon className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold leading-snug">{verdict.title}</p>
              <p className="text-[13px] mt-1 leading-relaxed">{verdict.text}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 @lg:grid-cols-4 gap-2">
            <Stat label="Right now" value={fmtPct(now)} tone={STATUS_META[nowStatus].tone === "neutral" ? "ink" : STATUS_META[nowStatus].tone} />
            <Stat
              label="Classes counted"
              value={
                <>
                  {a}
                  <span className="text-[13px] text-[color:var(--muted)] font-medium"> of {h}</span>
                </>
              }
            />
            <Stat
              label="Classes left"
              value={known ? left : "-"}
              hint={known ? "holidays excluded" : remainingStatus === "error" ? "couldn't load" : undefined}
              loading={remainingStatus === "loading" && !known}
            />
            <Stat label={thirdStat.label} value={thirdStat.value} hint={thirdStat.hint} />
          </div>

          {remainingStatus === "error" && (
            <p className="text-[12.5px] text-[color:var(--warn-fg)] flex items-start gap-1.5">
              <AlertTriangle className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                Couldn't load your upcoming classes{remainingMessage ? ` (${remainingMessage})` : ""}, so these predictions only use your current numbers.
              </span>
            </p>
          )}

          {/* the rest of the semester */}
          {plan && left > 0 && (
            <div className="rounded-xl bg-[color:var(--inset)] px-3.5 py-3 min-w-0">
              <p className="text-[14px] font-semibold text-[color:var(--ink)] flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[color:var(--accent-soft)]" aria-hidden="true" />The rest of the semester
              </p>
              <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 tabular-nums">
                {plural(left, "class")} left, finishing between <b className="text-[color:var(--ink)]">{fmtPct(plan.worst)}</b> and <b className="text-[color:var(--ink)]">{fmtPct(plan.best)}</b>
              </p>
              <Outlook plan={plan} now={now} t={t} />
            </div>
          )}
        </div>

        {/* ---------------- simulator ---------------- */}
        {showSim && (
          <div className="@container min-w-0 rounded-xl border border-[color:var(--line)] p-3 sm:p-4">
            <p className="text-[14px] font-semibold text-[color:var(--ink)] mb-2">Try a scenario</p>

            {/* Scenario switch: full width, two equal segments */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[color:var(--inset)] border border-[color:var(--line)]" role="group" aria-label="Scenario type">
              {[
                { k: "skip", l: "If I skip", icon: TrendingDown },
                { k: "attend", l: "If I attend", icon: TrendingUp },
              ].map(({ k, l, icon: Icon }) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={mode === k}
                  onClick={() => setMode(k)}
                  className={cx(
                    "h-10 @lg:h-9 px-3 rounded-full text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none active:scale-[0.98]",
                    FOCUS,
                    mode === k ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--body)] hover:bg-[color:var(--surface)]"
                  )}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {l}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex w-full @sm:w-auto items-center justify-between gap-1 rounded-full bg-[color:var(--surface)] border border-[color:var(--line)] p-0.5 shrink-0">
                <button type="button" aria-label="One less" onClick={() => setCountSafe(count - 1)} disabled={count <= 1} className={stepBtn}>
                  <Minus className="w-4 h-4" />
                </button>
                <span className="min-w-[88px] text-center text-[14px] font-semibold text-[color:var(--ink)] tabular-nums" aria-live="polite">{plural(count, "class")}</span>
                <button type="button" aria-label="One more" onClick={() => setCountSafe(count + 1)} disabled={count >= cap} className={stepBtn}>
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <input
                type="range"
                min="1"
                max={cap}
                value={count}
                disabled={cap === 1}
                onChange={(e) => setCountSafe(Number(e.target.value))}
                aria-label="Number of classes"
                className="h-8 flex-1 min-w-[140px] accent-[color:var(--accent-soft)]"
              />
            </div>
            {known && left > MAX && (
              <p className="text-[12px] text-[color:var(--muted)] mt-1">Scenarios go up to {MAX} classes. The semester outlook covers the rest.</p>
            )}

            <div className="mt-3 rounded-xl bg-[color:var(--inset)] p-3.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div>
                  <p className="text-[12px] text-[color:var(--muted)]">Before</p>
                  <p className="text-[24px] font-semibold text-[color:var(--ink)] leading-tight tabular-nums">{fmtPct(now)}</p>
                </div>
                <ArrowRight className="w-5 h-5 text-[color:var(--faint)] shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-[12px] text-[color:var(--muted)]">After</p>
                  <p className={cx("text-[24px] font-semibold leading-tight tabular-nums", toneText[afterTone])}>{fmtPct(after)}</p>
                </div>
                {delta != null && (
                  <span className="ml-auto">
                    <Badge tone={delta < 0 ? "red" : delta > 0 ? "green" : "neutral"}>
                      <span className="tabular-nums">
                        {delta > 0 ? "+" : ""}
                        {round1(delta)} pts
                      </span>
                    </Badge>
                  </span>
                )}
              </div>

              <div className="mt-3">
                <ProgressBar value={after || 0} target={t} />
                <p className="text-[11.5px] text-[color:var(--muted)] mt-1">The dark tick marks your {t}% target.</p>
              </div>

              <p className="text-[13.5px] text-[color:var(--ink)] mt-3 leading-relaxed tabular-nums">
                {mode === "skip" ? (
                  <>If you skip the next {plural(count, "class")}, you will have attended <b>{a}</b> of <b>{h + count}</b> = <b>{fmtPct(after)}</b>. </>
                ) : (
                  <>If you attend the next {plural(count, "class")}, you will have attended <b>{a + count}</b> of <b>{h + count}</b> = <b>{fmtPct(after)}</b>. </>
                )}
                {after >= t ? `That is ${round1(after - t)} points above your target.` : `That is ${round1(t - after)} points below your target.`}
              </p>

              {planAfter && (
                <p className="text-[12.5px] text-[color:var(--body)] mt-1.5 leading-relaxed">
                  {left - count === 0
                    ? "That would use up every remaining class."
                    : planAfter.canReach
                    ? `After that, ${plural(left - count, "class")} would be left. You would need to attend ${planAfter.mustAttend} of them and could skip ${planAfter.canSkip}.`
                    : `After that, even attending all ${plural(left - count, "remaining class")} would leave you at ${fmtPct(planAfter.best)}, below ${t}%.`}
                </p>
              )}
            </div>

            {/* quick glance strip */}
            <p className="text-[13.5px] font-semibold text-[color:var(--ink)] mt-4 mb-2">{mode === "skip" ? "What each extra skip costs" : "How fast attending helps"}</p>
            <div className="grid grid-cols-5 @lg:grid-cols-10 gap-1.5">
              {strip.map(({ k, p, s }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCountSafe(k)}
                  className={cx(
                    "rounded-lg border px-0.5 py-1.5 text-center min-w-0 transition-colors motion-reduce:transition-none",
                    FOCUS,
                    toneBox[STATUS_META[s].tone],
                    k === count ? "ring-2 ring-[color:var(--ring)]" : "hover:brightness-95"
                  )}
                  aria-label={`${plural(k, "class")}: ${fmtPct(p)}`}
                  aria-pressed={k === count}
                >
                  <span className="block text-[11px] opacity-75 tabular-nums">{k}</span>
                  <span className="block text-[12.5px] font-semibold tabular-nums">{p == null ? "-" : `${Math.round(p)}%`}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11.5px] text-[color:var(--muted)]">
              <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-[color:var(--ok-solid)] mr-1.5" />At or above target</span>
              <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-[color:var(--warn-solid)] mr-1.5" />Within 3 points of it</span>
              <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-[color:var(--bad-solid)] mr-1.5" />Below target</span>
            </div>
          </div>
        )}
      </div>

      <details className="mt-3 group">
        <summary className={cx("cursor-pointer min-h-11 text-[13px] font-medium text-[color:var(--accent-soft)] inline-flex items-center gap-1.5 select-none rounded-lg", FOCUS)}>
          <Info className="w-4 h-4" aria-hidden="true" />How is this calculated?
        </summary>
        <ul className="mt-2 space-y-1.5 text-[13px] text-[color:var(--body)] list-disc pl-5 leading-relaxed">
          <li>Percentage = classes attended / classes held x 100. Counts are in class units, so a 2-unit lab counts twice.</li>
          <li>Only classes marked present or absent are counted. Pending, excused and cancelled classes do not change your percentage.</li>
          <li>Classes left = classes still pending from today to the end of the semester. Holidays and cancelled classes are already removed. A holiday saved as a draft cancels nothing until you confirm it.</li>
          <li>Best finish = you attend every class left. Worst finish = you skip every class left.</li>
          <li>You must attend = the fewest of the classes left that still gets you to your target by the end. You can skip = the rest.</li>
          <li>If a class you planned to skip is later cancelled, it will not count against you either way.</li>
        </ul>
      </details>
    </Card>
  );
};

export default AttendancePlanner;
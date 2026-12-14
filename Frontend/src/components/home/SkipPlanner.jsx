import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  Minus,
  Plus,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { cx } from "../Ui";
import { Card } from "./Shared";

/* ───────── helpers (matched 1:1 with mobile SkipPlanner) ───────── */
const EPS = 1e-9;
const GOALS = [60, 65, 70, 75, 80, 85, 90];
const clamp = (v) => Math.max(0, Math.min(100, v));
const pctOf = (a, h) => (h ? (a / h) * 100 : null);
const fmt = (n) => (n == null ? "–" : `${(Math.round(n * 10) / 10).toFixed(1)}%`);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : w.endsWith("s") ? "es" : "s"}`;

const planOf = (a, h, left, goal) => {
  const total = h + left;
  const need = Math.max(0, Math.ceil((goal / 100) * total - a - EPS));
  const canReach = need <= left;
  return {
    total,
    need,
    canReach,
    canSkip: canReach ? left - need : 0,
    best: total ? ((a + left) / total) * 100 : 0,
  };
};

/* classes in a row needed to be at goal right now */
const inARow = (a, h, goal) => {
  if (pctOf(a, h) >= goal - EPS) return 0;
  if (goal >= 100) return Infinity;
  return Math.max(0, Math.ceil((goal * h - 100 * a) / (100 - goal) - EPS));
};

const TONES = {
  ok: {
    fg: "text-[color:var(--ok-fg)]",
    pill: "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-fg)]",
    banner: "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-fg)]",
    resultBorder: "border-[color:var(--ok-line)]",
    solid: "bg-[color:var(--ok-solid)]",
  },
  warn: {
    fg: "text-[color:var(--warn-fg)]",
    pill: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-fg)]",
    banner: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-fg)]",
    resultBorder: "border-[color:var(--warn-line)]",
    solid: "bg-[color:var(--warn-solid)]",
  },
  bad: {
    fg: "text-[color:var(--bad-fg)]",
    pill: "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]",
    banner: "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]",
    resultBorder: "border-[color:var(--bad-line)]",
    solid: "bg-[color:var(--bad-solid)]",
  },
  idle: {
    fg: "text-[color:var(--muted)]",
    pill: "bg-[color:var(--inset)] border-[color:var(--line-soft)] text-[color:var(--muted)]",
    banner: "bg-[color:var(--inset)] border-[color:var(--line-soft)] text-[color:var(--muted)]",
    resultBorder: "border-[color:var(--line)]",
    solid: "bg-[color:var(--line)]",
  },
};

/* ───────── small building blocks ───────── */
const Chip = ({ on, onClick, disabled, children }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    aria-pressed={Boolean(on)}
    className={cx(
      "min-h-8 min-w-8 px-3 rounded-full border text-[12.5px] font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
      disabled && "opacity-35 cursor-not-allowed",
      on
        ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white dark:bg-[#F4F4F5] dark:border-[#F4F4F5] dark:text-[#111113]"
        : "bg-[color:var(--surface)] dark:bg-[rgba(255,255,255,0.065)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--hover)]"
    )}
  >
    {children}
  </button>
);

const Stat = ({ value, label, colorClass, divider }) => (
  <div
    className={cx(
      "flex-1 min-w-0 flex items-baseline justify-center gap-1 px-1.5",
      divider && "border-l border-[color:var(--line)]"
    )}
  >
    <span className={cx("text-[18px] font-extrabold tracking-tight tabular-nums", colorClass || "text-[color:var(--ink)]")}>
      {value}
    </span>
    <span className="text-[11.5px] font-semibold text-[color:var(--muted)] truncate">{label}</span>
  </div>
);

const Mini = ({ label, value, colorClass }) => (
  <div className="flex-1 min-w-[84px] rounded-[10px] bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.065)] border border-[color:var(--line-soft)] dark:border-[rgba(255,255,255,0.10)] py-2 px-1.5 flex flex-col items-center text-center">
    <span className={cx("text-[15.5px] font-extrabold tabular-nums", colorClass || "text-[color:var(--ink)]")}>{value}</span>
    <span className="text-[11px] font-semibold tracking-wide text-[color:var(--muted)] leading-tight mt-0.5">{label}</span>
  </div>
);

const Meter = ({ value, goal, solidClass }) => (
  <div className="relative h-1.5 rounded-full bg-[color:var(--track)]">
    <div
      className={cx("h-full rounded-full transition-[width] duration-200 dark:opacity-85", solidClass)}
      style={{ width: `${clamp(value ?? 0)}%` }}
    />
    <div
      aria-hidden="true"
      className="absolute -top-[3px] -bottom-[3px] w-0.5 -ml-px rounded-full bg-[color:var(--tick-strong)]"
      style={{ left: `${clamp(goal)}%` }}
    />
  </div>
);

const Block = ({ icon: Icon, title, right, open, onToggle, children, label }) => (
  <div
    className={cx(
      "rounded-[14px] border overflow-hidden transition-colors",
      "bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.065)]",
      open
        ? "border-[color:var(--ring)] dark:border-[rgba(255,255,255,0.20)] dark:bg-[rgba(255,255,255,0.09)]"
        : "border-transparent dark:border-[rgba(255,255,255,0.11)]"
    )}
  >
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={label || (typeof title === "string" ? title : undefined)}
      className="w-full min-h-11 px-3 flex items-center gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--ring)]"
    >
      {Icon ? <Icon className="w-4 h-4 shrink-0 text-[color:var(--brand-fg)] dark:text-[color:var(--body)]" aria-hidden="true" /> : null}
      <div className="flex-1 min-w-0">
        {typeof title === "string" ? <span className="block truncate text-[13.5px] font-bold text-[color:var(--ink)]">{title}</span> : title}
      </div>
      {right}
      <ChevronDown
        className={cx("w-4 h-4 shrink-0 text-[color:var(--muted)] transition-transform duration-200", open && "rotate-180")}
        aria-hidden="true"
      />
    </button>
    {open ? <div className="px-2.5 pb-2.5 space-y-2.5">{children}</div> : null}
  </div>
);

/* ───────── main ───────── */
export default function SkipPlanner({ att, target = 75, remaining, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [sel, setSel] = useState("all");
  const [custom, setCustom] = useState(null);
  const [mode, setMode] = useState("skip");
  const [count, setCount] = useState(1);
  const [ui, setUi] = useState({ subject: false, target: false, whatif: true });
  const flip = (k) => setUi((u) => ({ ...u, [k]: !u[k] }));

  const status = remaining?.status;
  const ready = status === "ready";
  const subjects = useMemo(() => att?.subjects || [], [att?.subjects]);
  const goalOf = (o) => Number(o.target ?? target ?? 75);

  const options = useMemo(() => {
    const leftFor = (x) => (ready ? remaining?.bySubject?.[String(x.id ?? x._id)] ?? x.left ?? 0 : null);
    return [
      {
        id: "all",
        name: "All subjects",
        att: att?.att ?? 0,
        held: att?.held ?? 0,
        target,
        left: ready ? subjects.reduce((n, x) => n + (leftFor(x) || 0), 0) : null,
      },
      ...subjects.map((x) => ({
        ...x,
        id: String(x.id ?? x._id ?? x.code ?? x.name),
        att: x.att ?? x.attended ?? 0,
        held: x.held ?? 0,
        left: leftFor(x),
      })),
    ];
  }, [att?.att, att?.held, ready, remaining?.bySubject, subjects, target]);

  const cur = options.find((o) => o.id === sel) || options[0];

  const goal = custom ?? goalOf(cur);
  const a = cur.att;
  const h = cur.held;
  const left = cur.left ?? 0;
  const p = planOf(a, h, left, goal);
  const now = pctOf(a, h);
  const live = h > 0 && ready;
  const canSim = live && left > 0;

  const n = Math.max(1, Math.min(count, left || 1));
  const setN = (v) => setCount(Math.max(1, Math.min(left || 1, v)));

  const pick = (id) => {
    setSel(id);
    setCustom(null);
    setCount(1);
    setUi((u) => ({ ...u, subject: false }));
  };

  /* status line */
  let st;
  if (!h) st = { t: "idle", icon: Info, msg: "Mark a few classes to see predictions." };
  else if (!ready)
    st =
      status === "error"
        ? { t: "warn", icon: AlertTriangle, msg: "Couldn't load upcoming classes." }
        : { t: "idle", icon: CalendarClock, msg: "Loading upcoming classes…" };
  else if (left === 0)
    st =
      now >= goal - EPS
        ? { t: "ok", icon: CheckCircle2, msg: `Semester done at ${fmt(now)}. Target met.` }
        : { t: "bad", icon: XCircle, msg: `Semester done at ${fmt(now)}, below ${goal}%.` };
  else if (!p.canReach) st = { t: "bad", icon: XCircle, msg: `Out of reach. Best finish is ${fmt(p.best)}.` };
  else if (!p.canSkip) st = { t: "warn", icon: AlertTriangle, msg: `Attend all ${left} to hold ${goal}%.` };
  else st = { t: "ok", icon: CheckCircle2, msg: `Attend ${p.need} of ${left} and you're safe.` };
  const StIcon = st.icon;
  const hookTone = TONES[st.t];

  /* collapsed-card hook */
  const scope = cur.id === "all" ? "overall" : `in ${cur.name}`;
  let hook;
  if (!h) hook = "Mark a few classes to unlock your skip count";
  else if (!ready) hook = status === "error" ? "Couldn't load upcoming classes" : "Counting your upcoming classes…";
  else if (left === 0) hook = "No classes left. See where you finished";
  else if (!p.canReach) hook = `${goal}% is out of reach ${scope}. See your best finish`;
  else if (!p.canSkip) hook = `No skips left ${scope}. Check before missing one`;
  else hook = `You can skip ${plural(p.canSkip, "class")} ${scope}`;

  const title = !open && canSim ? "Thinking of bunking?" : "Skip planner";

  /* what-if math */
  const skipping = mode === "skip";
  const after = skipping ? pctOf(a, h + n) : pctOf(a + n, h + n);
  const delta = after != null && now != null ? after - now : null;
  const finish = p.total ? ((a + left - (skipping ? n : 0)) / p.total) * 100 : null;
  const budgetLeft = p.canSkip - n;
  const rowNeed = inARow(a + (skipping ? 0 : n), h + n, goal);

  let rt;
  let verdict;
  if (skipping) {
    rt = !p.canReach || budgetLeft < 0 ? TONES.bad : budgetLeft === 0 ? TONES.warn : TONES.ok;
    verdict = !p.canReach
      ? "Target is already out of reach this semester."
      : budgetLeft >= 0
        ? budgetLeft === 0
          ? "That uses your whole skip budget. No more slips."
          : `Safe. You'd still have ${plural(budgetLeft, "skip")} to spare.`
        : `Too many. Keep it to ${p.canSkip} or you finish below ${goal}%.`;
  } else {
    rt = after >= goal - EPS ? TONES.ok : TONES.bad;
    verdict =
      after >= goal - EPS
        ? `You'd be at or above ${goal}% right after.`
        : Number.isFinite(rowNeed)
          ? `Still below ${goal}%. ${plural(rowNeed, "more class")} in a row gets you there.`
          : `A ${goal}% target can't be reached after a miss.`;
  }

  const quick = [1, 2, 3, 5].filter((q) => q <= left);
  const goals = GOALS.includes(goal) ? GOALS : [...GOALS, goal].sort((x, y) => x - y);

  /* share of remaining classes: must go vs can skip */
  const splitBar =
    canSim && p.canReach ? (
      <div className="h-1.5 rounded-full overflow-hidden flex gap-0.5 bg-[color:var(--track)]">
        {p.need > 0 ? (
          <div className="h-full rounded-full bg-[color:var(--accent-soft)] dark:opacity-80" style={{ flex: p.need }} />
        ) : null}
        {p.canSkip > 0 ? (
          <div className="h-full rounded-full bg-[color:var(--ok-solid)] dark:opacity-80" style={{ flex: p.canSkip }} />
        ) : null}
      </div>
    ) : null;

  return (
    <Card className="overflow-hidden">
      {/* Header (the whole collapsed card is tappable) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Skip planner" : `Skip planner. ${hook}`}
        className="w-full px-4 py-3.5 text-left transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--ring)]"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-[10px] bg-[color:var(--brand-bg)] dark:bg-[rgba(255,255,255,0.065)] border border-[color:var(--brand-line)] dark:border-[rgba(255,255,255,0.11)] text-[color:var(--brand-fg)] dark:text-[color:var(--body)] flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[15.5px] font-bold tracking-tight text-[color:var(--ink)] truncate">{title}</h2>
            {!open ? <p className={cx("text-[12.5px] font-semibold leading-snug mt-0.5 line-clamp-2", hookTone.fg)}>{hook}</p> : null}
          </div>
          {!open && canSim && p.canReach ? (
            <div className={cx("min-w-11 rounded-[12px] border px-2 py-1 flex flex-col items-center shrink-0", hookTone.pill)}>
              <span className="text-[18px] font-extrabold leading-[21px] tabular-nums">{p.canSkip}</span>
              <span className="text-[10px] font-bold leading-3">{p.canSkip === 1 ? "skip" : "skips"}</span>
            </div>
          ) : null}
          <ChevronDown
            className={cx("w-[18px] h-[18px] text-[color:var(--muted)] transition-transform duration-200 shrink-0", open && "rotate-180")}
            aria-hidden="true"
          />
        </div>

        {!open && canSim ? (
          <div className="mt-2.5 space-y-2">
            {splitBar}
            <div className="flex items-center justify-between gap-2 text-[12.5px] font-bold text-[color:var(--brand-fg)] dark:text-[color:var(--ink)]">
              <span className="truncate">Check what one miss does to your %</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </div>
          </div>
        ) : null}
      </button>

      {open ? (
        <div className="px-3.5 pb-3.5 space-y-2.5">
          {/* 1 ─ Subject selector */}
          <Block
            open={ui.subject}
            onToggle={() => flip("subject")}
            label={`Subject: ${cur.name}. Change`}
            title={
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cur.color || "var(--accent-soft)" }} />
                <span className="truncate text-[13.5px] font-bold text-[color:var(--ink)]">{cur.name}</span>
              </span>
            }
            right={<span className="text-[11.5px] font-semibold text-[color:var(--muted)] shrink-0">{plural(options.length - 1, "subject")}</span>}
          >
            <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
              {options.map((o) => {
                const on = o.id === cur.id;
                const op = pctOf(o.att, o.held);
                const ok = op != null && op >= goalOf(o) - EPS;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => pick(o.id)}
                    aria-pressed={on}
                    className={cx(
                      "w-full min-h-[42px] px-2.5 rounded-[10px] flex items-center gap-2.5 text-left border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
                      on
                        ? "bg-[color:var(--brand-bg)] border-transparent dark:bg-[rgba(255,255,255,0.13)] dark:border-[rgba(255,255,255,0.20)]"
                        : "border-transparent hover:bg-[color:var(--accent-tint)] dark:hover:bg-[rgba(255,255,255,0.08)]"
                    )}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: o.color || "var(--accent-soft)" }} />
                    <span className="flex-1 min-w-0 truncate text-[13.5px] font-semibold text-[color:var(--ink)]">{o.name}</span>
                    <span className="text-[11.5px] font-semibold text-[color:var(--muted)] tabular-nums">{o.left != null ? `${o.left} left` : ""}</span>
                    <span className={cx("text-[13px] font-extrabold min-w-9 text-right tabular-nums", op == null ? "text-[color:var(--muted)]" : ok ? TONES.ok.fg : TONES.bad.fg)}>
                      {op == null ? "–" : `${Math.round(op)}%`}
                    </span>
                    <span className="w-4 flex justify-center shrink-0">
                      {on ? <Check className="w-4 h-4 text-[color:var(--brand-fg)] dark:text-[color:var(--ink)]" aria-hidden="true" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </Block>

          {/* 2 ─ Compact info strip */}
          <div className="grid grid-cols-3 rounded-[12px] bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.065)] border border-[color:var(--line-soft)] dark:border-[rgba(255,255,255,0.11)] py-2">
            <div className="px-2.5 min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-[color:var(--muted)] uppercase truncate">Now</p>
              <p className={cx("text-[15.5px] font-extrabold tracking-tight mt-0.5 tabular-nums truncate", now == null ? "text-[color:var(--muted)]" : now >= goal - EPS ? TONES.ok.fg : TONES.bad.fg)}>
                {fmt(now)}
              </p>
            </div>
            <div className="px-2.5 min-w-0 border-l border-[color:var(--line)]">
              <p className="text-[11px] font-semibold tracking-wider text-[color:var(--muted)] uppercase truncate">Attended</p>
              <p className="text-[15.5px] font-extrabold tracking-tight text-[color:var(--ink)] mt-0.5 tabular-nums truncate">
                {a}
                <span className="text-[12.5px] font-semibold text-[color:var(--muted)]">/{h}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => flip("target")}
              aria-expanded={ui.target}
              aria-label={`Target ${goal} percent. Change`}
              className="px-2.5 min-w-0 border-l border-[color:var(--line)] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--ring)] rounded-r-[11px] hover:bg-[color:var(--hover)]/50 transition-colors"
            >
              <p className="text-[11px] font-semibold tracking-wider text-[color:var(--muted)] uppercase truncate">
                Target {custom != null ? "•" : ""}
              </p>
              <p className="flex items-center gap-1 text-[15.5px] font-extrabold tracking-tight text-[color:var(--brand-fg)] mt-0.5 tabular-nums">
                <span>{goal}%</span>
                <ChevronDown className={cx("w-3.5 h-3.5 transition-transform duration-200", ui.target && "rotate-180")} aria-hidden="true" />
              </p>
            </button>
          </div>

          {ui.target ? (
            <div className="flex flex-wrap gap-1.5">
              {goals.map((gv) => (
                <Chip key={gv} on={goal === gv} onClick={() => setCustom(gv === goalOf(cur) ? null : gv)}>
                  {gv}%
                </Chip>
              ))}
            </div>
          ) : null}

          {/* 3 ─ Key numbers, always one row */}
          <div className="flex items-center rounded-[12px] bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.065)] border border-[color:var(--line-soft)] dark:border-[rgba(255,255,255,0.11)] py-2">
            <Stat
              value={live && p.canReach ? p.canSkip : "–"}
              label="can skip"
              colorClass={!live ? "text-[color:var(--muted)]" : !p.canReach ? TONES.bad.fg : p.canSkip ? TONES.ok.fg : TONES.warn.fg}
            />
            <Stat value={ready ? left : "–"} label="left" divider />
            <Stat value={live && p.canReach ? p.need : "–"} label="must go" colorClass="text-[color:var(--brand-fg)]" divider />
          </div>

          {splitBar}

          <div className={cx("flex items-center gap-2 rounded-[10px] border px-2.5 py-2", hookTone.banner)}>
            <StIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <p className="text-[12.5px] font-semibold leading-snug">{st.msg}</p>
          </div>

          {/* 4 ─ What if */}
          {canSim ? (
            <Block
              icon={SlidersHorizontal}
              title="What if…"
              open={ui.whatif}
              onToggle={() => flip("whatif")}
              right={
                !ui.whatif ? (
                  <span className="text-[11.5px] font-semibold text-[color:var(--muted)] tabular-nums">
                    {skipping ? "Skip" : "Attend"} {n} → {fmt(after)}
                  </span>
                ) : null
              }
            >
              {/* segmented */}
              <div className="grid grid-cols-2 rounded-[14px] bg-[color:var(--surface)] dark:bg-[rgba(255,255,255,0.05)] border border-[color:var(--line-soft)] p-0.5">
                {[
                  { k: "skip", l: "I skip" },
                  { k: "attend", l: "I attend" },
                ].map(({ k, l }) => {
                  const on = mode === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMode(k)}
                      aria-pressed={on}
                      className={cx(
                        "min-h-9 px-2 rounded-[11px] flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
                        on
                          ? "bg-[color:var(--raised)] dark:bg-[rgba(255,255,255,0.13)] border border-[color:var(--line)] dark:border-[rgba(255,255,255,0.22)] text-[color:var(--ink)] shadow-xs"
                          : "border border-transparent text-[color:var(--muted)] hover:text-[color:var(--body)]"
                      )}
                    >
                      {k === "skip" ? (
                        <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{l}</span>
                    </button>
                  );
                })}
              </div>

              {/* stepper + quick picks */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-full bg-[color:var(--surface)] dark:bg-[rgba(255,255,255,0.065)] border border-[color:var(--line)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setN(n - 1)}
                    disabled={n <= 1}
                    aria-label="One fewer class"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[color:var(--ink)] hover:bg-[color:var(--hover)] disabled:opacity-35 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-7 text-center text-[15px] font-extrabold text-[color:var(--ink)] tabular-nums">{n}</span>
                  <button
                    type="button"
                    onClick={() => setN(n + 1)}
                    disabled={n >= left}
                    aria-label="One more class"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[color:var(--ink)] hover:bg-[color:var(--hover)] disabled:opacity-35 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 min-w-[140px] flex flex-wrap justify-end gap-1.5">
                  {quick.map((q) => (
                    <Chip key={q} on={q === n} onClick={() => setN(q)}>
                      {q}
                    </Chip>
                  ))}
                  {skipping && p.canSkip > 0 && !quick.includes(p.canSkip) ? (
                    <Chip on={n === p.canSkip} onClick={() => setN(p.canSkip)}>
                      Max {p.canSkip}
                    </Chip>
                  ) : null}
                </div>
              </div>

              {/* result */}
              <div
                className={cx(
                  "rounded-[12px] border p-2.5 bg-[color:var(--surface)] dark:bg-[rgba(255,255,255,0.05)]",
                  rt.resultBorder
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-bold text-[color:var(--muted)] tabular-nums">{fmt(now)}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" aria-hidden="true" />
                  <span className={cx("text-[21px] font-extrabold tracking-tight tabular-nums", rt.fg)}>{fmt(after)}</span>
                  {delta != null ? (
                    <span
                      className={cx(
                        "ml-auto px-2 min-h-[22px] rounded-full inline-flex items-center text-[12px] font-extrabold tabular-nums border",
                        delta < 0
                          ? "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]"
                          : "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-fg)]"
                      )}
                    >
                      {delta > 0 ? "+" : ""}
                      {delta.toFixed(1)}
                    </span>
                  ) : null}
                </div>
                <p className="text-[11.5px] font-semibold text-[color:var(--muted)] mt-0.5">
                  Right after {skipping ? "skipping" : "attending"} the next {plural(n, "class")}
                </p>

                <div className="mt-2.5">
                  <Meter value={after} goal={goal} solidClass={rt.solid} />
                </div>

                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {skipping ? (
                    <>
                      <Mini label="finish at" value={fmt(finish)} colorClass={finish >= goal - EPS ? TONES.ok.fg : TONES.bad.fg} />
                      <Mini
                        label={budgetLeft >= 0 ? "skips spare" : "over budget"}
                        value={String(Math.abs(budgetLeft))}
                        colorClass={budgetLeft >= 0 ? TONES.ok.fg : TONES.bad.fg}
                      />
                      <Mini label="left after" value={String(left - n)} />
                    </>
                  ) : (
                    <>
                      <Mini
                        label="in a row to goal"
                        value={rowNeed === 0 ? "✓" : Number.isFinite(rowNeed) ? String(rowNeed) : "–"}
                        colorClass={rowNeed === 0 ? TONES.ok.fg : undefined}
                      />
                      <Mini label="skips spare" value={p.canReach ? String(p.canSkip) : "–"} colorClass={TONES.ok.fg} />
                      <Mini label="left after" value={String(left - n)} />
                    </>
                  )}
                </div>

                <p className="text-[12.5px] leading-snug text-[color:var(--body)] mt-2">{verdict}</p>
              </div>
            </Block>
          ) : null}

          <p className="text-[11.5px] font-semibold text-[color:var(--muted)] text-center pt-0.5">
            A prediction, not a promise. Holidays or cancellations can change it.
          </p>
        </div>
      ) : null}
    </Card>
  );
}

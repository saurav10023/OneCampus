import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { cx } from "../Ui";
import BrandLogo from "../BrandLogo";
import { ROUTES } from "./Shared";
import { warmBackend } from "../../api/warmup";

const PERKS = ["Works on phone and laptop", "Holidays handled", "Syncs with your CR"];
const CLOSE = 3;

const DEMO_SUBJECTS = [
  { code: "DBMS", name: "Database Systems", att: 17, held: 25, target: 75 },
  { code: "CN", name: "Computer Networks", att: 19, held: 25, target: 75 },
  { code: "OS", name: "Operating Systems", att: 22, held: 25, target: 75 },
  { code: "DSA", name: "Data Structures", att: 21, held: 23, target: 75 },
];

const classify = (list) =>
  list
    .filter((s) => s.held > 0)
    .map((s) => {
      const pct = (s.att / s.held) * 100;
      const t = s.target ?? 75;
      if (pct < t) {
        const need = t >= 100 ? null : Math.ceil((t * s.held - 100 * s.att) / (100 - t));
        return {
          ...s,
          pct,
          t,
          level: "critical",
          tip: need != null ? `Attend the next ${need} class${need === 1 ? "" : "es"} in a row` : "Target cannot be reached",
        };
      }
      const spare = Math.floor((100 * s.att) / t - s.held);
      if (pct - t < CLOSE || spare === 0) {
        return {
          ...s,
          pct,
          t,
          level: "risk",
          tip: spare === 0 ? "Don't skip the next class" : `Only ${spare} skip${spare === 1 ? "" : "s"} left`,
        };
      }
      return { ...s, pct, t, level: "ok", tip: `${spare} skips to spare` };
    })
    .sort((a, b) => ({ critical: 0, risk: 1, ok: 2 }[a.level] - { critical: 0, risk: 1, ok: 2 }[b.level]) || a.pct - a.t - (b.pct - b.t));

export const AttentionTab = ({ subjects = DEMO_SUBJECTS, defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);
  const list = classify(subjects);
  const critical = list.filter((s) => s.level === "critical");
  const risk = list.filter((s) => s.level === "risk");
  const flagged = [...critical, ...risk];
  const allGood = list.length > 0 && !flagged.length;
  if (!list.length) return null;

  const tone = critical.length ? "bad" : risk.length ? "warn" : "ok";
  const HeadIcon = critical.length ? XCircle : risk.length ? AlertTriangle : ShieldCheck;
  const title = allGood ? "All subjects on track" : "Needs attention";
  const sub = allGood
    ? `${list.length} of ${list.length} above target`
    : [critical.length && `${critical.length} critical`, risk.length && `${risk.length} at risk`].filter(Boolean).join(" · ");

  const boxCls =
    tone === "bad"
      ? "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]"
      : tone === "warn"
        ? "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-fg)]"
        : "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-fg)]";

  const iconBg =
    tone === "bad"
      ? "bg-[color:var(--bad-solid)] text-white"
      : tone === "warn"
        ? "bg-[color:var(--warn-solid)] text-[#111113]"
        : "bg-[color:var(--ok-solid)] text-[#06231A]";

  return (
    <div className={cx("rounded-2xl border overflow-hidden", boxCls)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full p-3 text-left flex flex-col gap-2.5 focus:outline-none"
      >
        <div className="flex items-center gap-2.5">
          <span className={cx("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", iconBg)}>
            <HeadIcon className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold leading-tight">{title}</p>
            <p className="text-[12px] font-medium opacity-85 truncate">{sub}</p>
          </div>
          <ChevronDown className={cx("w-4 h-4 transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
        </div>

        {!allGood && (
          <div className="flex flex-wrap gap-1.5">
            {flagged.map((s) => (
              <span
                key={s.code || s.name}
                className={cx(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold border",
                  s.level === "critical"
                    ? "bg-[color:var(--surface)]/80 border-[color:var(--bad-line)] text-[color:var(--bad-fg)]"
                    : "bg-[color:var(--surface)]/80 border-[color:var(--warn-line)] text-[color:var(--warn-fg)]"
                )}
              >
                <span>{s.code || s.name}</span>
                <span className="tabular-nums">{Math.round(s.pct)}%</span>
              </span>
            ))}
          </div>
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 border-t border-current/15 space-y-1.5">
          {list.map((s) => (
            <div key={s.code || s.name} className="rounded-xl bg-[color:var(--surface)]/85 border border-[color:var(--line-soft)] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[color:var(--ink)] truncate">{s.name}</p>
                <p className="text-[11.5px] text-[color:var(--muted)]">{s.tip}</p>
              </div>
              <span
                className={cx(
                  "text-[13px] font-bold tabular-nums",
                  s.level === "critical"
                    ? "text-[color:var(--bad-fg)]"
                    : s.level === "risk"
                      ? "text-[color:var(--warn-fg)]"
                      : "text-[color:var(--ok-fg)]"
                )}
              >
                {Math.round(s.pct)}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const Preview = () => (
  <div className="relative mx-auto w-full max-w-[27rem] lg:max-w-none space-y-3">
    <div className="oc-card relative p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] px-3 py-1 text-[12px] font-semibold text-[color:var(--brand-fg)]">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[color:var(--accent-soft)] animate-pulse" />
          Starts in 12 min
        </p>
        <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] px-2.5 py-1 text-[11.5px] font-semibold text-[color:var(--ok-fg)]">
          <Check className="w-3.5 h-3.5" aria-hidden="true" />
          DBMS cancelled by CR
        </span>
      </div>

      <p className="text-[24px] sm:text-[28px] font-bold tracking-tight leading-[1.12] text-[color:var(--ink)] mt-3.5">
        Operating Systems
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] px-2.5 py-1 text-[12.5px] font-medium text-[color:var(--ink)] tabular-nums">
          <Clock className="w-3.5 h-3.5 text-[color:var(--muted)]" aria-hidden="true" />09:00 to 10:00
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] px-2.5 py-1 text-[12.5px] font-medium text-[color:var(--ink)]">
          <MapPin className="w-3.5 h-3.5 text-[color:var(--muted)]" aria-hidden="true" />LH-201
        </span>
      </div>

      <div className="mt-4 h-1.5 rounded-full bg-[color:var(--track)] overflow-hidden">
        <span className="block h-full w-1/3 rounded-full bg-[color:var(--accent)]" />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          ["82%", "Attendance", "text-[color:var(--ok-fg)]"],
          ["1/4", "Marked", "text-[color:var(--ink)]"],
          ["3", "Updates", "text-[color:var(--ink)]"],
        ].map(([v, k, c]) => (
          <div key={k} className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-2 min-h-[70px] flex flex-col items-center justify-center text-center">
            <p className={cx("text-[20px] sm:text-[22px] font-bold leading-none tabular-nums", c)}>{v}</p>
            <p className="text-[11.5px] font-medium text-[color:var(--muted)] mt-1.5">{k}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--brand-fg)]">
        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
        You can skip 4 classes safely
      </div>
    </div>

    <AttentionTab />
  </div>
);

export default function LandingHero() {
  return (
    <section className="w-full min-w-0 grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] gap-8 lg:gap-12 items-center pt-2 sm:pt-6 lg:pt-10">
      <div className="text-center lg:text-left">
        <div className="inline-flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full bg-[color:var(--surface)] border border-[color:var(--line)] sh-card pl-1.5 pr-3 py-1">
            <BrandLogo className="w-6 h-6 rounded-lg" />
            <span className="text-[13px] font-bold tracking-tight text-[color:var(--ink)]">BitAttend</span>
          </span>
          <p className="inline-flex items-center rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[color:var(--brand-fg)]">
            Built for college timetables
          </p>
        </div>
        <h1 className="text-[32px] min-[380px]:text-[36px] sm:text-[48px] xl:text-[54px] font-bold tracking-[-0.03em] leading-[1.08] text-[color:var(--ink)] mt-4">
          Know what&apos;s next, and whether you can skip it.
        </h1>
        <p className="text-[15px] sm:text-[17px] leading-relaxed text-[color:var(--muted)] mt-4 max-w-xl mx-auto lg:mx-0">
          Your timetable, attendance and academic calendar in one calm place, kept in sync with your class representative.
        </p>
        <div className="flex flex-col min-[420px]:flex-row justify-center lg:justify-start gap-2.5 mt-7">
          <Link
            to={ROUTES.register}
            onMouseEnter={() => warmBackend()}
            onFocus={() => warmBackend()}
            className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[color:var(--accent)] text-white text-[14px] font-semibold hover:bg-[color:var(--accent-hover)] transition-colors shadow-sm"
          >
            Get started
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            to={ROUTES.login}
            onMouseEnter={() => warmBackend()}
            onFocus={() => warmBackend()}
            className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] text-[color:var(--ink)] text-[14px] font-semibold hover:bg-[color:var(--inset)] transition-colors"
          >
            Log in
          </Link>
        </div>
        <ul className="flex flex-wrap justify-center lg:justify-start gap-x-5 gap-y-1.5 mt-5 text-[12.5px] text-[color:var(--muted)]">
          {PERKS.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[color:var(--ok-icon)]" aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="pb-2">
        <Preview />
      </div>
    </section>
  );
}

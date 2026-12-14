import { Check, Layers, Sparkles } from "lucide-react";
import { cx } from "./Ui";

const STEPS = [
  { key: 1, label: "Semester details" },
  { key: 2, label: "Subjects & timetable" },
];

const OnboardingHeader = ({ user, step = 1 }) => {
  const firstName = (user?.fullName || user?.username || "there").split(/\s+/)[0];

  return (
    <div className="oc-card p-5 sm:p-7 mb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] px-3 py-1 text-[12px] font-semibold">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Quick setup
          </div>
          <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[color:var(--ink)]">
            Welcome, {firstName}
          </h1>
          <p className="text-[14px] text-[color:var(--muted)] max-w-xl">
            Tell BitAttend your semester dates and subjects once — we track every lecture, lab, and target automatically.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-2">
          <Layers className="w-4 h-4 text-[color:var(--accent-soft)] ml-1" aria-hidden="true" />
          <span className="text-[12.5px] font-semibold text-[color:var(--ink)] pr-1">Step {step} of 2</span>
        </div>
      </div>

      <ol className="mt-5 grid sm:grid-cols-2 gap-2.5" aria-label="Onboarding steps">
        {STEPS.map((s) => {
          const done = step > s.key;
          const active = step === s.key;
          return (
            <li
              key={s.key}
              aria-current={active ? "step" : undefined}
              className={cx(
                "flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors",
                active
                  ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--brand-fg)]"
                  : done
                    ? "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-ink)]"
                    : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--muted)]"
              )}
            >
              <span
                className={cx(
                  "w-6 h-6 rounded-full text-[12px] font-bold flex items-center justify-center shrink-0",
                  done
                    ? "bg-[color:var(--ok-btn)] text-white"
                    : active
                      ? "bg-[color:var(--accent)] text-white"
                      : "bg-[color:var(--track)] text-[color:var(--muted)]"
                )}
              >
                {done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : s.key}
              </span>
              <span className="text-[13.5px] font-semibold">{s.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default OnboardingHeader;

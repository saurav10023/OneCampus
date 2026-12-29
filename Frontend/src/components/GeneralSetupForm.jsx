import { useMemo, useState } from "react";
import { CalendarDays, GraduationCap, Hash, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Alert, Button, Field, cx } from "./Ui";
import SearchSelect from "./SearchSelect";
import { toDateInput } from "../api/endpoints";
import {
  GENERAL_PROGRAM_OPTIONS,
  GENERAL_SECTION_OPTIONS,
  GENERAL_TERM_OPTIONS,
  academicYearOptions,
  withCurrent,
} from "../lib/academic";

const TARGETS = [70, 75, 80, 85];
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1";
const chipBase =
  "h-10 px-2 rounded-xl border text-[13.5px] font-semibold transition-colors motion-reduce:transition-none active:scale-[0.98] disabled:opacity-60";
const chipOn = "bg-[#4F46E5] border-[#4F46E5] text-white";
const chipOff = "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]";

const pad = (n) => String(n).padStart(2, "0");
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parseYmd = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmtDate = (s) =>
  parseYmd(s)?.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) || "";

const currentAcademicYear = (now = new Date()) => {
  const y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}-${pad((y + 1) % 100)}`;
};

const isYearWiseTerm = (label) => /^year\s+\d+/i.test(String(label || "").trim());

const typicalDatesForTerm = (academicYear, termLabel) => {
  const y = parseInt(academicYear, 10);
  if (!y || !termLabel) return null;
  if (isYearWiseTerm(termLabel)) {
    return { startDate: ymd(y, 8, 1), endDate: ymd(y + 1, 5, 31) };
  }
  const n = parseInt(String(termLabel).match(/\d+/)?.[0], 10);
  if (!n) return null;
  return n % 2 === 1
    ? { startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) }
    : { startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) };
};

const termPresetsFor = (academicYear) => {
  const y = parseInt(academicYear, 10);
  if (!y) return [];
  return [
    { key: "odd", sub: "Aug to Dec", startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) },
    { key: "even", sub: "Jan to May", startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) },
  ];
};

const suggestName = ({ branch, section, semesterLabel, academicYear }, owner) => {
  const secPart = section && section !== "None" ? section : "";
  const core = [[branch, secPart].filter(Boolean).join(" "), semesterLabel].filter(Boolean).join(" ");
  if (!core) return "";
  const withYear = academicYear ? `${core} (${academicYear})` : core;
  return owner ? `${owner}'s ${withYear}` : withYear;
};

const buildInitial = (initial) => ({
  name: initial?.name || "",
  academicYear: String(initial?.academicYear || "").trim() || (initial?.startDate ? "" : currentAcademicYear()),
  semesterLabel: String(initial?.semesterLabel || "").trim(),
  branch: String(initial?.branch || "").trim(),
  section: String(initial?.section || "").trim() || "None",
  startDate: toDateInput(initial?.startDate),
  endDate: toDateInput(initial?.endDate),
  timezone: initial?.timezone || "Asia/Kolkata",
  targetPercentage: String(initial?.targetPercentage ?? 75),
});

const Block = ({ icon: Icon, title, subtitle, children }) => (
  <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-4 space-y-3">
    <div className="flex items-start gap-2.5">
      {Icon && (
        <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        <h3 className="text-[14.5px] font-semibold text-[color:var(--ink)] leading-tight">{title}</h3>
        {subtitle && <p className="text-[12px] text-[color:var(--muted)] mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {children}
  </div>
);

/**
 * Dedicated setup creation / edit form for General College mode (`campusMode === "general"`).
 * Keeps Dates always expanded and hides semester-month presets when a Year-wise term is chosen.
 */
const GeneralSetupForm = ({ initial, ownerName, onSubmit, submitLabel = "Save", loading, disabled, allowArchivePrevious }) => {
  const [form, setForm] = useState(() => {
    const f = buildInitial(initial);
    if (!initial?.name) f.name = suggestName(f, ownerName);
    return f;
  });
  const [archivePrevious, setArchivePrevious] = useState(false);
  const [error, setError] = useState("");
  const [nameTouched, setNameTouched] = useState(() => Boolean(initial?.name));
  const [datesTouched, setDatesTouched] = useState(() => Boolean(initial?.startDate || initial?.endDate));

  const years = useMemo(() => withCurrent(academicYearOptions(), form.academicYear), [form.academicYear]);
  const suggested = suggestName(form, ownerName);
  const yearWise = isYearWiseTerm(form.semesterLabel);
  const presets = useMemo(() => (yearWise ? [] : termPresetsFor(form.academicYear)), [yearWise, form.academicYear]);

  const update = (patch) =>
    setForm((f) => {
      const next = { ...f, ...patch };
      if (!nameTouched) next.name = suggestName(next, ownerName);
      if (!datesTouched && ("academicYear" in patch || "semesterLabel" in patch)) {
        const t = typicalDatesForTerm(next.academicYear, next.semesterLabel);
        if (t) Object.assign(next, t);
      }
      return next;
    });

  const set = (k) => (e) => update({ [k]: e.target.value });

  const setDate = (k) => (e) => {
    setDatesTouched(true);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const applyPreset = (p) => {
    setDatesTouched(true);
    setForm((f) => ({ ...f, startDate: p.startDate, endDate: p.endDate }));
  };

  const start = parseYmd(form.startDate);
  const end = parseYmd(form.endDate);
  const dateOrderBad = Boolean(start && end && end < start);
  const days = start && end && !dateOrderBad ? Math.round((end - start) / 86400000) + 1 : 0;

  const submit = (e) => {
    e.preventDefault();
    setError("");
    if (!form.semesterLabel.trim()) return setError("Select your semester, year, or trimester.");
    if (!form.branch.trim()) return setError("Select your degree or branch.");
    if (!form.section.trim()) return setError("Select your section or batch (or None).");
    if (!/^\d{4}-\d{2}$/.test(form.academicYear.trim())) return setError("Choose a valid academic year (e.g. 2026-27).");
    if (!form.startDate || !form.endDate) return setError("Pick both start and end dates.");
    if (dateOrderBad) return setError("The end date must be on or after the start date.");

    const target = Number(form.targetPercentage);
    if (!Number.isFinite(target) || target < 0 || target > 100) {
      return setError("Target percentage must be between 0 and 100.");
    }

    onSubmit({
      name: form.name.trim() || suggested || form.semesterLabel.trim(),
      academicYear: form.academicYear.trim(),
      semesterLabel: form.semesterLabel.trim(),
      branch: form.branch.trim(),
      section: form.section.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      timezone: form.timezone.trim() || "Asia/Kolkata",
      targetPercentage: target,
      ...(allowArchivePrevious ? { archivePrevious } : {}),
    });
  };

  return (
    <form onSubmit={submit} noValidate className="@container space-y-3 min-w-0">
      <Block
        icon={GraduationCap}
        title="Program & Term"
        subtitle="Pick fixed choices so search and shared setups stay consistent."
      >
        <SearchSelect
          label="Semester / Year"
          icon={CalendarDays}
          value={form.semesterLabel}
          onChange={(v) => {
            setError("");
            update({ semesterLabel: v });
          }}
          options={GENERAL_TERM_OPTIONS}
          placeholder="Select semester, year, or trimester"
          searchPlaceholder="Search Sem 1-12, Year 1-6, Trimester 1-6..."
          required
          disabled={disabled}
        />

        <div className="grid grid-cols-1 @xs:grid-cols-2 gap-3 min-w-0">
          <SearchSelect
            label="Degree / Branch"
            icon={GraduationCap}
            value={form.branch}
            onChange={(v) => update({ branch: v })}
            options={GENERAL_PROGRAM_OPTIONS}
            placeholder="Select degree or branch"
            searchPlaceholder="Search B.Tech, MBBS, BBA, BCA, B.Com, LLB..."
            required
            disabled={disabled}
          />
          <SearchSelect
            label="Section / Batch"
            icon={Hash}
            value={form.section}
            onChange={(v) => update({ section: v })}
            options={GENERAL_SECTION_OPTIONS}
            placeholder="Select section or batch"
            searchPlaceholder="Search A-Z, Batch 1-6, G1-G6, None..."
            required
            disabled={disabled}
          />
        </div>
      </Block>

      <Block
        icon={CalendarDays}
        title="Dates"
        subtitle={yearWise ? "Full academic year duration" : "Academic year and term start / end dates"}
      >
        <Field as="select" label="Academic year" value={form.academicYear} onChange={set("academicYear")} required disabled={disabled}>
          <option value="">Select academic year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Field>

        {presets.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Typical term dates">
            {presets.map((p) => {
              const on = form.startDate === p.startDate && form.endDate === p.endDate;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p)}
                  aria-pressed={on}
                  disabled={disabled}
                  className={cx("min-w-0", chipBase, FOCUS, on ? chipOn : chipOff)}
                >
                  {p.sub}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 @xs:grid-cols-2 gap-3 min-w-0">
          <Field label="Starts" type="date" value={form.startDate} onChange={setDate("startDate")} max={form.endDate || undefined} required disabled={disabled} />
          <Field label="Ends" type="date" value={form.endDate} onChange={setDate("endDate")} min={form.startDate || undefined} required disabled={disabled} />
        </div>

        <p className={cx("text-[12px]", dateOrderBad ? "text-[#A32A42]" : "text-[color:var(--muted)]")} aria-live="polite">
          {dateOrderBad
            ? "The end date is before the start date."
            : days
              ? `${fmtDate(form.startDate)} to ${fmtDate(form.endDate)} (${days} days).`
              : yearWise
                ? "Pick the first and last day of your academic year."
                : "Pick the first and last day of your term."}
        </p>
      </Block>

      <Block icon={SlidersHorizontal} title="Target & Name" subtitle="Set your college attendance rule and setup label.">
        <div role="radiogroup" aria-label="Attendance target" className="grid grid-cols-4 gap-1.5">
          {TARGETS.map((t) => {
            const on = Number(form.targetPercentage) === t && form.targetPercentage !== "";
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => setForm((f) => ({ ...f, targetPercentage: String(t) }))}
                className={cx("tabular-nums min-w-0", chipBase, FOCUS, on ? chipOn : chipOff)}
              >
                {t}%
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 @xs:grid-cols-2 gap-3 min-w-0">
          <Field label="Custom target %" type="number" min="0" max="100" value={form.targetPercentage} onChange={set("targetPercentage")} disabled={disabled} />
          <Field label="Setup name" value={form.name} onChange={(e) => { setNameTouched(true); setForm((f) => ({ ...f, name: e.target.value })); }} placeholder={suggested || "e.g. BBA Year 1"} disabled={disabled} />
        </div>

        {nameTouched && suggested && form.name.trim() !== suggested && (
          <button
            type="button"
            onClick={() => {
              setNameTouched(false);
              setForm((f) => ({ ...f, name: suggested }));
            }}
            className={cx("min-h-9 text-left inline-flex items-center gap-1.5 text-[12.5px] font-medium text-indigo-600 hover:underline rounded-lg", FOCUS)}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">Use &ldquo;{suggested}&rdquo;</span>
          </button>
        )}
      </Block>

      {allowArchivePrevious && (
        <label className="flex items-center gap-2.5 px-1 py-1 text-[12.5px] text-[color:var(--body)]">
          <input type="checkbox" checked={archivePrevious} onChange={(e) => setArchivePrevious(e.target.checked)} className="w-4 h-4 shrink-0 accent-indigo-600" />
          <span className="min-w-0">Archive my previous active setup for this class if one exists.</span>
        </label>
      )}

      <Alert type="error">{error}</Alert>

      <Button type="submit" loading={loading} disabled={disabled} className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
};

export default GeneralSetupForm;

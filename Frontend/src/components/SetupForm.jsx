import { useMemo, useState } from "react";
import { Check, ChevronDown, RotateCcw } from "lucide-react";
import { Alert, Button, Field, cx } from "./Ui";
import { toDateInput } from "../api/endpoints";
import { BRANCHES, SECTIONS, SECTION_HINT, SEMESTERS, academicYearOptions, pickOption, withCurrent } from "../lib/academic";

/* ------------------------------------------------------------------------------------------
   Helpers
------------------------------------------------------------------------------------------ */

const TARGETS = [70, 75, 80, 85];

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1";

const pad = (n) => String(n).padStart(2, "0");
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parseYmd = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmtDate = (s) =>
  parseYmd(s)?.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) || "";

// "2026-27" for any date from July 2026 to June 2027.
const currentAcademicYear = (now = new Date()) => {
  const y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}-${pad((y + 1) % 100)}`;
};

// Odd semesters run in the autumn term, even semesters in the spring term of the next calendar year.
// These are typical dates only; the student adjusts them to their own academic calendar.
const typicalDates = (academicYear, semesterLabel) => {
  const y = parseInt(academicYear, 10);
  const n = parseInt(String(semesterLabel || "").match(/\d+/)?.[0], 10);
  if (!y || !n) return null;
  return n % 2 === 1
    ? { startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) }
    : { startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) };
};

const presetsFor = (academicYear) => {
  const y = parseInt(academicYear, 10);
  if (!y) return [];
  return [
    { key: "odd", label: "Autumn term", sub: "Aug to Dec", startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) },
    { key: "even", label: "Spring term", sub: "Jan to May", startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) },
  ];
};

// Built from whatever we know so far, so the name is already filled in before a semester is chosen:
// "Saurav's CSE A (2026-27)" first, then "Saurav's CSE A Sem 5 (2026-27)". The owner part is optional.
const suggestName = ({ branch, section, semesterLabel, academicYear }, owner) => {
  const core = [[branch, section].filter(Boolean).join(" "), semesterLabel].filter(Boolean).join(" ");
  if (!core) return "";
  const withYear = academicYear ? `${core} (${academicYear})` : core;
  return owner ? `${owner}'s ${withYear}` : withYear;
};

const build = (initial) => ({
  name: initial?.name || "",
  academicYear: String(initial?.academicYear || "").trim() || (initial?.startDate ? "" : currentAcademicYear()),
  semesterLabel: pickOption(SEMESTERS, initial?.semesterLabel),
  branch: pickOption(BRANCHES, initial?.branch),
  section: pickOption(SECTIONS, initial?.section) || "A",
  startDate: toDateInput(initial?.startDate),
  endDate: toDateInput(initial?.endDate),
  timezone: initial?.timezone || "Asia/Kolkata",
  targetPercentage: String(initial?.targetPercentage ?? 75),
});

/* ------------------------------------------------------------------------------------------
   Small pieces
------------------------------------------------------------------------------------------ */

const chipBase = "h-10 px-2 rounded-xl border text-[13.5px] font-semibold transition-colors motion-reduce:transition-none active:scale-[0.98] disabled:opacity-60";
const chipOn = "bg-[#4F46E5] border-[#4F46E5] text-white";
const chipOff = "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]";

// A dropdown that always starts on "Select ..." so nothing is chosen by accident.
const Choice = ({ label, value, options, onChange, disabled, hint }) => (
  <Field as="select" label={label} value={value} onChange={onChange} required disabled={disabled} hint={hint}>
    <option value="">Select {label.toLowerCase()}</option>
    {options.map((o) => (
      <option key={o} value={o}>
        {o}
      </option>
    ))}
  </Field>
);

// One tap per option. Used for short lists such as the semester.
const Chips = ({ label, value, options, onChange, disabled }) => (
  <div role="radiogroup" aria-label={label} className="grid grid-cols-2 @xs:grid-cols-4 gap-1.5">
    {options.map((o) => {
      const on = value === o;
      return (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={on}
          disabled={disabled}
          onClick={() => onChange(o)}
          className={cx("min-w-0", chipBase, FOCUS, on ? chipOn : chipOff)}
        >
          {o}
        </button>
      );
    })}
  </div>
);

// Collapsible row: the header always shows the current value, so nothing has to be opened just to check it.
// Closed content is not rendered, so hidden required inputs can never block the submit.
const Section = ({ id, title, summary, done, needs, open, onToggle, children }) => (
  <div className={cx("rounded-xl border bg-[color:var(--surface)]", needs ? "border-amber-500/70" : "border-[color:var(--line)]")}>
    <button
      type="button"
      id={`${id}-head`}
      aria-expanded={open}
      aria-controls={`${id}-body`}
      onClick={() => onToggle(open ? "" : id)}
      className={cx("flex w-full min-h-12 items-center gap-2.5 rounded-xl px-3 py-2 text-left", FOCUS)}
    >
      <span
        aria-hidden="true"
        className={cx(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          done ? "bg-[#4F46E5] text-white" : "border-2 border-[color:var(--line-strong)]"
        )}
      >
        {done && <Check className="h-3 w-3" />}
      </span>
      <span className="shrink-0 text-[13.5px] font-semibold text-[color:var(--ink)]">{title}</span>
      <span className={cx("min-w-0 flex-1 truncate text-right text-[12.5px]", needs ? "font-semibold text-amber-600" : "text-[color:var(--muted)]")}>{summary}</span>
      <ChevronDown className={cx("h-4 w-4 shrink-0 text-[color:var(--muted)] transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
    </button>
    {open && (
      <div id={`${id}-body`} role="region" aria-labelledby={`${id}-head`} className="space-y-3 border-t border-[color:var(--line-soft)] p-3">
        {children}
      </div>
    )}
  </div>
);

/* ------------------------------------------------------------------------------------------
   Form
------------------------------------------------------------------------------------------ */

// allowArchivePrevious: shows the "archive my previous setup" option (create mode only)
// ownerName: the student's first name, used in the suggested setup name (optional)
const SetupForm = ({ initial, ownerName, onSubmit, submitLabel = "Save", loading, disabled, allowArchivePrevious }) => {
  const [form, setForm] = useState(() => {
    const f = build(initial);
    if (!initial?.name) f.name = suggestName(f, ownerName);
    return f;
  });
  const [archivePrevious, setArchivePrevious] = useState(false);
  const [error, setError] = useState("");

  // Auto-fill rules. In edit mode (a saved name or saved dates) nothing is overwritten.
  const [nameTouched, setNameTouched] = useState(() => Boolean(initial?.name));
  const [datesTouched, setDatesTouched] = useState(() => Boolean(initial?.startDate || initial?.endDate));

  const [open, setOpen] = useState("sem"); // only the semester starts open

  // A value saved earlier that is not in the list is kept, so editing an old setup never blanks it.
  const years = useMemo(() => withCurrent(academicYearOptions(), form.academicYear), [form.academicYear]);
  const semesters = useMemo(() => withCurrent(SEMESTERS, form.semesterLabel), [form.semesterLabel]);
  const branches = useMemo(() => withCurrent(BRANCHES, form.branch), [form.branch]);
  const sections = useMemo(() => withCurrent(SECTIONS, form.section), [form.section]);

  const suggested = suggestName(form, ownerName);
  const presets = useMemo(() => presetsFor(form.academicYear), [form.academicYear]);

  // One place that updates a field and keeps the name and dates in step with it.
  const update = (patch) =>
    setForm((f) => {
      const next = { ...f, ...patch };
      if (!nameTouched) next.name = suggestName(next, ownerName);
      if (!datesTouched && ("academicYear" in patch || "semesterLabel" in patch)) {
        const t = typicalDates(next.academicYear, next.semesterLabel);
        if (t) Object.assign(next, t);
      }
      return next;
    });

  const pickSemester = (v) => {
    setError("");
    update({ semesterLabel: v });
    if (!form.branch || !form.section) setOpen("class");
  };

  const set = (k) => (e) => update({ [k]: e.target.value });

  const setDate = (k) => (e) => {
    setDatesTouched(true);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const applyPreset = (p) => {
    setDatesTouched(true);
    setForm((f) => ({ ...f, startDate: p.startDate, endDate: p.endDate }));
  };

  const onName = (e) => {
    setNameTouched(true);
    setForm((f) => ({ ...f, name: e.target.value }));
  };

  const useSuggestedName = () => {
    setNameTouched(false);
    setForm((f) => ({ ...f, name: suggested }));
  };

  // Live date feedback
  const start = parseYmd(form.startDate);
  const end = parseYmd(form.endDate);
  const dateOrderBad = Boolean(start && end && end < start);
  const days = start && end && !dateOrderBad ? Math.round((end - start) / 86400000) + 1 : 0;
  const weeks = days ? Math.max(1, Math.round(days / 7)) : 0;

  const submit = (e) => {
    e.preventDefault();
    setError("");
    const fail = (section, message) => {
      setOpen(section);
      setError(message);
    };
    if (!form.semesterLabel) return fail("sem", "Select your semester.");
    if (!form.branch || !form.section) return fail("class", "Choose your branch and section.");
    if (!form.academicYear) return fail("dates", "Choose the academic year.");
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
      return fail("dates", "Pick a start date and an end date on or after it.");
    }
    const target = Number(form.targetPercentage);
    if (form.targetPercentage === "" || !(target >= 0 && target <= 100)) {
      return fail("target", "Target attendance must be between 0 and 100.");
    }
    const name = form.name.trim() || suggested;
    if (!name) {
      return fail("name", "Give your setup a name.");
    }
    onSubmit({
      name,
      academicYear: form.academicYear.trim(),
      semesterLabel: form.semesterLabel.trim(),
      branch: form.branch.trim(),
      section: form.section.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      timezone: form.timezone.trim(),
      targetPercentage: target,
      ...(allowArchivePrevious ? { archivePrevious } : {}),
    });
  };

  const hasSem = Boolean(form.semesterLabel);
  const hasClass = Boolean(form.branch && form.section);
  const hasDates = Boolean(form.academicYear && days);
  const shortDate = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const section = (id) => ({ id, open: open === id, onToggle: setOpen });

  // The @container wrapper makes every layout switch follow the width of the card or dialog
  // this form sits in, so fields never overlap in a narrow popup.
  return (
    <form onSubmit={submit} noValidate className="@container space-y-2 min-w-0">
      <Section {...section("sem")} title="Semester" summary={form.semesterLabel || "Select to continue"} done={hasSem} needs={!hasSem}>
        <Chips label="Semester" value={form.semesterLabel} options={semesters} onChange={pickSemester} disabled={disabled} />
      </Section>

      <Section
        {...section("class")}
        title="Class"
        summary={hasClass ? `${form.branch} · Section ${form.section}` : "Choose branch and section"}
        done={hasClass}
        needs={hasSem && !hasClass}
      >
        <div className="grid grid-cols-1 @xs:grid-cols-2 gap-3 min-w-0">
          <Choice label="Branch" value={form.branch} options={branches} onChange={set("branch")} disabled={disabled} />
          <Choice label="Section" value={form.section} options={sections} onChange={set("section")} disabled={disabled} hint={SECTION_HINT} />
        </div>
        <p className="text-[12px] text-[color:var(--muted)]">Pick the same class, semester and year as your CR to join the official schedule.</p>
      </Section>

      <Section
        {...section("dates")}
        title="Dates"
        summary={hasDates ? `${shortDate(start)} – ${shortDate(end)} · ${weeks} wks` : hasSem ? "Check your dates" : "Filled in from semester"}
        done={hasSem && hasDates}
        needs={hasSem && !hasDates}
      >
        <Choice label="Academic year" value={form.academicYear} options={years} onChange={set("academicYear")} disabled={disabled} />

        {presets.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Typical dates">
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
              ? `${fmtDate(form.startDate)} to ${fmtDate(form.endDate)}.${datesTouched ? "" : " These are typical dates, so check your college calendar."}`
              : "Pick the first and last day of your semester."}
        </p>
      </Section>

      <Section
        {...section("target")}
        title="Target"
        summary={form.targetPercentage === "" ? "Not set" : `${form.targetPercentage}% attendance`}
        done={form.targetPercentage !== ""}
      >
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
          <Field label="Timezone" value={form.timezone} onChange={set("timezone")} disabled={disabled} />
        </div>
      </Section>

      <Section {...section("name")} title="Name" summary={form.name || "Made from your details"} done={hasSem && Boolean(form.name.trim() || suggested)}>
        <Field label="Setup name" value={form.name} onChange={onName} placeholder={suggested || "e.g. Sem 5 Autumn"} disabled={disabled} />
        {nameTouched && suggested && form.name.trim() !== suggested && (
          <button
            type="button"
            onClick={useSuggestedName}
            className={cx("min-h-9 text-left inline-flex items-center gap-1.5 text-[12.5px] font-medium text-indigo-600 hover:underline rounded-lg", FOCUS)}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">Use "{suggested}"</span>
          </button>
        )}
      </Section>

      {allowArchivePrevious && (
        <label className="flex items-center gap-2.5 px-1 py-1 text-[12.5px] text-[color:var(--body)]">
          <input type="checkbox" checked={archivePrevious} onChange={(e) => setArchivePrevious(e.target.checked)} className="w-4 h-4 shrink-0 accent-indigo-600" />
          <span className="min-w-0">Archive my previous active setup for this class if one exists.</span>
        </label>
      )}

      <Alert type="error">{error}</Alert>

      <Button type="submit" loading={loading} disabled={disabled || !hasSem} className="w-full">
        {hasSem ? submitLabel : "Select a semester to continue"}
      </Button>
    </form>
  );
};

export default SetupForm;
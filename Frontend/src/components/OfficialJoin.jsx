import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CalendarRange, CheckCircle2, Check, ChevronDown, Link2, SlidersHorizontal, Unlink } from "lucide-react";
import { officialApi, extraApi, errMsg } from "../api/endpoints";
import { partitionScheduleGroups, toggleGroupSelection } from "../lib/groups";
import { Alert, Button, Card, EmptyState, Field, Modal, PageSpinner, Summary, cx, Warnings } from "./Ui";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1";

const idOf = (s) => s?._id || s?.id;
const titleOf = (s) =>
  [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(" - ") || "Official schedule";
const sameSelection = (a = [], b = []) => {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
};

// Reusable categorized group picker used in both initial Join and Change batches / electives.
const GroupSectionsPicker = ({ availableGroups, selectedKeys, disabled, onToggle, title, subtitle }) => {
  const groupSections = partitionScheduleGroups(availableGroups);
  if (!groupSections.length) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[color:var(--ink)]">{title}</p>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5">{subtitle}</p>
        </div>
        {selectedKeys.length > 0 && (
          <span className="inline-flex items-center rounded-full bg-[#4F46E5] px-2.5 py-0.5 text-[11.5px] font-semibold text-white shrink-0">
            {selectedKeys.length} selected
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {groupSections.map((sec) => {
          const chosenCount = sec.items.filter((it) => selectedKeys.includes(it.key)).length;
          return (
            <div
              key={sec.id}
              className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-2.5 sm:p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--ink)] leading-snug">{sec.title}</p>
                  <p className="text-[11.5px] text-[color:var(--muted)] leading-snug">{sec.hint}</p>
                </div>
                <span
                  className={cx(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold shrink-0",
                    chosenCount > 0
                      ? "bg-[#4F46E5]/10 border-[#4F46E5]/40 text-[#4F46E5]"
                      : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--muted)]"
                  )}
                >
                  {chosenCount > 0 && <Check className="w-3 h-3" strokeWidth={2.75} aria-hidden="true" />}
                  {chosenCount > 0 ? (sec.exclusive ? "Chosen" : `${chosenCount} chosen`) : sec.badge}
                </span>
              </div>

              <div className={cx("grid gap-2", sec.items.length > 1 ? "grid-cols-1 @sm:grid-cols-2" : "grid-cols-1")}>
                {sec.items.map((item) => {
                  const on = selectedKeys.includes(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={on}
                      disabled={disabled}
                      onClick={() => onToggle(item.key, groupSections)}
                      className={cx(
                        "flex items-center justify-between gap-2.5 text-left min-h-11 px-3 py-2 rounded-xl border transition-colors motion-reduce:transition-none active:scale-[0.99]",
                        FOCUS,
                        on
                          ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                          : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--ink)] hover:bg-[color:var(--inset)]"
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold leading-snug break-words">{item.primary}</span>
                        {item.detail && (
                          <span
                            className={cx(
                              "block text-[11.5px] leading-snug mt-0.5 break-words",
                              on ? "text-white/85" : "text-[color:var(--muted)]"
                            )}
                          >
                            {item.detail}
                          </span>
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className={cx(
                          "w-4 h-4 shrink-0 border flex items-center justify-center",
                          sec.exclusive ? "rounded-full" : "rounded-[4px]",
                          on
                            ? "border-white/70 bg-white/20 text-white"
                            : "border-[color:var(--line)] bg-[color:var(--inset)]"
                        )}
                      >
                        {on && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Optional inline attendance match right after switching groups/electives.
const MatchSubjectsPanel = ({ setupId, subjects, readOnly, onDone }) => {
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(
      subjects.map((s) => [
        s.id,
        {
          attended: s.held > 0 ? String(s.attended) : "",
          held: s.held > 0 ? String(s.held) : "",
          saving: false,
          saved: null,
          error: "",
        },
      ])
    )
  );

  const setField = (id, key, val) =>
    setDrafts((cur) => ({
      ...cur,
      [id]: { ...cur[id], [key]: val.replace(/[^\d]/g, ""), error: "", saved: null },
    }));

  const saveOne = async (sub) => {
    const d = drafts[sub.id] || {};
    if (d.attended === "" || d.held === "") {
      setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], error: "Enter both attended and held classes." } }));
      return;
    }
    const collegeAttended = Number.parseInt(d.attended, 10);
    const collegeHeld = Number.parseInt(d.held, 10);
    if (!Number.isFinite(collegeAttended) || !Number.isFinite(collegeHeld) || collegeHeld < 0 || collegeAttended < 0) {
      setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], error: "Enter valid non-negative numbers." } }));
      return;
    }
    if (collegeAttended > collegeHeld) {
      setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], error: "Attended cannot exceed held." } }));
      return;
    }

    setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], saving: true, error: "" } }));
    try {
      const res = await extraApi.matchCollege(setupId, sub.id, {
        collegeAttended,
        collegeHeld,
        note: "Adjusted after changing groups",
      });
      setDrafts((cur) => ({
        ...cur,
        [sub.id]: {
          ...cur[sub.id],
          saving: false,
          saved: res?.college || { attended: collegeAttended, held: collegeHeld },
        },
      }));
    } catch (e) {
      setDrafts((cur) => ({
        ...cur,
        [sub.id]: { ...cur[sub.id], saving: false, error: errMsg(e, "Could not match attendance.") },
      }));
    }
  };

  const anySaved = Object.values(drafts).some((d) => Boolean(d.saved));

  return (
    <div className="space-y-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3 sm:p-4">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-[color:var(--ink)]">Match attendance till now (optional)</p>
        <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5">
          Enter how many classes were held so far and how many you attended for each updated subject to keep your percentage accurate.
        </p>
      </div>

      <div className="space-y-2.5">
        {subjects.map((sub) => {
          const d = drafts[sub.id] || { attended: "", held: "", saving: false, saved: null, error: "" };
          return (
            <div key={sub.id} className="rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">{sub.name}</p>
                  {sub.held > 0 && (
                    <p className="text-[11.5px] text-[color:var(--muted)]">
                      Current app total: {sub.attended}/{sub.held}
                    </p>
                  )}
                </div>
                {d.saved && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" strokeWidth={2.75} aria-hidden="true" />
                    Matched {d.saved.attended}/{d.saved.held}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 @sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <Field
                  label="Attended"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={d.attended}
                  disabled={readOnly || d.saving}
                  onChange={(e) => setField(sub.id, "attended", e.target.value)}
                />
                <Field
                  label="Held"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={d.held}
                  disabled={readOnly || d.saving}
                  onChange={(e) => setField(sub.id, "held", e.target.value)}
                />
                <Button
                  size="sm"
                  variant={d.saved ? "glass" : "primary"}
                  loading={d.saving}
                  disabled={readOnly}
                  onClick={() => saveOne(sub)}
                  className="col-span-2 @sm:col-span-1 h-11"
                >
                  {d.saved ? "Update" : "Save match"}
                </Button>
              </div>
              {d.error && <p className="text-[12px] text-[color:var(--bad-fg)]">{d.error}</p>}
            </div>
          );
        })}
      </div>

      <Button variant="glass" onClick={onDone} className="w-full sm:w-auto">
        {anySaved ? "Done" : "Skip for now"}
      </Button>
    </div>
  );
};

// "2026-08-01" -> "1 Aug 2026"
const fmt = (s) => {
  if (!s) return "";
  const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const rangeText = (a, b) => (a && b ? `${fmt(a)} to ${fmt(b)}` : a ? `From ${fmt(a)}` : b ? `Until ${fmt(b)}` : "");

const STEPS = ["Select", "Preview", "Join"];

// A real sequence: three bars with short labels, on one row at any width.
const StepIndicator = ({ current }) => (
  <ol className="grid grid-cols-3 gap-1.5" aria-label="Progress">
    {STEPS.map((label, i) => (
      <li key={label} className="min-w-0" aria-current={i === current ? "step" : undefined}>
        <span aria-hidden="true" className={cx("block h-1 rounded-full", i <= current ? "bg-[#4F46E5]" : "bg-[color:var(--track)]")} />
        <span className={cx("mt-1 block truncate text-[11.5px]", i === current ? "font-semibold text-[color:var(--ink)]" : "text-[color:var(--muted)]")}>
          {i + 1}. {label}
        </span>
      </li>
    ))}
  </ol>
);

const SectionLabel = ({ children, hint }) => (
  <div className="mb-2">
    <p className="text-[14px] font-semibold text-[color:var(--ink)]">{children}</p>
    {hint && <p className="text-[13px] text-[color:var(--muted)] mt-0.5">{hint}</p>}
  </div>
);

// Semester dates in the preview: what they are now, what they become, and what that does to classes.
// `change` is null when joining leaves the dates as they are.
const DatesPanel = ({ change, schedule }) => {
  const scheduleHasDates = Boolean(schedule?.semesterStart || schedule?.semesterEnd);

  if (!change) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-[color:var(--inset)] p-4 min-w-0">
        <CalendarRange className="w-5 h-5 mt-0.5 text-[color:var(--muted)] shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[color:var(--ink)]">Semester dates stay the same</p>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5">
            {scheduleHasDates ? "Your dates already match the official schedule." : "The official schedule has no dates set, so yours are kept."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/30 p-3 min-w-0">
      <div className="flex items-center gap-2 mb-3">
        <CalendarRange className="w-5 h-5 text-indigo-600 shrink-0" aria-hidden="true" />
        <p className="text-[14px] font-semibold text-[color:var(--ink)]">Your semester dates will change</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px] tabular-nums">
        <span className="rounded-lg bg-[color:var(--surface)] border border-[color:var(--line)] px-3 py-1.5 text-[color:var(--muted)] line-through decoration-[color:var(--faint)]">
          {rangeText(change.from?.startDate, change.from?.endDate)}
        </span>
        <ArrowRight className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
        <span className="rounded-lg bg-[color:var(--surface)] border border-indigo-200 px-3 py-1.5 font-semibold text-[color:var(--ink)]">
          {rangeText(change.to?.startDate, change.to?.endDate)}
        </span>
      </div>
      <p className="text-[12.5px] text-[color:var(--muted)] mt-3">
        This follows the official schedule and happens only now, when you join. Your own classes are adjusted to fit.
      </p>
      {change.classesLeftOut > 0 && (
        <p className="text-[13px] text-[color:var(--ink)] bg-amber-500/10 border border-amber-500/40 rounded-xl px-3 py-2 mt-3">
          {change.classesLeftOut} of your classes
          {change.markedClassesLeftOut > 0 ? ` (${change.markedClassesLeftOut} with attendance marked)` : ""} fall outside the new dates. They stop
          counting toward your attendance. Nothing is deleted, and the marks come back if the dates are widened again.
        </p>
      )}
    </div>
  );
};

// Join / leave a schedule published by your Class Representative (CR).
//   onJoined: called when the student presses "Continue" after seeing the join result
//
// Joining cancels and locks the classes the schedule cancels, and moves your semester dates to the
// official ones (when the schedule sets them). The server requires `confirm: true`, so the student
// must preview the effect and tick the confirmation box before the Join button works.
const OfficialJoin = ({ setupId, readOnly, onJoined, autoContinue = false }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(null);
  const [schedules, setSchedules] = useState([]);

  const [selected, setSelected] = useState(null);
  const [groups, setGroups] = useState([]);
  const [preview, setPreview] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false); // preview details start folded

  const [changeOpen, setChangeOpen] = useState(false);
  const [changeGroups, setChangeGroups] = useState([]);
  const [changePreview, setChangePreview] = useState(null);
  const [changeConfirmed, setChangeConfirmed] = useState(false);
  const [changeResult, setChangeResult] = useState(null);

  const load = useCallback(async () => {
    setError("");
    const [st, list] = await Promise.allSettled([officialApi.status(setupId), officialApi.listJoinable(setupId)]);
    setStatus(st.status === "fulfilled" ? st.value : null);
    if (list.status === "fulfilled") setSchedules(list.value);
    else setError(errMsg(list.reason, "We couldn't load the official schedules. Please refresh and try again."));
    setLoading(false);
  }, [setupId]);

  useEffect(() => {
    load();
  }, [load]);

  // GET /setup/:id/official returns officialStatus: none / available / joined / unavailable.
  // The older guesses stay as a fallback in case the API wrapper reshapes the response.
  const linked = Boolean(
    status &&
      (status.officialStatus === "joined" ||
        status.linked ||
        status.joined ||
        status.isLinked ||
        status.officialScheduleId ||
        status.scheduleId ||
        status.schedule)
  );

  // The preview may arrive as { preview: {...} } or as the preview itself
  const p = preview?.preview ?? preview;
  const dateChange = p?.dateChange ?? null;

  // The join result: { joined, schedule, setup: { startDate, endDate, ... }, summary }
  const joinedSetup = result?.setup;
  const joinedSummary = result?.summary;

  const choose = (s) => {
    setSelected(s);
    setGroups([]);
    setPreview(null);
    setConfirmed(false);
    setResult(null);
    setError("");
  };

  const toggleGroup = (key, sections = []) => {
    // changing groups changes the outcome, so the preview and confirmation are reset
    setPreview(null);
    setConfirmed(false);
    setGroups((g) => toggleGroupSelection(g, key, sections));
  };

  const body = () => ({ scheduleId: idOf(selected), groups });

  const doPreview = async () => {
    setBusy("preview");
    setError("");
    setConfirmed(false);
    try {
      setPreview(await officialApi.previewJoin(setupId, body()));
      setShowDetails(false);
    } catch (e) {
      setError(errMsg(e, "We couldn't load the preview. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const doJoin = async () => {
    if (!preview || !confirmed) return;
    setBusy("join");
    setError("");
    try {
      const data = await officialApi.join(setupId, { ...body(), confirm: true });
      if (autoContinue && onJoined) {
        onJoined(data);
        return;
      }
      setResult(data);
      setPreview(null);
      setConfirmed(false);
      await load();
      // onJoined is NOT called here: the student first sees what was merged, then presses Continue.
    } catch (e) {
      setError(errMsg(e, "We couldn't join this schedule. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const doLeave = async () => {
    setBusy("leave");
    setError("");
    try {
      await officialApi.leave(setupId, {});
      setLeaveOpen(false);
      setSelected(null);
      setPreview(null);
      setConfirmed(false);
      setResult(null);
      setChangeOpen(false);
      setChangeResult(null);
      await load();
    } catch (e) {
      setLeaveOpen(false);
      setError(errMsg(e, "We couldn't remove you from this schedule. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const openChangeGroups = () => {
    setError("");
    setResult(null);
    setChangeGroups(Array.isArray(status?.groups) ? [...status.groups] : []);
    setChangePreview(null);
    setChangeConfirmed(false);
    setChangeResult(null);
    setChangeOpen(true);
  };

  const toggleChangeGroup = (key, sections = []) => {
    setChangePreview(null);
    setChangeConfirmed(false);
    setChangeGroups((cur) => toggleGroupSelection(cur, key, sections));
  };

  const doPreviewChange = async () => {
    setBusy("change-preview");
    setError("");
    setChangeConfirmed(false);
    try {
      setChangePreview(await officialApi.previewChangeGroups(setupId, { groups: changeGroups }));
    } catch (e) {
      setError(errMsg(e, "We couldn't preview your group changes. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const doApplyChange = async () => {
    if (!changePreview || !changeConfirmed) return;
    setBusy("change-apply");
    setError("");
    try {
      const data = await officialApi.changeGroups(setupId, { groups: changeGroups, confirm: true });
      setChangeOpen(false);
      setChangePreview(null);
      setChangeConfirmed(false);
      setChangeResult(data);
      await load();
    } catch (e) {
      setError(errMsg(e, "We couldn't update your batches & electives. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const finishChangeResult = async () => {
    setChangeResult(null);
    await load();
  };

  // With only one schedule there is nothing to choose, so it starts selected.
  useEffect(() => {
    if (!linked && !selected && schedules.length === 1) setSelected(schedules[0]);
  }, [linked, selected, schedules]);

  if (loading) return <PageSpinner message="Checking official schedule..." compact />;

  const step = !selected ? 0 : !preview ? 1 : 2;
  // What the folded preview header says, so the important part is visible without opening it.
  const leftOut = dateChange?.classesLeftOut || 0;
  const warningCount = Array.isArray(p?.warnings) ? p.warnings.length : 0;
  const notice = [
    dateChange ? "Dates change" : "Dates stay the same",
    leftOut > 0 && `${leftOut} classes left out`,
    warningCount > 0 && `${warningCount} warning${warningCount === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const needsLook = Boolean(dateChange || leftOut || warningCount);

  return (
    <div className="@container space-y-3 min-w-0">
      <Alert type="error">{error}</Alert>
      {readOnly && <Alert type="info">You are in view-only mode, so joining or leaving a schedule is turned off.</Alert>}

      {result && (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[16px] font-semibold text-[color:var(--ink)]">You have joined the official schedule</p>
              <p className="text-[13px] text-[color:var(--muted)]">These subjects and classes were added to your setup.</p>
            </div>
          </div>

          {joinedSetup?.startDate && joinedSetup?.endDate && (
            <div className="flex items-start gap-3 rounded-xl bg-[color:var(--inset)] p-4 min-w-0">
              <CalendarRange className="w-5 h-5 mt-0.5 text-indigo-600 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[color:var(--ink)]">
                  {joinedSummary?.datesChanged ? "Semester dates updated" : "Semester dates"}
                </p>
                <p className="text-[13.5px] text-[color:var(--body)] mt-0.5 tabular-nums">{rangeText(joinedSetup.startDate, joinedSetup.endDate)}</p>
                {joinedSummary?.classesLeftOut > 0 && (
                  <p className="text-[12.5px] text-[color:var(--muted)] mt-1">
                    {joinedSummary.classesLeftOut} of your classes fall outside these dates and no longer count. Their marks are kept.
                  </p>
                )}
              </div>
            </div>
          )}

          <Warnings data={result} />
          <Summary data={result} />
          {onJoined && <Button onClick={() => onJoined(result)} className="w-full @sm:w-auto">Continue</Button>}
        </Card>
      )}

      {linked && (() => {
        const availableScheduleGroups = status?.schedule?.groups || [];
        const currentGroupKeys = Array.isArray(status?.groups) ? status.groups : [];
        const activeItems = partitionScheduleGroups(availableScheduleGroups)
          .flatMap((sec) => sec.items.filter((it) => currentGroupKeys.includes(it.key)).map((it) => ({ ...it, sectionTitle: sec.title })));
        const hasGroupDiff = !sameSelection(changeGroups, currentGroupKeys);
        const cp = changePreview?.preview ?? changePreview;

        return (
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1 basis-56">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Link2 className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold text-[color:var(--ink)]">You are on an official schedule</p>
                  <p className="text-[13px] text-[color:var(--muted)]">Changes made by your CR will appear in your setup automatically.</p>
                </div>
              </div>
              {!readOnly && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {availableScheduleGroups.length > 0 && !changeOpen && !changeResult && (
                    <Button variant="glass" size="sm" onClick={openChangeGroups} disabled={Boolean(busy)}>
                      <SlidersHorizontal className="w-4 h-4" />
                      Change batches / electives
                    </Button>
                  )}
                  <Button variant="glass" size="sm" onClick={() => setLeaveOpen(true)} disabled={Boolean(busy)}>
                    <Unlink className="w-4 h-4" />
                    Leave schedule
                  </Button>
                </div>
              )}
            </div>

            <Summary data={status} />

            {availableScheduleGroups.length > 0 && !changeOpen && !changeResult && (
              <div className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3 space-y-2">
                <p className="text-[12.5px] font-semibold text-[color:var(--ink)]">Selected batches &amp; electives</p>
                {activeItems.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeItems.map((it) => (
                      <span
                        key={it.key}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--surface)] border border-[color:var(--line)] px-2.5 py-1 text-[12px] text-[color:var(--ink)]"
                      >
                        <span className="font-semibold">{it.primary}</span>
                        {it.detail && <span className="text-[color:var(--muted)]">· {it.detail}</span>}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12.5px] text-[color:var(--muted)]">No lab batch or elective selected yet.</p>
                )}
              </div>
            )}

            {changeOpen && (
              <div className="space-y-3 border-t border-[color:var(--line-soft)] pt-3">
                <GroupSectionsPicker
                  availableGroups={availableScheduleGroups}
                  selectedKeys={changeGroups}
                  disabled={Boolean(busy)}
                  onToggle={toggleChangeGroup}
                  title="Update your batches & electives"
                  subtitle="Dropped group classes and their recorded attendance will be removed; new group classes will be added."
                />

                {cp && (
                  <div className="space-y-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3">
                    <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">Preview of changes</p>
                    <div className="grid grid-cols-2 @sm:grid-cols-4 gap-2 text-[12.5px]">
                      <div className="rounded-lg bg-[color:var(--surface)] border border-[color:var(--line)] p-2">
                        <span className="block text-[11px] text-[color:var(--muted)]">Classes added</span>
                        <span className="font-semibold text-[color:var(--ink)] tabular-nums">
                          +{cp.classes?.added ?? 0} ({cp.classes?.newClassesToCreate ?? 0} sessions)
                        </span>
                      </div>
                      <div className="rounded-lg bg-[color:var(--surface)] border border-[color:var(--line)] p-2">
                        <span className="block text-[11px] text-[color:var(--muted)]">Classes removed</span>
                        <span className="font-semibold text-[color:var(--ink)] tabular-nums">
                          -{cp.classes?.removedRules ?? 0} ({cp.classes?.removedClasses ?? 0} sessions)
                        </span>
                      </div>
                      <div className="rounded-lg bg-[color:var(--surface)] border border-[color:var(--line)] p-2">
                        <span className="block text-[11px] text-[color:var(--muted)]">Subjects added</span>
                        <span className="font-semibold text-[color:var(--ink)] tabular-nums">+{cp.subjects?.added?.length ?? 0}</span>
                      </div>
                      <div className="rounded-lg bg-[color:var(--surface)] border border-[color:var(--line)] p-2">
                        <span className="block text-[11px] text-[color:var(--muted)]">Subjects removed</span>
                        <span className="font-semibold text-[color:var(--ink)] tabular-nums">-{cp.subjects?.removed?.length ?? 0}</span>
                      </div>
                    </div>

                    <Warnings data={changePreview} />

                    <label className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={changeConfirmed}
                        disabled={readOnly || busy === "change-apply"}
                        onChange={(e) => setChangeConfirmed(e.target.checked)}
                        className="mt-0.5 w-5 h-5 shrink-0 accent-indigo-600"
                      />
                      <span className="min-w-0 text-[12.5px] leading-snug text-[color:var(--ink)]">
                        I understand switching removes all classes, subjects left unused, and recorded attendance from the dropped group(s), and adds the new group&apos;s classes.
                      </span>
                    </label>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2">
                  <Button
                    variant="glass"
                    disabled={Boolean(busy)}
                    onClick={() => {
                      setChangeOpen(false);
                      setChangePreview(null);
                      setChangeConfirmed(false);
                    }}
                    className="w-full sm:w-auto"
                  >
                    Cancel
                  </Button>
                  {!cp ? (
                    <Button
                      loading={busy === "change-preview"}
                      disabled={readOnly || !hasGroupDiff || Boolean(busy)}
                      onClick={doPreviewChange}
                      className="w-full sm:flex-1"
                    >
                      {hasGroupDiff ? "Preview changes" : "Select a different batch or elective"}
                    </Button>
                  ) : (
                    <Button
                      loading={busy === "change-apply"}
                      disabled={readOnly || !changeConfirmed || Boolean(busy)}
                      onClick={doApplyChange}
                      className="w-full sm:flex-1"
                    >
                      {changeConfirmed ? "Apply group changes" : "Tick the box to apply"}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {changeResult && (
              <div className="space-y-3 border-t border-[color:var(--line-soft)] pt-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 shrink-0 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[color:var(--ink)]">Batches &amp; electives updated</p>
                    <p className="text-[12.5px] text-[color:var(--muted)]">
                      Added {changeResult.summary?.classesAdded ?? 0} class(es), removed {changeResult.summary?.classesRemoved ?? 0} session(s)
                      {changeResult.summary?.subjectsRemoved ? `, removed ${changeResult.summary.subjectsRemoved} old subject(s)` : ""}.
                    </p>
                  </div>
                </div>

                {Array.isArray(changeResult.matchSubjects) && changeResult.matchSubjects.length > 0 ? (
                  <MatchSubjectsPanel
                    key={(changeResult.setup?.officialGroups || []).join(",") || "match"}
                    setupId={setupId}
                    subjects={changeResult.matchSubjects}
                    readOnly={readOnly}
                    onDone={finishChangeResult}
                  />
                ) : (
                  <Button variant="glass" onClick={finishChangeResult} className="w-full sm:w-auto">
                    Done
                  </Button>
                )}
              </div>
            )}
          </Card>
        );
      })()}

      {!linked && schedules.length === 0 && !error && (
        <EmptyState
          title="No official schedule available yet"
          text="Your class representative (CR) hasn't published a schedule for your college, branch and section. Until then, you can add your subjects and classes yourself."
        />
      )}

      {!linked && schedules.length > 0 && (
        <>
          <StepIndicator current={step} />
          <p className="text-[12.5px] text-[color:var(--muted)]">
            Join to add all your subjects and classes at once. Your CR&apos;s later updates sync automatically.
          </p>

          <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2" role="group" aria-label="Available schedules">
            {schedules.map((s) => {
              const on = idOf(s) === idOf(selected);
              const dates = rangeText(s.semesterStart, s.semesterEnd);
              return (
                <button
                  key={idOf(s)}
                  type="button"
                  aria-pressed={on}
                  disabled={Boolean(busy)}
                  onClick={() => !on && choose(s)}
                  className={cx(
                    "flex min-w-0 items-start gap-2.5 rounded-xl border p-3 text-left transition-colors motion-reduce:transition-none",
                    FOCUS,
                    on ? "bg-[color:var(--surface)] border-[#4F46E5] ring-1 ring-[#4F46E5]" : "bg-[color:var(--surface)] border-[color:var(--line)] hover:border-[color:var(--line-strong)]"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", on ? "bg-[#4F46E5] text-white" : "border-2 border-[color:var(--line-strong)]")}
                  >
                    {on && <Check className="h-3 w-3" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold leading-snug text-[color:var(--ink)]">{titleOf(s)}</span>
                    {s.college && <span className="block truncate text-[12px] text-[color:var(--muted)]">{s.college}</span>}
                    <span className="block text-[12px] text-[color:var(--muted)] tabular-nums">{dates || "No semester dates set"}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {selected && (
            <Card className="p-3 sm:p-4 space-y-3">
              <GroupSectionsPicker
                availableGroups={selected.groups}
                selectedKeys={groups}
                disabled={Boolean(busy)}
                onToggle={toggleGroup}
                title="Your batches & electives"
                subtitle="Choose the batch and electives you attend — only those classes will be added."
              />

              {preview && (
                <>
                  <div className={cx("rounded-xl border", needsLook ? "border-amber-500/60" : "border-[color:var(--line)]")}>
                    <button
                      type="button"
                      aria-expanded={showDetails}
                      aria-controls="join-preview"
                      onClick={() => setShowDetails((v) => !v)}
                      className={cx("flex w-full min-h-12 items-center gap-2.5 rounded-xl px-3 py-2 text-left", FOCUS)}
                    >
                      <CalendarRange className="w-4 h-4 shrink-0 text-indigo-600" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-semibold text-[color:var(--ink)]">What will change</span>
                        <span className="block text-[12px] text-[color:var(--muted)]">{notice}</span>
                      </span>
                      <span className="shrink-0 text-[12px] font-semibold text-indigo-600">{showDetails ? "Hide" : "View"}</span>
                      <ChevronDown className={cx("w-4 h-4 shrink-0 text-[color:var(--muted)] transition-transform motion-reduce:transition-none", showDetails && "rotate-180")} aria-hidden="true" />
                    </button>
                    {showDetails && (
                      <div id="join-preview" className="space-y-3 border-t border-[color:var(--line-soft)] p-3">
                        <DatesPanel change={dateChange} schedule={p?.schedule ?? selected} />
                        <Warnings data={preview} />
                        <Summary data={preview} />
                      </div>
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      disabled={readOnly || busy === "join"}
                      onChange={(e) => setConfirmed(e.target.checked)}
                      className="mt-0.5 w-5 h-5 shrink-0 accent-indigo-600"
                    />
                    <span className="min-w-0 text-[12.5px] leading-snug text-[color:var(--ink)]">
                      I understand that joining will cancel and lock the classes this schedule cancels (holidays, mass bunks and single-class cancellations)
                      {dateChange ? ", and will change my semester dates to the official ones" : ""}.
                    </span>
                  </label>
                </>
              )}

              {/* one button that always does the next step */}
              {!preview ? (
                <Button loading={busy === "preview"} onClick={doPreview} disabled={readOnly} className="w-full">
                  Preview changes
                </Button>
              ) : (
                <Button loading={busy === "join"} onClick={doJoin} disabled={readOnly || !confirmed} className="w-full">
                  {confirmed ? "Join this schedule" : "Tick the box to join"}
                </Button>
              )}
            </Card>
          )}
        </>
      )}

      <Modal open={leaveOpen} onClose={() => busy !== "leave" && setLeaveOpen(false)} title="Leave this schedule?">
        <div className="space-y-5 min-w-0">
          <p className="text-[14px] leading-relaxed text-[color:var(--body)]">
            You will stop receiving updates from your CR. The subjects and classes already added to your setup will stay, and you can edit them yourself.
            Your semester dates stay as they are.
          </p>
          <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap gap-3">
            <Button variant="danger" loading={busy === "leave"} onClick={doLeave} className="w-full sm:w-auto">
              Leave schedule
            </Button>
            <Button variant="glass" disabled={busy === "leave"} onClick={() => setLeaveOpen(false)} className="w-full sm:w-auto">
              Stay on schedule
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default OfficialJoin;
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Ban, CalendarRange, Check, ChevronDown, ClipboardCheck, Coffee, GraduationCap, ImagePlus, Info, Pencil, Plus, Sparkles, Sun, Trash2 } from "lucide-react";
import { eventsApi, errMsg, toDateInput } from "../../api/endpoints";
import { getCached, isSameSnapshot, setCached } from "../../lib/appCache";
import { isNetworkOfflineError } from "../../lib/offlineQueue";
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, Warnings, cx, fmtDate } from "../../components/Ui";
import { ConfirmDialog, Flash, SkeletonList, useFlash } from "../../components/Ux";
import { daysBetween, dayNum, isoOf, monthKey, monthLabel, monthShort, todayISO } from "../../lib/dateui";

// One colour and icon per type. Exams and quizzes come first: they get priority on screen.
const TYPES = [
  { key: "exam", label: "Exam", plural: "exams", color: "#4f46e5", icon: GraduationCap },
  { key: "quiz", label: "Quiz", plural: "quizzes", color: "#c026d3", icon: ClipboardCheck },
  { key: "holiday", label: "Holiday", plural: "holidays", color: "#e11d48", icon: Sun },
  { key: "break", label: "Break", plural: "breaks", color: "#d97706", icon: Coffee },
  { key: "event", label: "Event", plural: "events", color: "#059669", icon: Sparkles },
];
const typeInfo = (k) => TYPES.find((t) => t.key === k) || { label: k, plural: "events", color: "#64748b", icon: CalendarRange };

const ASSESSMENTS = ["exam", "quiz"];

// Mixed with theme variables so the tints work in light and dark mode.
const soft = (c, pct = 12) => ({
  backgroundColor: `color-mix(in srgb, ${c} ${pct}%, var(--surface))`,
  color: `color-mix(in srgb, ${c} 68%, var(--ink))`,
});
const edge = (c, pct = 30) => `color-mix(in srgb, ${c} ${pct}%, var(--line))`;

// Only these types may carry start and end times.
const TIMED = ["quiz", "event"];

const blank = { title: "", type: "holiday", startDate: "", endDate: "", startTime: "", endTime: "", affectsClasses: "", note: "" };

const endOf = (ev) => isoOf(ev.endDate || ev.startDate);
const byStart = (a, b) => isoOf(a.startDate).localeCompare(isoOf(b.startDate)) || (a.startTime || "").localeCompare(b.startTime || "");

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";

const utc = (d) => new Date(`${isoOf(d)}T00:00:00Z`);
const weekday = (d) => utc(d).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
const isDraft = (ev) => !ev.confirmedAt && ev.confirmed !== true;
const shortDate = (d) => `${dayNum(d)} ${monthShort(d)}`;
// The date tile already shows the start, so the row only adds what it cannot.
const rowWhen = (ev, past) => {
  const multi = isoOf(ev.startDate) !== endOf(ev);
  const when = multi ? `to ${shortDate(endOf(ev))} · ${daysBetween(ev.startDate, endOf(ev))} days` : weekday(ev.startDate);
  const time = ev.startTime ? ` · ${ev.startTime}–${ev.endTime}` : "";
  return `${when}${time}${past ? ` · ${isoOf(ev.startDate).slice(0, 4)}` : ""}`;
};

const countdown = (ev, today) => {
  const n = Math.round((utc(ev.startDate) - utc(today)) / 86400000);
  if (n < 0) return { text: "Ongoing", urgent: true };
  if (n === 0) return { text: "Today", urgent: true };
  if (n === 1) return { text: "Tomorrow", urgent: true };
  return { text: `${n} days`, urgent: n <= 3 };
};

/* ---------- compact row: tap to see details and actions ---------- */

const ACTION = "inline-flex h-7 items-center gap-1 rounded-md border border-[color:var(--line)] bg-[color:var(--surface)] px-2 text-[12px] font-semibold hover:bg-[color:var(--inset)]";

const EventRow = ({ ev, today, past, readOnly, onEdit, onRemove, onConfirm }) => {
  const [open, setOpen] = useState(false);
  const info = typeInfo(ev.type);
  const Icon = info.icon;
  const needsConfirm = isDraft(ev) && ev.source !== "official";
  const left = !past && ASSESSMENTS.includes(ev.type) ? countdown(ev, today) : null;

  return (
    <li className={cx("relative", past && "opacity-70")} style={left?.urgent ? { backgroundColor: `color-mix(in srgb, ${info.color} 7%, transparent)` } : undefined}>
      <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full" style={{ backgroundColor: info.color }} />

      <div className="flex items-center gap-2 py-1.5 pl-3 pr-2">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={cx("flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left", FOCUS)}>
          <span className="w-9 shrink-0 rounded-md py-0.5 text-center" style={soft(info.color)}>
            <span className="block text-[10.5px] font-semibold leading-tight">{monthShort(ev.startDate)}</span>
            <span className="block text-[14px] font-bold leading-tight tabular-nums">{dayNum(ev.startDate)}</span>
          </span>

          <span className="min-w-0 flex-1">
            <span className={cx("block text-[13.5px] font-semibold leading-tight text-[color:var(--ink)]", open ? "break-words" : "truncate")}>{ev.title}</span>
            <span className="mt-0.5 flex items-center gap-1 text-[11.5px] leading-tight text-[color:var(--muted)]">
              <Icon className="h-3 w-3 shrink-0" style={{ color: info.color }} aria-hidden="true" />
              <span className="shrink-0 font-bold" style={{ color: soft(info.color).color }}>{info.label}</span>
              <span className="truncate tabular-nums">· {rowWhen(ev, past)}</span>
              {ev.affectsClasses && <Ban className="h-3 w-3 shrink-0 text-rose-500" aria-label="Cancels classes" />}
              {isDraft(ev) && <span className="shrink-0 font-bold" style={{ color: soft("#d97706").color }}>· Draft</span>}
            </span>
          </span>

          {left && (
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums" style={soft(info.color, left.urgent ? 24 : 12)}>
              {left.text}
            </span>
          )}
        </button>

        {needsConfirm && !readOnly && (
          <button type="button" onClick={() => onConfirm(ev)} aria-label={`Confirm ${ev.title}`} title="Confirm" className={cx(ACTION, "w-7 shrink-0 justify-center px-0", FOCUS)}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="space-y-1.5 pb-2 pl-[3.6rem] pr-2 text-[12px] text-[color:var(--body)]">
          <p className="tabular-nums">
            {fmtDate(ev.startDate)}
            {isoOf(ev.startDate) !== endOf(ev) && ` to ${fmtDate(endOf(ev))}`}
            {ev.startTime && ` · ${ev.startTime}–${ev.endTime}`}
          </p>
          {ev.note && <p className="break-words text-[color:var(--muted)]">{ev.note}</p>}
          {ev.affectsClasses && <p>Cancels classes on these days.</p>}
          {needsConfirm && <p>Not active until confirmed.</p>}
          <div className="flex flex-wrap items-center gap-1.5">
            {ev.source === "official" && <Badge tone="green">Official</Badge>}
            {ev.lastAutoUpdate && <Badge tone="brand">Updated automatically</Badge>}
            {!readOnly && (
              <>
                <button type="button" onClick={() => onEdit(ev)} className={cx(ACTION, FOCUS)}>
                  <Pencil className="h-3 w-3" aria-hidden="true" />Edit
                </button>
                <button type="button" onClick={() => onRemove(ev)} className={cx(ACTION, "text-rose-500", FOCUS)}>
                  <Trash2 className="h-3 w-3" aria-hidden="true" />{ev.source === "official" ? "Hide" : "Delete"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
};

/* ---------- collapsible group ---------- */

const Group = ({ title, count, hint, open, onToggle, children }) => (
  <Card className="overflow-hidden">
    <h3>
      <button type="button" onClick={onToggle} aria-expanded={open} className={cx("flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-[color:var(--inset)]", FOCUS)}>
        <ChevronDown className={cx("h-4 w-4 shrink-0 text-[color:var(--muted)] transition-transform", !open && "-rotate-90")} aria-hidden="true" />
        <span className="min-w-0 truncate text-[13.5px] font-bold text-[color:var(--ink)]">{title}</span>
        <span className="shrink-0 rounded-full bg-[color:var(--inset)] px-1.5 text-[11px] font-semibold tabular-nums text-[color:var(--muted)]">{count}</span>
        {hint && <span className="ml-auto shrink-0 text-[11.5px] font-semibold text-[color:var(--muted)]">{hint}</span>}
      </button>
    </h3>
    {open && <ul className="divide-y divide-[color:var(--line-soft)] border-t border-[color:var(--line-soft)]">{children}</ul>}
  </Card>
);

/* ---------- tab ---------- */

const CalendarTab = ({ setupId, readOnly, onImport }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const cachedEv = readOnly ? null : getCached(`setup:${setupId}:rawEvents`)?.value || null;
  const [events, setEvents] = useState(() => cachedEv || []);
  const [filter, setFilter] = useState("");
  const [toggled, setToggled] = useState({}); // group key -> open, once the user has tapped it
  const [loading, setLoading] = useState(() => !cachedEv);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [flashMsg, flash] = useFlash();

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [toRemove, setToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setError("");
    const cached = readOnly ? null : getCached(`setup:${setupId}:rawEvents`)?.value || null;
    try {
      const next = await eventsApi.list(setupId);
      setEvents((prev) => (isSameSnapshot(prev, next) ? prev : next));
      if (!readOnly) setCached(`setup:${setupId}:rawEvents`, next, { persist: true });
    } catch (e) {
      if (!cached || !isNetworkOfflineError(e)) {
        setError(errMsg(e, "Could not load calendar events"));
      }
    } finally {
      setLoading(false);
    }
  }, [setupId, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (loading || readOnly) return;
    if (searchParams.get("action") !== "add") return;
    const type = searchParams.get("type");
    const validType = TYPES.some((t) => t.key === type) ? type : "holiday";
    setEditing("new");
    setForm({
      ...blank,
      type: validType,
      affectsClasses: validType === "quiz" ? "false" : "",
    });
    setFormError("");
    const next = new URLSearchParams(searchParams);
    next.delete("action");
    next.delete("type");
    setSearchParams(next, { replace: true });
  }, [loading, readOnly, searchParams, setSearchParams]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Changing the type resets what the new type does not allow.
  const applyType = (type) =>
    setForm((f) => ({
      ...f,
      type,
      affectsClasses: type === "quiz" ? "false" : "",
      startTime: TIMED.includes(type) ? f.startTime : "",
      endTime: TIMED.includes(type) ? f.endTime : "",
    }));

  // Rules from the backend:
  //  - a quiz never cancels classes
  //  - an event with start and end times is on one date and never cancels classes
  const timedFilled = TIMED.includes(form.type) && Boolean(form.startTime && form.endTime);
  const cannotCancel = form.type === "quiz" || timedFilled;

  const openForm = (ev) => {
    setEditing(ev || "new");
    setForm(
      ev
        ? {
            title: ev.title || "",
            type: ev.type || "holiday",
            startDate: toDateInput(ev.startDate),
            endDate: toDateInput(ev.endDate),
            startTime: ev.startTime || "",
            endTime: ev.endTime || "",
            affectsClasses: typeof ev.affectsClasses === "boolean" ? String(ev.affectsClasses) : "",
            note: ev.note || "",
          }
        : blank
    );
    setFormError("");
  };

  const save = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.title.trim()) return setFormError("Enter a title for this event.");
    if (!form.startDate) return setFormError("Pick a start date.");
    const endDate = timedFilled ? form.startDate : form.endDate;
    if (!endDate) return setFormError("Pick an end date.");
    if (endDate < form.startDate) return setFormError("End date must be on or after the start date.");
    if (TIMED.includes(form.type) && Boolean(form.startTime) !== Boolean(form.endTime)) {
      return setFormError("Add both start and end times, or leave both empty.");
    }
    if (timedFilled && form.endTime <= form.startTime) return setFormError("End time must be after the start time.");

    const body = { title: form.title.trim(), type: form.type, startDate: form.startDate, endDate };
    if (form.note.trim()) body.note = form.note.trim();
    if (cannotCancel) body.affectsClasses = false;
    else if (form.affectsClasses !== "") body.affectsClasses = form.affectsClasses === "true";
    if (timedFilled) {
      body.startTime = form.startTime;
      body.endTime = form.endTime;
    }

    const isNew = editing === "new";
    setSaving(true);
    try {
      const data = isNew ? await eventsApi.create(setupId, body) : await eventsApi.update(setupId, editing._id, body);
      setResult(data);
      setEditing(null);
      flash(isNew ? `"${body.title}" added` : "Event updated");
      await load();
    } catch (err) {
      setFormError(errMsg(err, "Could not save the event"));
    } finally {
      setSaving(false);
    }
  };

  const confirm = async (ev) => {
    try {
      setResult(await eventsApi.confirm(setupId, ev._id));
      flash(`"${ev.title}" confirmed`);
      await load();
    } catch (err) {
      setError(errMsg(err, "Could not confirm the event"));
    }
  };

  const doRemove = async () => {
    const ev = toRemove;
    setRemoving(true);
    try {
      setResult(await eventsApi.remove(setupId, ev._id));
      flash(ev.source === "official" ? `"${ev.title}" hidden` : `"${ev.title}" deleted`);
      setToRemove(null);
      await load();
    } catch (err) {
      setError(errMsg(err, "Could not delete the event"));
      setToRemove(null);
    } finally {
      setRemoving(false);
    }
  };

  /* ---- derived lists ---- */
  const today = todayISO();

  const counts = useMemo(() => {
    const c = { "": events.length };
    TYPES.forEach((t) => (c[t.key] = events.filter((e) => e.type === t.key).length));
    return c;
  }, [events]);

  const filtered = useMemo(() => events.filter((e) => !filter || e.type === filter), [events, filter]);
  const upcoming = useMemo(() => filtered.filter((e) => endOf(e) >= today).sort(byStart), [filtered, today]);
  const past = useMemo(() => filtered.filter((e) => endOf(e) < today).sort((a, b) => byStart(b, a)), [filtered, today]);

  const assessments = upcoming.filter((e) => ASSESSMENTS.includes(e.type));

  const groups = useMemo(() => {
    const out = [];
    upcoming.filter((e) => !ASSESSMENTS.includes(e.type)).forEach((ev) => {
      const key = monthKey(ev.startDate);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(ev);
      else out.push({ key, label: monthLabel(ev.startDate), items: [ev] });
    });
    return out;
  }, [upcoming]);

  // Exams and quizzes and the nearest month start open; everything else starts closed.
  const sections = [
    assessments.length > 0 && {
      key: "assessments",
      title: filter ? `Upcoming ${typeInfo(filter).plural}` : "Exams & quizzes",
      items: assessments,
      hint: `Next: ${countdown(assessments[0], today).text}`,
      defaultOpen: true,
    },
    ...groups.map((g, i) => ({ key: g.key, title: g.label, items: g.items, defaultOpen: i === 0 })),
    past.length > 0 && { key: "past", title: "Past events", items: past, defaultOpen: false },
  ].filter(Boolean);

  const draftCount = events.filter((e) => !e.confirmedAt && e.confirmed !== true && e.source !== "official").length;

  const actions = { today, readOnly, onEdit: openForm, onRemove: setToRemove, onConfirm: confirm };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Filter by type" className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5 px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ key: "", label: "All", color: "#64748b" }, ...TYPES].map((t) => {
            const on = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(t.key)}
                className={cx("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold transition-colors", FOCUS, !on && "border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--body)] hover:bg-[color:var(--inset)]")}
                style={on ? { ...soft(t.color, 16), borderColor: t.color } : undefined}
              >
                {t.key && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />}
                {t.label}
                {counts[t.key] > 0 && <span className="text-[11px] tabular-nums opacity-70">{counts[t.key]}</span>}
              </button>
            );
          })}
        </div>
        {!readOnly && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onImport && (
              <Button size="sm" variant="glass" onClick={onImport} aria-label="Import from image" className="shrink-0">
                <ImagePlus className="w-4 h-4" aria-hidden="true" /><span className="hidden sm:inline">Import image</span>
              </Button>
            )}
            <Button size="sm" onClick={() => openForm(null)} aria-label="Add event" className="shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" /><span className="hidden sm:inline">Add event</span>
            </Button>
          </div>
        )}
      </div>

      <Alert type="error">{error}</Alert>
      <Flash message={flashMsg} />
      <Warnings data={result} />
      {draftCount > 0 && !readOnly && (
        <Alert type="info">
          {draftCount} draft event{draftCount === 1 ? " is" : "s are"} waiting. Confirm {draftCount === 1 ? "it" : "them"} so holidays and breaks start cancelling classes.
        </Alert>
      )}

      {loading ? (
        <SkeletonList count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title={filter ? `No ${typeInfo(filter).plural} yet` : "No calendar events"}
          text="Add holidays, breaks, exams and quizzes. Confirmed holidays and breaks cancel the classes they cover."
          action={!readOnly && <Button onClick={() => openForm(null)}><Plus className="w-4 h-4" aria-hidden="true" />Add event</Button>}
        />
      ) : (
        <div className="space-y-2">
          {upcoming.length === 0 && (
            <Card className="p-4 text-center text-[13px] text-[color:var(--muted)]">Nothing coming up. Past events are below.</Card>
          )}

          {sections.map((g) => {
            const open = toggled[g.key] ?? g.defaultOpen;
            return (
              <Group key={g.key} title={g.title} count={g.items.length} hint={g.hint} open={open} onToggle={() => setToggled((t) => ({ ...t, [g.key]: !open }))}>
                {g.items.map((ev) => (
                  <EventRow key={ev._id} ev={ev} past={g.key === "past"} {...actions} />
                ))}
              </Group>
            );
          })}
        </div>
      )}

      {/* add / edit */}
      <Modal open={Boolean(editing)} onClose={() => !saving && setEditing(null)} title={editing === "new" ? "Add calendar event" : "Edit event"}>
        <form onSubmit={save} noValidate className="space-y-5">
          <Alert type="error">{formError}</Alert>

          <div>
            <span className="block text-[13px] font-medium text-[color:var(--body)] mb-2">What kind of event?</span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {TYPES.map((t) => {
                const on = form.type === t.key;
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    style={on ? { ...soft(t.color), borderColor: t.color } : undefined}
                    onClick={() => applyType(t.key)}
                    aria-pressed={on}
                    className={cx(
                      "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-3 text-[11.5px] sm:text-[12px] font-medium transition-colors",
                      FOCUS,
                      !on && "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]"
                    )}
                  >
                    <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={soft(t.color)}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Field label="Title" value={form.title} onChange={set("title")} placeholder="Diwali break" maxLength={120} required />

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Start date" type="date" value={form.startDate} onChange={set("startDate")} required />
            <Field
              label="End date"
              type="date"
              value={timedFilled ? form.startDate : form.endDate}
              onChange={set("endDate")}
              disabled={timedFilled}
              hint={timedFilled ? "A timed event is on one date." : undefined}
              required
            />
          </div>

          {TIMED.includes(form.type) && (
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Start time (optional)" type="time" value={form.startTime} onChange={set("startTime")} />
              <Field label="End time (optional)" type="time" value={form.endTime} onChange={set("endTime")} />
            </div>
          )}

          <Field
            as="select"
            label="Cancels classes?"
            value={cannotCancel ? "false" : form.affectsClasses}
            onChange={set("affectsClasses")}
            disabled={cannotCancel}
            hint={
              form.type === "quiz"
                ? "A quiz never cancels classes."
                : timedFilled
                ? "An event with times never cancels classes."
                : "Default: yes for holidays and breaks, no for the rest."
            }
          >
            {!cannotCancel && <option value="">Use default for this type</option>}
            {!cannotCancel && <option value="true">Yes</option>}
            <option value="false">No</option>
          </Field>

          <Field label="Note (optional)" value={form.note} onChange={set("note")} placeholder="Festival holidays" />

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
            <Button type="button" variant="glass" disabled={saving} onClick={() => setEditing(null)} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button type="submit" loading={saving} className="w-full sm:w-auto">
              {editing === "new" ? "Add event" : "Save changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* delete / hide */}
      <ConfirmDialog
        open={Boolean(toRemove)}
        title={toRemove?.source === "official" ? "Hide this event?" : "Delete this event?"}
        confirmLabel={toRemove?.source === "official" ? "Hide event" : "Delete event"}
        busy={removing}
        onConfirm={doRemove}
        onClose={() => setToRemove(null)}
      >
        {toRemove?.source === "official" ? (
          <p>
            <span className="font-semibold text-[color:var(--ink)]">{toRemove?.title}</span> will be hidden from your calendar. It will not come back when your official schedule syncs.
          </p>
        ) : (
          <p>
            <span className="font-semibold text-[color:var(--ink)]">{toRemove?.title}</span> will be deleted. Any classes it cancelled will be restored.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
};

export default CalendarTab;
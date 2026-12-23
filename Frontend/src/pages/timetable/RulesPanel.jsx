import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarPlus, Grid3X3, Pencil, Plus, Trash2 } from "lucide-react";
import { rulesApi, subjectsApi, errMsg, toDateInput } from "../../api/endpoints";
import { WEEKDAYS } from "../../lib/dates";
import BitAddClasses from "../../components/BitAddClasses";
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, PageSpinner, Warnings, cx } from "../../components/Ui";
import { FormModal } from "../../components/FormKit";

const CLASS_TYPES = ["lecture", "lab", "tutorial"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const blank = (setup) => ({
  subjectId: "",
  weekday: "1",
  startTime: "09:00",
  endTime: "10:00",
  classType: "lecture",
  group: "",
  professor: "",
  room: "",
  attendanceUnits: "1",
  effectiveStartDate: toDateInput(setup.startDate),
  effectiveEndDate: toDateInput(setup.endDate),
});

const isOverlapConflict = (e) =>
  e?.response?.status === 409 &&
  (e.response.data?.errors || []).some((x) => /confirmOverlap/i.test(String(x)));

export default function RulesPanel({ setup, onChanged }) {
  const setupId = setup._id;
  const readOnly = setup.status === "archived";

  const [rules, setRules] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [groupBy, setGroupBy] = useState("day"); // "day" | "subject"

  const [bitOpen, setBitOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => blank(setup));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [overlap, setOverlap] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteImpact, setDeleteImpact] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([
        rulesApi.list(setupId),
        subjectsApi.list(setupId, { limit: 100, isActive: true }),
      ]);
      setRules(r);
      setSubjects(s.subjects || []);
    } catch (e) {
      setError(errMsg(e, "Could not load weekly classes"));
    } finally {
      setLoading(false);
    }
  }, [setupId]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const map = {};
    rules.forEach((r) => {
      (map[r.weekday] = map[r.weekday] || []).push(r);
    });
    Object.values(map).forEach((l) => l.sort((a, b) => a.startTime.localeCompare(b.startTime)));
    return map;
  }, [rules]);

  const bySubject = useMemo(() => {
    const map = new Map();
    rules.forEach((r) => {
      const sid = r.subjectId?._id || r.subjectId || "other";
      const label = r.subjectId?.name || "Subject";
      if (!map.has(sid)) map.set(sid, { label, items: [] });
      map.get(sid).items.push(r);
    });
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [rules]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const openForm = (rule) => {
    setOverlap(null);
    setFormError("");
    setEditing(rule || "new");
    setForm(
      rule
        ? {
            subjectId: rule.subjectId?._id || rule.subjectId || "",
            weekday: String(rule.weekday ?? 1),
            startTime: rule.startTime || "09:00",
            endTime: rule.endTime || "10:00",
            classType: rule.classType || "lecture",
            group: rule.group || "",
            professor: rule.professor || "",
            room: rule.room || "",
            attendanceUnits: String(rule.attendanceUnits ?? 1),
            effectiveStartDate: toDateInput(rule.effectiveStartDate || setup.startDate),
            effectiveEndDate: toDateInput(rule.effectiveEndDate || setup.endDate),
          }
        : { ...blank(setup), subjectId: subjects[0]?._id || "" }
    );
  };

  const submitForm = async (e, confirmOverlap = false) => {
    e?.preventDefault?.();
    if (!form.subjectId) return setFormError("Select a subject.");
    if (!form.startTime || !form.endTime || form.endTime <= form.startTime) {
      return setFormError("End time must be after start time.");
    }
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        subjectId: form.subjectId,
        weekday: Number(form.weekday),
        startTime: form.startTime,
        endTime: form.endTime,
        classType: form.classType,
        attendanceUnits: Number(form.attendanceUnits) || 1,
        ...(form.room.trim() ? { room: form.room.trim() } : {}),
        ...(form.professor.trim() ? { professor: form.professor.trim() } : {}),
        ...(form.group.trim() ? { group: form.group.trim() } : {}),
        ...(confirmOverlap ? { confirmOverlap: true } : {}),
      };
      const res =
        editing === "new"
          ? await rulesApi.create(setupId, payload)
          : await rulesApi.update(setupId, editing._id, payload);
      setResult(res);
      setEditing(null);
      await load();
      onChanged?.();
    } catch (err) {
      if (isOverlapConflict(err)) {
        setOverlap(err.response?.data?.data?.clashes || true);
      } else {
        setFormError(errMsg(err, "Could not save class rule"));
      }
    } finally {
      setSaving(false);
    }
  };

  const askDelete = async (rule) => {
    setDeleteTarget(rule);
    setDeleteImpact(null);
    try {
      setDeleteImpact(await rulesApi.deleteImpact(setupId, rule._id));
    } catch {
      /* optional impact preview */
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await rulesApi.remove(setupId, deleteTarget._id, true);
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (e) {
      setError(errMsg(e, "Could not delete rule"));
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading) return <PageSpinner />;

  const renderRuleRow = (r, subtitlePrefix = "") => (
    <div
      key={r._id}
      className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3.5 py-2.5 flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-[color:var(--ink)]">{r.subjectId?.name || "Subject"}</span>
          <Badge tone="neutral" className="capitalize">{r.classType}</Badge>
          {r.attendanceUnits > 1 && <Badge tone="brand">{r.attendanceUnits} units</Badge>}
        </div>
        <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 tabular-nums">
          {subtitlePrefix ? `${subtitlePrefix} · ` : ""}
          {r.startTime} – {r.endTime}
          {r.room ? ` · ${r.room}` : ""}
          {r.professor ? ` · ${r.professor}` : ""}
        </p>
      </div>
      {!readOnly && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openForm(r)}
            aria-label="Edit rule"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--surface)] hover:text-[color:var(--ink)]"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => askDelete(r)}
            aria-label="Delete rule"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[color:var(--bad-icon)] hover:bg-[color:var(--bad-bg)]"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[17px] font-bold text-[color:var(--ink)]">Manage weekly classes</h3>
          <p className="text-[12.5px] text-[color:var(--muted)]">Add classes using the BIT 9-period grid or custom time slots</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-1">
            {[
              { k: "day", l: "By day" },
              { k: "subject", l: "By subject" },
            ].map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setGroupBy(t.k)}
                className={cx(
                  "h-7 px-3 rounded-lg text-[12px] font-semibold transition-colors",
                  groupBy === t.k ? "bg-[color:var(--surface)] text-[color:var(--ink)] sh-card" : "text-[color:var(--muted)]"
                )}
              >
                {t.l}
              </button>
            ))}
          </div>

          {!readOnly && (
            <>
              <Button size="sm" variant="glass" onClick={() => setBitOpen(true)}>
                <Grid3X3 className="w-4 h-4 text-[color:var(--accent-soft)]" />
                BIT Format Grid
              </Button>
              <Button size="sm" onClick={() => openForm(null)}>
                <Plus className="w-4 h-4" />
                Custom class
              </Button>
            </>
          )}
        </div>
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {result && <Warnings data={result} />}

      {rules.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="No weekly classes yet"
          text="Use BIT Format Grid to quickly place periods, or add a custom class."
          action={
            !readOnly && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setBitOpen(true)}>Open BIT Format Grid</Button>
                <Button variant="glass" onClick={() => openForm(null)}>Add custom class</Button>
              </div>
            )
          }
        />
      ) : groupBy === "day" ? (
        <div className="space-y-4">
          {ORDER.map((wd) => {
            const list = byDay[wd];
            if (!list?.length) return null;
            return (
              <div key={wd} className="space-y-2">
                <p className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">{WEEKDAYS[wd]}</p>
                <div className="space-y-2">{list.map((r) => renderRuleRow(r))}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {bySubject.map((grp) => (
            <div key={grp.label} className="space-y-2">
              <p className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">{grp.label}</p>
              <div className="space-y-2">
                {grp.items.map((r) => renderRuleRow(r, WEEKDAYS[r.weekday]))}
              </div>
            </div>
          ))}
        </div>
      )}

      <BitAddClasses
        open={bitOpen}
        onClose={() => setBitOpen(false)}
        setupId={setupId}
        subjects={subjects}
        existingRules={rules}
        onDone={() => {
          load();
          onChanged?.();
        }}
      />

      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add weekly class" : "Edit weekly class"}
        onSubmit={(e) => submitForm(e, false)}
        submitLabel={editing === "new" ? "Add class" : "Save changes"}
        saving={saving}
        error={formError}
      >
        {overlap && (
          <Alert type="warning" className="space-y-2">
            <p className="font-semibold">This overlaps with an existing class in this slot.</p>
            <Button size="sm" onClick={(e) => submitForm(e, true)} loading={saving}>
              Save anyway (allow overlap)
            </Button>
          </Alert>
        )}
        <Field as="select" label="Subject" value={form.subjectId} onChange={set("subjectId")} required>
          <option value="">Select subject</option>
          {subjects.map((s) => (
            <option key={s._id} value={s._id}>{s.name}</option>
          ))}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field as="select" label="Day" value={form.weekday} onChange={set("weekday")}>
            {ORDER.map((d) => (
              <option key={d} value={d}>{WEEKDAYS[d]}</option>
            ))}
          </Field>
          <Field as="select" label="Class type" value={form.classType} onChange={set("classType")}>
            {CLASS_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time" type="time" value={form.startTime} onChange={set("startTime")} required />
          <Field label="End time" type="time" value={form.endTime} onChange={set("endTime")} required />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Units" type="number" min="1" max="5" value={form.attendanceUnits} onChange={set("attendanceUnits")} />
          <Field label="Room" value={form.room} onChange={set("room")} placeholder="LH-201" />
          <div className="col-span-2 sm:col-span-1">
            <Field label="Professor" value={form.professor} onChange={set("professor")} placeholder="Optional" />
          </div>
        </div>
      </FormModal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleteBusy && setDeleteTarget(null)}
        title="Remove weekly class?"
        footer={
          <div className="flex justify-end gap-2.5">
            <Button variant="glass" disabled={deleteBusy} onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={deleteBusy} onClick={confirmDelete}>Remove</Button>
          </div>
        }
      >
        <div className="space-y-3 text-[13.5px] text-[color:var(--body)]">
          <p>
            Remove <strong>{deleteTarget?.subjectId?.name || "class"}</strong> on{" "}
            <strong>{WEEKDAYS[deleteTarget?.weekday]}</strong> ({deleteTarget?.startTime})?
          </p>
          {deleteImpact && (
            <Alert type="warning">
              This affects {deleteImpact.futurePending ?? 0} future scheduled class(es). Past marked attendance is preserved unless marked otherwise.
            </Alert>
          )}
        </div>
      </Modal>
    </Card>
  );
}

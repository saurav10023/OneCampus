import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, ListPlus, Plus, Search } from "lucide-react";
import { officialSchedulesApi, errMsg } from "../../api/endpoints";
import { getCached, isSameSnapshot, setCached } from "../../lib/appCache";
import { isNetworkOfflineError } from "../../lib/offlineQueue";
import { isWithdrawn } from "../../lib/prompt";
import { Alert, Badge, Button, Card, EmptyState, Field, PageSpinner, cx } from "../../components/Ui";
import { FormModal, RowActions, focusFirstInvalid, shortOf, useNoteDialog } from "../../components/FormKit";
import BulkSubjects from "../../components/BulkSubjects";

const api = officialSchedulesApi.subjects;
const idOf = (x) => x?._id || x?.id; // works whether the backend returns `_id` or `id`
const blank = { name: "", code: "", note: "" };

// Same as MAX_SCHEDULE_SUBJECTS in the backend constants.
const MAX_SCHEDULE_SUBJECTS = 20;

const SubjectsPanel = ({ scheduleId, readOnly, onChanged }) => {
  const cachedSubj = getCached(`crSchedule:${scheduleId}:subjects`)?.value || null;
  const [list, setList] = useState(() => cachedSubj || []);
  const [loading, setLoading] = useState(() => !cachedSubj);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [initial, setInitial] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [ask, noteDialog] = useNoteDialog();
  const [query, setQuery] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);

  const load = useCallback(async () => {
    const cached = getCached(`crSchedule:${scheduleId}:subjects`)?.value || null;
    try {
      const next = await api.list(scheduleId);
      setList((prev) => (isSameSnapshot(prev, next) ? prev : next));
      setCached(`crSchedule:${scheduleId}:subjects`, next, { persist: true });
      setError("");
    } catch (e) {
      if (!cached || !isNetworkOfflineError(e)) {
        setError(errMsg(e, "Could not load subjects"));
      }
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = Boolean(editing) && JSON.stringify(form) !== initial;

  const open = (s) => {
    const f = s ? { name: s.name || "", code: s.code || "", note: "" } : blank;
    setEditing(s || "new");
    setForm(f);
    setInitial(JSON.stringify(f));
    setErrors({});
    setFormError("");
  };

  const setField = (k) => (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const validate = () => {
    const errs = {};
    const name = form.name.trim();
    const code = form.code.trim();
    if (!name) errs.name = "Enter the subject name.";
    else if (name.length > 80) errs.name = "Keep the name under 80 characters.";
    if (code) {
      const clash = list.some((s) => !isWithdrawn(s) && idOf(s) !== idOf(editing) && (s.code || "").toLowerCase() === code.toLowerCase());
      if (clash) errs.code = "Another subject already uses this code.";
    }
    return errs;
  };

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirstInvalid();

    setSaving(true);
    setFormError("");
    const body = { name: form.name.trim(), code: form.code.trim() };
    if (form.note.trim()) body.note = form.note.trim();
    try {
      if (editing === "new") await api.create(scheduleId, body);
      else await api.update(scheduleId, idOf(editing), body);
      setEditing(null);
      await load();
      onChanged?.();
    } catch (err) {
      setFormError(errMsg(err, "Could not save the subject"));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (s) => {
    const withdrawn = isWithdrawn(s);
    ask({
      title: withdrawn ? "Restore subject" : "Withdraw subject",
      message: withdrawn ? `"${s.name}" will be part of the schedule again.` : `"${s.name}" will be removed from the schedule. You can restore it later.`,
      confirmLabel: withdrawn ? "Restore" : "Withdraw",
      tone: withdrawn ? "primary" : "danger",
      run: async (note) => {
        if (withdrawn) await api.restore(scheduleId, idOf(s), note);
        else await api.withdraw(scheduleId, idOf(s), note);
        await load();
        onChanged?.();
      },
    });
  };

  const sorted = useMemo(() => [...list].sort((a, b) => Number(isWithdrawn(a)) - Number(isWithdrawn(b)) || (a.name || "").localeCompare(b.name || "")), [list]);
  const activeList = useMemo(() => list.filter((s) => !isWithdrawn(s)), [list]);

  if (loading) return <PageSpinner />;

  const q = query.trim().toLowerCase();
  const filtered = q ? sorted.filter((s) => `${s.name} ${s.code || ""}`.toLowerCase().includes(q)) : sorted;

  const addBtn = <Button onClick={() => open(null)}><Plus className="w-4 h-4" />Add subject</Button>;
  const bulkBtn = (
    <Button variant="glass" onClick={() => setBulkOpen(true)}>
      <ListPlus className="w-4 h-4" />Add many
    </Button>
  );

  return (
    // @container: the subject grid follows the width of this panel, not the screen
    <div className="@container space-y-4 sm:space-y-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-[color:var(--muted)] tabular-nums">{list.length} subject{list.length === 1 ? "" : "s"}</p>
        {!readOnly && list.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="glass" onClick={() => setBulkOpen(true)}>
              <ListPlus className="w-4 h-4" /><span>Add many</span>
            </Button>
            <Button size="sm" onClick={() => open(null)}>
              <Plus className="w-4 h-4" /><span>Add<span className="hidden sm:inline"> subject</span></span>
            </Button>
          </div>
        )}
      </div>

      <Alert type="error">{error}</Alert>

      {list.length > 6 && (
        <div className="relative">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[color:var(--muted)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subjects"
            aria-label="Search subjects"
            className="w-full min-w-0 h-11 pl-10 pr-4 rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] text-[16px] sm:text-[14px] text-[color:var(--ink)] placeholder:text-[color:var(--faint)] hover:border-[color:var(--line-strong)] focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/25"
          />
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No official subjects yet"
          text="Add the subjects for your section. Weekly classes are attached to them."
          action={!readOnly && <div className="flex flex-wrap justify-center gap-3">{bulkBtn}{addBtn}</div>}
        />
      ) : filtered.length === 0 ? (
        <p className="rounded-xl bg-[color:var(--inset)] px-4 py-6 text-center text-[13.5px] text-[color:var(--muted)]">No subject matches “{query}”.</p>
      ) : (
        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2.5 sm:gap-3">
          {filtered.map((s) => {
            const w = isWithdrawn(s);
            return (
              <Card key={idOf(s)} className={cx("p-3.5 sm:p-4 flex items-center gap-3 min-w-0", w && "opacity-60")}>
                <span
                  aria-hidden="true"
                  className={cx(
                    "w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-[12px] font-semibold",
                    w ? "bg-[color:var(--inset)] text-[color:var(--muted)]" : "bg-indigo-50 text-indigo-700"
                  )}
                >
                  {shortOf(s.name, s.code).slice(0, 5)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[color:var(--ink)] truncate">{s.name}</p>
                  <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 truncate">
                    {s.code ? `Code ${s.code}` : "No code"}
                  </p>
                  {w && <div className="mt-1"><Badge tone="amber">Withdrawn</Badge></div>}
                </div>
                {!readOnly && <RowActions withdrawn={w} onEdit={() => open(s)} onToggle={() => toggle(s)} />}
              </Card>
            );
          })}
        </div>
      )}

      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add subject" : "Edit subject"}
        onSubmit={save}
        submitLabel={editing === "new" ? "Add subject" : "Save changes"}
        saving={saving}
        dirty={dirty}
        error={formError}
      >
        <Field label="Subject name" value={form.name} onChange={setField("name")} error={errors.name} placeholder="Operating Systems" maxLength={80} autoFocus autoCapitalize="words" enterKeyHint="next" />
        <Field label="Code (optional)" value={form.code} onChange={setField("code")} error={errors.code} placeholder="CS301" maxLength={20} autoCapitalize="characters" enterKeyHint="next" />
        <Field label="Note for the history (optional)" value={form.note} onChange={setField("note")} maxLength={200} enterKeyHint="done" />
      </FormModal>

      <BulkSubjects
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        existing={activeList}
        activeCount={activeList.length}
        maxTotal={MAX_SCHEDULE_SUBJECTS}
        createOne={({ name, code }) => api.create(scheduleId, { name, ...(code ? { code } : {}) })}
        onDone={() => {
          load();
          onChanged?.();
        }}
      />

      {noteDialog}
    </div>
  );
};

export default SubjectsPanel;
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Archive, Check, ChevronDown, Copy, Lock, Pencil, RefreshCw, Share2, SlidersHorizontal, Trash2 } from "lucide-react";
import { publicationsApi, setupsApi, errMsg, pick, toDateInput } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { Alert, Button, Card, Warnings, cx } from "../../components/Ui";
import SetupForm from "../../components/SetupForm";
import GeneralSetupForm from "../../components/GeneralSetupForm";
import DeleteSetupModal from "../../components/DeleteSetupModal";
import { ConfirmDialog, FadeIn, Skeleton } from "../../components/Ux";

const pretty = (k) => k.replace(/([A-Z])/g, " $1").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

// Fields a joined setup will not let you change unless it leaves the official schedule.
const SCOPE = ["academicYear", "semesterLabel", "branch", "section"];
const FIELDS = ["name", ...SCOPE, "startDate", "endDate", "timezone", "targetPercentage"];

const norm = (k, v) => {
  if (k === "startDate" || k === "endDate") return toDateInput(v);
  if (k === "targetPercentage") return Number(v);
  return String(v ?? "");
};

// Only the fields that really changed are sent.
const diff = (setup, body) => {
  const out = {};
  FIELDS.forEach((k) => {
    if (body[k] === undefined) return;
    if (norm(k, body[k]) !== norm(k, setup[k])) out[k] = body[k];
  });
  return out;
};

const SectionTitle = ({ icon: Icon, title, text, tone = "indigo" }) => (
  <div className="flex items-start gap-3 mb-4">
    <span
      className={cx(
        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
        tone === "rose" ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-indigo-600"
      )}
    >
      <Icon className="w-5 h-5" aria-hidden="true" />
    </span>
    <div>
      <h2 className="text-[16px] sm:text-[17px] font-semibold text-[color:var(--ink)]">{title}</h2>
      {text && <p className="text-[13.5px] text-[color:var(--muted)] mt-0.5">{text}</p>}
    </div>
  </div>
);

const SettingsTab = ({ setup, onUpdated, readOnly }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshUser } = useAuth();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(null);
  const [pendingLeave, setPendingLeave] = useState(null); // changes waiting for "leave official schedule"

  const [impact, setImpact] = useState(null);
  const [impactError, setImpactError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const [dangerOpen, setDangerOpen] = useState(false);

  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState("");
  const [pubInfo, setPubInfo] = useState(null);
  const [copiedShare, setCopiedShare] = useState("");

  useEffect(() => {
    let alive = true;
    if (setup.publishedAs) {
      publicationsApi
        .get(setup.publishedAs)
        .then((d) => alive && setPubInfo(d?.publication || null))
        .catch(() => {});
    } else {
      setPubInfo(null);
    }
    return () => {
      alive = false;
    };
  }, [setup.publishedAs]);

  const publishForSharing = async () => {
    setShareBusy(true);
    setShareError("");
    try {
      const pub = await publicationsApi.publish(setup._id, { title: setup.name });
      setPubInfo(pub);
      onUpdated?.();
    } catch (e) {
      setShareError(errMsg(e, "Could not publish setup for sharing"));
    } finally {
      setShareBusy(false);
    }
  };

  const refreshShared = async () => {
    if (!pubInfo?._id) return;
    setShareBusy(true);
    setShareError("");
    try {
      const pub = await publicationsApi.refresh(pubInfo._id);
      setPubInfo(pub);
    } catch (e) {
      setShareError(errMsg(e, "Could not refresh shared setup"));
    } finally {
      setShareBusy(false);
    }
  };

  const unpublishShared = async () => {
    if (!pubInfo?._id) return;
    setShareBusy(true);
    setShareError("");
    try {
      await publicationsApi.unpublish(pubInfo._id);
      setPubInfo(null);
      onUpdated?.();
    } catch (e) {
      setShareError(errMsg(e, "Could not unpublish setup"));
    } finally {
      setShareBusy(false);
    }
  };

  const copyShareValue = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedShare(key);
      setTimeout(() => setCopiedShare(""), 1800);
    } catch {
      /* ignore */
    }
  };

  const detailsRef = useRef(null);
  const shareRef = useRef(null);
  const dangerRef = useRef(null);

  useEffect(() => {
    const sec = searchParams.get("section");
    if (sec === "share") {
      requestAnimationFrame(() => {
        shareRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      const next = new URLSearchParams(searchParams);
      next.delete("section");
      setSearchParams(next, { replace: true });
      return undefined;
    }
    if (sec !== "danger") return undefined;
    setDangerOpen(true);
    const id = requestAnimationFrame(() => {
      dangerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const next = new URLSearchParams(searchParams);
    next.delete("section");
    setSearchParams(next, { replace: true });
    return () => cancelAnimationFrame(id);
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let alive = true;
    setupsApi
      .deleteImpact(setup._id)
      .then((d) => alive && setImpact(d))
      .catch((e) => alive && setImpactError(errMsg(e, "Could not load delete preview")));
    return () => {
      alive = false;
    };
  }, [setup._id]);

  const send = async (changes, leaveOfficial) => {
    setSaving(true);
    setError("");
    setSaved(null);
    try {
      const payload = leaveOfficial ? { ...changes, leaveOfficial: true } : changes;
      const data = await setupsApi.update(setup._id, payload);
      onUpdated({ ...setup, ...pick(data, "setup") });
      setSaved(data);
      setPendingLeave(null);
    } catch (e) {
      const message = errMsg(e, "Could not save changes");
      // The server refuses scope changes on a joined setup: offer to leave the schedule.
      if (!leaveOfficial && setup.officialScheduleId && /official|leave/i.test(message)) {
        setPendingLeave(changes);
      }
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const save = async (body) => {
    setSaved(null);
    setError("");
    const changes = diff(setup, body);
    if (Object.keys(changes).length === 0) {
      setError("Nothing was changed.");
      return;
    }
    const touchesScope = SCOPE.some((k) => k in changes);
    if (setup.officialScheduleId && touchesScope) {
      setPendingLeave(changes);
      return;
    }
    setPendingLeave(null);
    await send(changes, false);
  };

  const archive = async () => {
    setArchiveBusy(true);
    setArchiveError("");
    try {
      const data = await setupsApi.archive(setup._id);
      await refreshUser();
      setArchiveOpen(false);
      onUpdated({ ...setup, ...pick(data, "setup"), status: "archived" });
    } catch (e) {
      setArchiveError(errMsg(e, "Could not archive the setup"));
    } finally {
      setArchiveBusy(false);
    }
  };

  const scrollTo = (ref) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Wait a frame so a just-opened section has its height.
    requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      ref.current?.focus({ preventScroll: true });
    });
  };

  const goToDanger = () => {
    setDangerOpen(true);
    scrollTo(dangerRef);
  };

  const impactRows = impact ? Object.entries(impact).filter(([, v]) => ["number", "boolean"].includes(typeof v)) : [];

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* ---------- jump buttons ---------- */}
      <nav aria-label="Settings sections" className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button
          type="button"
          onClick={() => scrollTo(detailsRef)}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] px-3 text-[12.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--inset)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          {readOnly ? "View details" : "Edit details"}
        </button>
        <button
          type="button"
          onClick={goToDanger}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-[color:var(--surface)] px-3 text-[12.5px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete setup
        </button>
      </nav>

      {/* ---------- details ---------- */}
      <div ref={detailsRef} tabIndex={-1} className="scroll-mt-20 focus:outline-none">
        <Card className="p-4 sm:p-6">
          <SectionTitle
            icon={SlidersHorizontal}
            title="Setup details"
            text="Changing the start or end date re-counts your classes. You will see exactly what changed."
          />

          <div className="space-y-4">
            {setup.officialScheduleId && !readOnly && (
              <div className="flex items-start gap-3 rounded-xl bg-indigo-50 border border-indigo-100 px-4 py-3 text-[13.5px] text-indigo-900">
                <Lock className="w-4 h-4 mt-0.5 shrink-0 text-indigo-600" aria-hidden="true" />
                <p>
                  This setup follows your CR&apos;s official schedule, so branch, section, semester and year are locked. You can still rename it or change dates,
                  timezone and your target. Changing the locked ones means leaving the schedule first.
                </p>
              </div>
            )}

            <Alert type="error">{error}</Alert>
            {saved && (
              <div role="status" className="oc-fade-up rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 px-4 py-3 text-[13.5px]">
                Changes saved.
              </div>
            )}
            <Warnings data={saved} />

            {pendingLeave && (
              <Alert type="warning" className="space-y-3">
                <p>
                  To change {Object.keys(pendingLeave).filter((k) => SCOPE.includes(k)).map(pretty).join(", ").toLowerCase()}, you must leave the official schedule first.
                  Your subjects and classes are kept, but updates from your CR will stop.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="danger" loading={saving} onClick={() => send(pendingLeave, true)}>
                    Leave the official schedule and save
                  </Button>
                  <Button size="sm" variant="glass" disabled={saving} onClick={() => setPendingLeave(null)}>Cancel</Button>
                </div>
              </Alert>
            )}

            {user?.campusMode === "general" ? (
              <GeneralSetupForm initial={setup} submitLabel="Save changes" loading={saving} disabled={readOnly} onSubmit={save} />
            ) : (
              <SetupForm initial={setup} submitLabel="Save changes" loading={saving} disabled={readOnly} onSubmit={save} />
            )}
          </div>
        </Card>
      </div>

      {/* ---------- share with classmates ---------- */}
      {!readOnly && !setup.sourcePublicationId && (
        <div ref={shareRef} id="share-setup" tabIndex={-1} className="scroll-mt-20 focus:outline-none">
          <Card className="p-4 sm:p-6">
          <SectionTitle
            icon={Share2}
            title="Share with classmates"
            text="Publish your subjects and weekly timetable (never your attendance) so classmates can join by code, link, or search."
          />
          {shareError && <Alert type="error" className="mb-3">{shareError}</Alert>}
          {pubInfo ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {pubInfo.shareCode && (
                  <Button
                    size="sm"
                    variant="glass"
                    onClick={() => copyShareValue("code", pubInfo.shareCode)}
                  >
                    {copiedShare === "code" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Code: {pubInfo.shareCode}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="glass"
                  onClick={() =>
                    copyShareValue("link", `${window.location.origin}/shared/${pubInfo.shareCode || pubInfo._id}`)
                  }
                >
                  {copiedShare === "link" ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  Copy share link
                </Button>
                <Button size="sm" variant="glass" disabled={shareBusy} onClick={refreshShared}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh snapshot
                </Button>
                <Button size="sm" variant="danger" disabled={shareBusy} onClick={unpublishShared}>
                  Unpublish
                </Button>
              </div>
              <p className="text-[12px] text-[color:var(--muted)]">
                Copied by {pubInfo.usedByCount || 0} student{pubInfo.usedByCount === 1 ? "" : "s"}.
              </p>
            </div>
          ) : (
            <Button variant="glass" disabled={shareBusy} onClick={publishForSharing}>
              <Share2 className="w-4 h-4" aria-hidden="true" />
              {shareBusy ? "Publishing..." : "Publish & get share code"}
            </Button>
          )}
          </Card>
        </div>
      )}

      {/* ---------- archive (when active) ---------- */}
      {!readOnly && (
        <Card className="p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[color:var(--warn-bg)] text-[color:var(--warn-icon)] flex items-center justify-center shrink-0">
                <Archive className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[16px] sm:text-[17px] font-semibold text-[color:var(--ink)]">Archive setup</h2>
                <p className="text-[13.5px] text-[color:var(--muted)] mt-0.5">
                  When the semester is over, archive it to keep attendance read-only without deleting your history.
                </p>
              </div>
            </div>
            <Button
              variant="glass"
              className="w-full sm:w-auto shrink-0"
              onClick={() => {
                setArchiveError("");
                setArchiveOpen(true);
              }}
            >
              <Archive className="w-4 h-4" aria-hidden="true" />
              Archive setup
            </Button>
          </div>
        </Card>
      )}

      {/* ---------- danger zone (collapsed by default) ---------- */}
      <div ref={dangerRef} tabIndex={-1} className="scroll-mt-20 focus:outline-none">
        <Card className="p-0 overflow-hidden !border-rose-200">
          <button
            type="button"
            onClick={() => setDangerOpen((v) => !v)}
            aria-expanded={dangerOpen}
            aria-controls="danger-zone"
            className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 text-left hover:bg-rose-50/60 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-inset"
          >
            <span className="flex items-center gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[16px] sm:text-[17px] font-semibold text-[color:var(--ink)]">Danger zone</span>
                <span className="block text-[13.5px] text-[color:var(--muted)]">Delete this setup permanently</span>
              </span>
            </span>
            <ChevronDown className={cx("w-5 h-5 shrink-0 text-[color:var(--muted)] transition-transform duration-300 motion-reduce:transition-none", dangerOpen && "rotate-180")} aria-hidden="true" />
          </button>

          {dangerOpen && (
            <FadeIn>
              <div id="danger-zone" className="px-4 sm:px-6 pb-4 sm:pb-6 pt-1 border-t border-rose-100">
                <p className="text-[13.5px] text-[color:var(--muted)] mt-4 mb-4">
                  This removes the setup and everything inside it. It cannot be undone. If you only want it out of the way, archive it from the Setups page instead.
                </p>

                <Alert type="error" className="mb-3">{impactError}</Alert>

                {!impact && !impactError && <Skeleton className="h-16 mb-5" />}

                {impactRows.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-5">
                    {impactRows.map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-[color:var(--inset)] px-3.5 py-2.5">
                        <p className="text-[18px] font-semibold text-[color:var(--ink)] leading-none tabular-nums">{typeof v === "boolean" ? (v ? "Yes" : "No") : v}</p>
                        <p className="text-[11.5px] text-[color:var(--muted)] mt-1">{pretty(k)}</p>
                      </div>
                    ))}
                  </div>
                )}

                <Button variant="danger" className="w-full sm:w-auto" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="w-4 h-4" aria-hidden="true" />Delete setup permanently
                </Button>
              </div>
            </FadeIn>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this setup?"
        confirmLabel="Archive setup"
        tone="primary"
        busy={archiveBusy}
        onConfirm={archive}
        onClose={() => setArchiveOpen(false)}
      >
        <p>
          <span className="font-semibold text-[color:var(--ink)]">{setup.name}</span> becomes read-only: you can still look at its attendance and classes, but changes are turned off.
        </p>
        <Alert type="error" className="mt-3">{archiveError}</Alert>
      </ConfirmDialog>

      <DeleteSetupModal
        setup={setup}
        impact={impact}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => navigate("/setups", { replace: true })}
      />
    </div>
  );
};

export default SettingsTab;
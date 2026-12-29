import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, Camera, ChevronDown, GraduationCap, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { changePassword } from "../api/axios";
import { collegesApi, profileApi, errMsg } from "../api/endpoints";
import { isBrowserOffline } from "../lib/offlineQueue";
import {
  BRANCHES,
  GENERAL_PROGRAM_OPTIONS,
  GENERAL_SECTION_OPTIONS,
  POPULAR_COLLEGES,
  SECTIONS,
  SECTION_HINT,
} from "../lib/academic";
import SearchSelect from "../components/SearchSelect";
import ConfirmDeleteCountdown, { DELETE_DELAY_SECONDS } from "../components/ConfirmDeleteCountdown";
import { Alert, Badge, Button, Card, Field, Modal, cx, fmtDate } from "../components/Ui";
import SyncStatusPill from "../components/SyncStatusPill";

// Fields PATCH /users/me accepts (`college` is editable for general-mode users only).
const FIELDS = [
  { name: "fullName", label: "Full name", type: "text", placeholder: "Your name", required: true },
  { name: "username", label: "Username", type: "text", placeholder: "yourname", required: true },
  { name: "mobile", label: "Mobile number", type: "tel", placeholder: "9876543210", required: true, hint: "10-digit Indian mobile number" },
  { name: "email", label: "Email", type: "email", placeholder: "you@college.edu" },
  { name: "college", label: "College", type: "text", placeholder: "Your college" },
  { name: "branch", label: "Branch", type: "text", placeholder: "CSE" },
  { name: "section", label: "Section", type: "text", placeholder: "A" },
  { name: "rollNo", label: "Roll number", type: "text", placeholder: "2023UGCS001" },
];

const fromUser = (u) =>
  Object.fromEntries(FIELDS.map((f) => [f.name, u?.[f.name] != null ? String(u[f.name]) : ""]));

const avatarOf = (u) => (typeof u?.avatar === "string" ? u.avatar : u?.avatar?.url) || "";

const roleLabel = { student: "Student", cr: "Class Representative", moderator: "Moderator", admin: "Admin" };

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";
const ICON_BOX = "w-9 h-9 rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--accent-soft)] flex items-center justify-center shrink-0";
const CARD_PAD = "p-3.5 min-[380px]:p-4 sm:p-5";

// ---------------------------------------------------------------------------

const Profile = () => {
  const { user, refreshUser, logout } = useAuth();
  const isGeneral = user?.campusMode === "general";
  const [searchParams, setSearchParams] = useSearchParams();
  const fileRef = useRef(null);
  const pwRef = useRef(null);
  const dangerRef = useRef(null);

  const [extraColleges, setExtraColleges] = useState([]);
  useEffect(() => {
    if (!isGeneral) return undefined;
    let alive = true;
    collegesApi
      .list()
      .then((list) => alive && setExtraColleges(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isGeneral]);

  const collegeOptions = useMemo(() => {
    const seen = new Map();
    for (const c of [...extraColleges, ...POPULAR_COLLEGES]) {
      const name = String(c || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!seen.has(key)) seen.set(key, name);
    }
    return [...seen.values()];
  }, [extraColleges]);

  /* ---------------- profile form ---------------- */
  const base = useMemo(() => fromUser(user), [user]);
  const [form, setForm] = useState(base);
  const [avatarFile, setAvatarFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  // Re-sync the form whenever the stored user changes (e.g. after saving)
  useEffect(() => setForm(base), [base]);

  // Local preview for a picked image
  useEffect(() => {
    if (!avatarFile) {
      setPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(avatarFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const changes = useMemo(() => {
    const out = {};
    FIELDS.forEach(({ name }) => {
      if (name === "college" && !isGeneral) return;
      const v = (form[name] ?? "").trim();
      if (v !== base[name]) out[name] = v;
    });
    return out;
  }, [form, base, isGeneral]);

  const dirty = Object.keys(changes).length > 0 || Boolean(avatarFile) || removeAvatar;

  const pickFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMsg({ type: "error", text: "Please choose an image file." });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: "error", text: "Image must be under 5 MB." });
      return;
    }
    setMsg({ type: "", text: "" });
    setRemoveAvatar(false);
    setAvatarFile(file);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg({ type: "", text: "" });
    if (isBrowserOffline()) {
      setMsg({ type: "error", text: "You're offline. Reconnect to save profile changes." });
      return;
    }

    if ("mobile" in changes) {
      const digits = changes.mobile.replace(/[\s-]/g, "").replace(/^(\+91|91)(?=\d{10}$)/, "");
      if (!/^\d{10}$/.test(digits)) {
        setMsg({ type: "error", text: "Enter a valid 10-digit mobile number." });
        return;
      }
      changes.mobile = digits;
    }

    const payload = { ...changes };
    if (removeAvatar && !avatarFile) payload.removeAvatar = "true";

    setSaving(true);
    try {
      await profileApi.update(payload, avatarFile);
      await refreshUser();
      setAvatarFile(null);
      setRemoveAvatar(false);
      setMsg({ type: "success", text: "Profile updated." });
    } catch (err) {
      setMsg({ type: "error", text: errMsg(err, "Could not update the profile") });
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setForm(base);
    setAvatarFile(null);
    setRemoveAvatar(false);
    setMsg({ type: "", text: "" });
  };

  /* ---------------- password & danger toggles ---------------- */
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwOpen, setPwOpen] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState({ type: "", text: "" });
  const [dangerOpen, setDangerOpen] = useState(false);

  useEffect(() => {
    const sec = searchParams.get("section");
    if (sec !== "password" && sec !== "danger") return undefined;
    if (sec === "password") setPwOpen(true);
    if (sec === "danger") setDangerOpen(true);
    const id = requestAnimationFrame(() => {
      const target = sec === "password" ? pwRef.current : dangerRef.current;
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const next = new URLSearchParams(searchParams);
    next.delete("section");
    setSearchParams(next, { replace: true });
    return () => cancelAnimationFrame(id);
  }, [searchParams, setSearchParams]);

  const savePassword = async (e) => {
    e.preventDefault();
    setPwMsg({ type: "", text: "" });
    if (isBrowserOffline()) {
      return setPwMsg({ type: "error", text: "You're offline. Reconnect to change your password." });
    }

    if (pw.next.length < 8) return setPwMsg({ type: "error", text: "New password must be at least 8 characters." });
    if (pw.next !== pw.confirm) return setPwMsg({ type: "error", text: "New passwords do not match." });
    if (pw.next === pw.current) return setPwMsg({ type: "error", text: "New password must differ from the current one." });

    setPwSaving(true);
    try {
      await changePassword({ currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: "", next: "", confirm: "" });
      setPwMsg({ type: "success", text: "Password changed. Other devices have been signed out." });
    } catch (err) {
      setPwMsg({ type: "error", text: errMsg(err, "Could not change the password") });
    } finally {
      setPwSaving(false);
    }
  };

  /* ---------------- delete account ---------------- */
  const [delOpen, setDelOpen] = useState(false);
  const [delStep, setDelStep] = useState("confirm"); // "confirm" | "counting" | "deleting"
  const [delError, setDelError] = useState("");

  const deleteAccount = async () => {
    setDelStep("deleting");
    setDelError("");
    try {
      await profileApi.requestDeletion();
      await logout();
    } catch (err) {
      setDelError(errMsg(err, "Could not delete the account"));
      setDelStep("confirm");
    }
  };

  /* ---------------- render ---------------- */
  const shownAvatar = removeAvatar ? "" : preview || avatarOf(user);
  const name = user?.fullName || user?.username || "Student";

  const field = (fieldName, className) => {
    const f = FIELDS.find((x) => x.name === fieldName);
    return (
      <div className={cx("min-w-0", className)}>
        <Field
          label={f.label}
          type={f.type}
          placeholder={f.placeholder}
          hint={f.hint}
          value={form[f.name]}
          onChange={set(f.name)}
          required={f.required}
          autoComplete="off"
        />
      </div>
    );
  };

  const choices = (fieldName, label, options, hint) => (
    <fieldset className="sm:col-span-2 min-w-0">
      <legend className="mb-2 text-[13px] font-medium text-[color:var(--body)]">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={form[fieldName] === o}
            onClick={() => setForm((f) => ({ ...f, [fieldName]: o }))}
            className={cx(
              "h-11 sm:h-9 min-w-11 px-3.5 rounded-xl border text-[13px] font-semibold transition-colors motion-reduce:transition-none",
              FOCUS,
              form[fieldName] === o
                ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:text-[color:var(--ink)] hover:border-[color:var(--accent)]"
            )}
          >
            {o}
          </button>
        ))}
      </div>
      {hint && <p className="mt-1.5 text-[12px] text-[color:var(--muted)]">{hint}</p>}
    </fieldset>
  );

  const groupTitle = "sm:col-span-2 text-[11.5px] font-semibold uppercase tracking-wider text-[color:var(--muted)]";
  const grid = "grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5";

  return (
    // Extra bottom space below lg keeps the last card clear of a bottom navbar.
    <div className="max-w-5xl mx-auto px-3 min-[380px]:px-3.5 sm:px-6 pt-3 pb-24 sm:pt-6 lg:pb-10">
      <header className="mb-3 sm:mb-5">
        <h1 className="text-[20px] sm:text-[24px] font-semibold tracking-tight text-[color:var(--ink)]">Your account</h1>
        <p className="text-[13px] text-[color:var(--muted)]">Update your details, photo and password.</p>
      </header>

      <div className="grid grid-cols-1 items-start gap-3 sm:gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ---------------- sidebar: identity and admin ---------------- */}
        <aside className="min-w-0 space-y-3 sm:space-y-4 lg:sticky lg:top-20">
          <Card className={CARD_PAD}>
            <div className="flex items-center gap-4 lg:flex-col lg:text-center">
              <div className="relative shrink-0">
                {shownAvatar ? (
                  <img src={shownAvatar} alt="" className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border border-[color:var(--line)]" />
                ) : (
                  <span className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[color:var(--accent)] text-white text-[30px] sm:text-[34px] font-semibold flex items-center justify-center uppercase">
                    {name.charAt(0)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  aria-label="Change photo"
                  className={cx(
                    "absolute -bottom-1 -right-1 w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[color:var(--surface)] text-[color:var(--ink)] border border-[color:var(--line)] shadow-md flex items-center justify-center hover:bg-[color:var(--inset)] transition-colors",
                    FOCUS
                  )}
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input ref={fileRef} type="file" accept="image/*" onChange={pickFile} className="hidden" />
              </div>

              <div className="min-w-0 flex-1 lg:w-full">
                <h2 className="text-[19px] font-semibold tracking-tight text-[color:var(--ink)] break-words">{name}</h2>
                <p className="text-[13px] text-[color:var(--muted)] break-all">@{user?.username}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 lg:justify-center">
                  <Badge tone="brand">{roleLabel[user?.role] || "Student"}</Badge>
                  <SyncStatusPill />
                  {(avatarOf(user) || avatarFile) && !removeAvatar && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarFile(null);
                        setRemoveAvatar(true);
                      }}
                      className={cx("min-h-9 text-[13px] text-[color:var(--bad-fg)] hover:underline rounded", FOCUS)}
                    >
                      Remove photo
                    </button>
                  )}
                  {removeAvatar && (
                    <button type="button" onClick={() => setRemoveAvatar(false)} className={cx("min-h-9 text-[13px] text-[color:var(--accent-soft)] hover:underline rounded", FOCUS)}>
                      Keep current photo
                    </button>
                  )}
                </div>
              </div>
            </div>

            {(user?.college || user?.createdAt) && (
              <dl className="mt-3 space-y-1.5 border-t border-[color:var(--line-soft)] pt-3 text-[12.5px]">
                {user?.college && (
                  <div className="flex items-start gap-2 text-[color:var(--body)]">
                    <dt className="shrink-0"><GraduationCap className="w-4 h-4 text-[color:var(--muted)]" aria-label="College" /></dt>
                    <dd className="min-w-0 break-words">{user.college}</dd>
                  </div>
                )}
                {user?.createdAt && (
                  <div className="flex items-start gap-2 text-[color:var(--muted)]">
                    <dt className="shrink-0"><CalendarDays className="w-4 h-4" aria-label="Member since" /></dt>
                    <dd>Joined {fmtDate(user.createdAt)}</dd>
                  </div>
                )}
              </dl>
            )}
          </Card>

          {user?.role === "admin" && (
            <Card className={CARD_PAD}>
              <div className="flex items-start gap-3">
                <span className={ICON_BOX}>
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[color:var(--ink)]">Admin tools</h2>
                  <p className="text-[12.5px] text-[color:var(--muted)]">Search users, change roles, reset passwords and manage account access.</p>
                </div>
              </div>
              <Link to="/admin/users" className="mt-3 block">
                <Button type="button" className="w-full">Manage users</Button>
              </Link>
            </Card>
          )}
        </aside>

        {/* ---------------- main column ---------------- */}
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <Card className={CARD_PAD}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-[17px] font-semibold text-[color:var(--ink)]">Personal details</h2>
              {dirty && <Badge tone="amber">Unsaved changes</Badge>}
            </div>

            <form onSubmit={saveProfile} className="space-y-5">
              <div className={grid}>
                <p className={groupTitle}>Basic information</p>
                {field("fullName")}
                {field("username")}
                {field("mobile")}
                {field("email")}
              </div>

              <div className={cx(grid, "border-t border-[color:var(--line-soft)] pt-4")}>
                <p className={groupTitle}>Academic</p>
                {isGeneral ? (
                  <>
                    <div className="min-w-0 sm:col-span-2">
                      <SearchSelect
                        label="College / University"
                        value={form.college}
                        onChange={(v) => setForm((f) => ({ ...f, college: v }))}
                        options={collegeOptions}
                        placeholder="Search or enter your college / university"
                        searchPlaceholder="Search college or type your college..."
                        allowCustom
                        required
                      />
                    </div>
                    {field("rollNo", "sm:col-span-2")}
                    <div className="min-w-0">
                      <SearchSelect
                        label="Degree / Branch"
                        value={form.branch}
                        onChange={(v) => setForm((f) => ({ ...f, branch: v }))}
                        options={GENERAL_PROGRAM_OPTIONS}
                        placeholder="Select degree or branch"
                        searchPlaceholder="Search B.Tech, MBBS, BBA, BCA, B.Com..."
                        required
                      />
                    </div>
                    <div className="min-w-0">
                      <SearchSelect
                        label="Section / Batch"
                        value={form.section}
                        onChange={(v) => setForm((f) => ({ ...f, section: v }))}
                        options={GENERAL_SECTION_OPTIONS}
                        placeholder="Select section or batch"
                        searchPlaceholder="Search A-Z, Batch 1-6, G1-G6, None..."
                        required
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 sm:col-span-2">
                      <Field label="College" value={user?.college || ""} disabled readOnly hint="Your college cannot be changed here." />
                    </div>
                    {field("rollNo", "sm:col-span-2")}
                    {choices("branch", "Branch", BRANCHES)}
                    {choices("section", "Section", SECTIONS, SECTION_HINT)}
                  </>
                )}
              </div>

              {/* stays in view while there is something to save or read */}
              <div
                className={cx(
                  "space-y-2",
                  (dirty || msg.text) && "sticky bottom-20 lg:bottom-4 z-10 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-2.5 shadow-lg"
                )}
              >
                <Alert type={msg.type || "info"}>{msg.text}</Alert>
                <div className="flex gap-2 sm:justify-end">
                  {dirty && (
                    <Button type="button" variant="ghost" onClick={reset} disabled={saving} className="flex-1 sm:flex-none">
                      Discard
                    </Button>
                  )}
                  <Button type="submit" loading={saving} disabled={!dirty} className="flex-1 sm:flex-none">
                    Save changes
                  </Button>
                </div>
              </div>
            </form>
          </Card>

          {/* password (collapsible) */}
          <div ref={pwRef} className="scroll-mt-20">
          <Card className={CARD_PAD}>
            <button
              type="button"
              onClick={() => setPwOpen((v) => !v)}
              aria-expanded={pwOpen}
              className={cx("w-full min-h-11 flex items-center justify-between gap-3 text-left rounded-lg", FOCUS)}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className={ICON_BOX}>
                  <KeyRound className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-[color:var(--ink)]">Change password</span>
                  <span className="block text-[12.5px] text-[color:var(--muted)]">Update your account security</span>
                </span>
              </span>
              <ChevronDown className={cx("w-5 h-5 shrink-0 text-[color:var(--muted)] transition-transform motion-reduce:transition-none", pwOpen && "rotate-180")} />
            </button>

            {pwOpen && (
              <form onSubmit={savePassword} className="mt-3 pt-4 space-y-3.5 border-t border-[color:var(--line-soft)]">
                <Alert type={pwMsg.type || "info"}>{pwMsg.text}</Alert>
                <Field label="Current password" type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />
                <div className={cx(grid, "items-start")}>
                  <Field label="New password" type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" minLength={8} required hint="At least 8 characters. Mix uppercase, numbers & symbols for strength." />
                  <Field label="Confirm new password" type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" required />
                </div>
                <div className="flex sm:justify-end">
                  <Button type="submit" loading={pwSaving} className="w-full sm:w-auto">
                    Update password
                  </Button>
                </div>
              </form>
            )}
          </Card>
          </div>

          {/* danger (collapsible) */}
          <div ref={dangerRef} className="scroll-mt-20">
          <Card className={cx(CARD_PAD, "border-[color:var(--bad-line)]")}>
            <button
              type="button"
              onClick={() => setDangerOpen((v) => !v)}
              aria-expanded={dangerOpen}
              className={cx("w-full min-h-11 flex items-center justify-between gap-3 text-left rounded-lg", FOCUS)}
            >
              <span className="flex min-w-0 items-center gap-3 text-[color:var(--bad-fg)]">
                <span className="w-9 h-9 rounded-xl border border-[color:var(--bad-line)] flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">Danger zone</span>
                  <span className="block text-[12.5px] text-[color:var(--muted)]">Deactivate or delete your account</span>
                </span>
              </span>
              <ChevronDown className={cx("w-5 h-5 shrink-0 text-[color:var(--muted)] transition-transform motion-reduce:transition-none", dangerOpen && "rotate-180")} />
            </button>

            {dangerOpen && (
              <div className="mt-3 pt-3 border-t border-[color:var(--bad-line)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-[13px] text-[color:var(--muted)]">
                  Your account is deactivated right away. If you log in again within the grace period, it is restored with your data.
                </p>
                <Button variant="danger" className="shrink-0 w-full sm:w-auto" onClick={() => { setDelStep("confirm"); setDelError(""); setDelOpen(true); }}>
                  Delete my account
                </Button>
              </div>
            )}
          </Card>
          </div>
        </div>
      </div>

      <Modal
        open={delOpen}
        onClose={() => delStep !== "deleting" && setDelOpen(false)}
        title={delStep === "confirm" ? "Delete your account?" : "Deleting your account"}
      >
        {delStep === "confirm" ? (
          <div className="space-y-4">
            <p className="text-[14px] text-[color:var(--body)]">
              Your account (<span className="font-semibold text-[color:var(--ink)] break-all">@{user?.username}</span>) will be deactivated immediately. You can restore it by logging back in within the grace period.
            </p>
            <Alert type="error">{delError}</Alert>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button variant="glass" onClick={() => setDelOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setDelError("");
                  setDelStep("counting");
                }}
              >
                Confirm delete ({DELETE_DELAY_SECONDS}s timer)
              </Button>
            </div>
          </div>
        ) : (
          <ConfirmDeleteCountdown
            seconds={DELETE_DELAY_SECONDS}
            busy={delStep === "deleting"}
            itemLabel="my account"
            onStop={() => setDelOpen(false)}
            onComplete={deleteAccount}
          />
        )}
      </Modal>
    </div>
  );
};

export default Profile;
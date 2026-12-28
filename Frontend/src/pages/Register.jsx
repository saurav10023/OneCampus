import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Building2,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  Hash,
  KeyRound,
  Mail,
  Phone,
  User,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useBackendWarmup } from "../api/warmup";
import { errMsg } from "../api/endpoints";
import { BRANCHES, BRANCH_LABELS, SECTIONS, SECTION_HINT, formatBranchLabel } from "../lib/academic";
import { AuthHero, AuthInput, AuthServerStatus, AuthTabs, FadeIn, useShake, useSubmitElapsed } from "../components/AuthKit";
import { Alert, Button, Card, cx } from "../components/Ui";

const COLLEGES = ["BIT Mesra, Ranchi"];
const STEPS = ["About you", "Your class", "Password"];

const normMobile = (v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91)(?=\d{10}$)/, "");

const strengthOf = (pw) => {
  if (!pw) return { level: 0, label: "" };
  if (pw.length < 8) return { level: 1, label: "Too short" };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length >= 12 && kinds >= 3) return { level: 4, label: "Strong" };
  if (pw.length >= 10 || kinds >= 3) return { level: 3, label: "Good" };
  return { level: 2, label: "Okay" };
};
const BAR_TONES = ["", "bg-[color:var(--bad-solid)]", "bg-[color:var(--warn-solid)]", "bg-emerald-400", "bg-[color:var(--ok-solid)]"];

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const { shaking, shake } = useShake();

  const [step, setStep] = useState(0);
  const [branchOpen, setBranchOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    mobile: "",
    email: "",
    college: COLLEGES[0],
    branch: "CSE",
    section: "A",
    rollNo: "",
    password: "",
  });
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitStartedAt, setSubmitStartedAt] = useState(0);
  const [error, setError] = useState("");
  const warmup = useBackendWarmup({ autoWarm: !user, trackElapsed: true });
  const submitElapsed = useSubmitElapsed(submitStartedAt);

  if (user) return <Navigate to="/" replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const strength = strengthOf(form.password);

  const nextStep = () => {
    setError("");
    if (step === 0) {
      if (!form.fullName.trim()) {
        shake();
        return setError("Enter your full name.");
      }
      if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(form.username.trim())) {
        shake();
        return setError("Username must be 3–30 characters (letters, numbers, _, ., -).");
      }
      const mob = normMobile(form.mobile);
      if (!/^\d{10}$/.test(mob)) {
        shake();
        return setError("Enter a valid 10-digit mobile number.");
      }
      setForm((f) => ({ ...f, mobile: mob, username: f.username.trim().toLowerCase() }));
      setStep(1);
      return;
    }
    if (step === 1) {
      if (!form.branch || !form.section) {
        shake();
        return setError("Select your branch and section.");
      }
      setStep(2);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password.length < 8) {
      shake();
      return setError("Password must be at least 8 characters.");
    }
    if (form.password !== confirmPw) {
      shake();
      return setError("Passwords do not match.");
    }

    setSaving(true);
    setSubmitStartedAt(Date.now());
    try {
      await register({
        fullName: form.fullName.trim(),
        username: form.username.trim().toLowerCase(),
        mobile: normMobile(form.mobile),
        ...(form.email.trim() ? { email: form.email.trim() } : {}),
        college: form.college,
        branch: form.branch,
        section: form.section,
        ...(form.rollNo.trim() ? { rollNo: form.rollNo.trim() } : {}),
        password: form.password,
      });
      navigate("/login", { replace: true, state: { registered: true } });
    } catch (err) {
      setError(errMsg(err, "Could not create account. Check your details and try again."));
      shake();
    } finally {
      setSaving(false);
      setSubmitStartedAt(0);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-5rem)] flex items-center py-6 sm:py-10 px-3 sm:px-6">
      <div className="w-full max-w-lg mx-auto">
        <FadeIn>
          <Card className={cx("p-5 sm:p-7", shaking && "animate-pulse")}>
            <AuthTabs current="register" />
            <AuthHero title="Create your account" subtitle="Quick 3-step sign up for BitAttend." />

            <AuthServerStatus
              status={warmup.status}
              isWarming={warmup.isWarming}
              showReadyBanner={warmup.showReadyBanner}
              elapsedSec={warmup.elapsedSec}
              onRetry={() => warmup.warmBackend({ force: true })}
            />

            {/* Animated 3-Step Indicator */}
            <div className="mb-5 space-y-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-bold text-[color:var(--ink)]">{STEPS[step]}</span>
                <span className="text-[color:var(--muted)] tabular-nums">Step {step + 1} of 3</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {STEPS.map((label, i) => (
                  <div
                    key={label}
                    className={cx(
                      "h-1.5 rounded-full transition-colors duration-300",
                      i <= step ? "bg-[color:var(--accent)]" : "bg-[color:var(--track)]"
                    )}
                  />
                ))}
              </div>
            </div>

            <form onSubmit={submit} className="space-y-4">
              {error && <Alert type="error">{error}</Alert>}

              {step === 0 && (
                <div className="space-y-3.5">
                  <AuthInput
                    label="Full name"
                    icon={User}
                    value={form.fullName}
                    onChange={set("fullName")}
                    placeholder="Saurav Kumar"
                    required
                  />
                  <AuthInput
                    label="Username"
                    icon={AtSign}
                    value={form.username}
                    onChange={set("username")}
                    placeholder="saurav_23"
                    hint="Used for login along with your mobile number"
                    required
                  />
                  <AuthInput
                    label="Mobile number"
                    icon={Phone}
                    type="tel"
                    inputMode="numeric"
                    value={form.mobile}
                    onChange={set("mobile")}
                    placeholder="9876543210"
                    required
                  />
                  <AuthInput
                    label="Email (optional)"
                    icon={Mail}
                    type="email"
                    value={form.email}
                    onChange={set("email")}
                    placeholder="you@example.com"
                  />
                  <Button type="button" onClick={nextStep} className="w-full">
                    Continue <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <label className="block">
                    <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">College</span>
                    <div className="relative flex items-center">
                      <Building2 className="w-4 h-4 text-[color:var(--muted)] absolute left-3.5 pointer-events-none" />
                      <select
                        value={form.college}
                        onChange={set("college")}
                        className="w-full h-11 pl-10 pr-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[14px] text-[color:var(--ink)]"
                      >
                        {COLLEGES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </label>

                  <div>
                    <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">Branch</span>
                    <button
                      type="button"
                      aria-expanded={branchOpen}
                      onClick={() => setBranchOpen((o) => !o)}
                      className="w-full min-h-11 px-3.5 py-2 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-left flex items-center justify-between gap-2.5 hover:border-[color:var(--accent)] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <GraduationCap className="w-4 h-4 shrink-0 text-[color:var(--muted)]" />
                        <span className={cx("text-[14px] truncate", form.branch ? "font-medium text-[color:var(--ink)]" : "text-[color:var(--muted)]")}>
                          {form.branch ? formatBranchLabel(form.branch) : "Select your branch"}
                        </span>
                      </span>
                      <ChevronDown className={cx("w-4 h-4 shrink-0 text-[color:var(--muted)] transition-transform", branchOpen && "rotate-180")} />
                    </button>

                    {branchOpen && (
                      <div className="mt-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-1.5 space-y-1 max-h-60 overflow-y-auto">
                        {BRANCHES.map((b) => {
                          const selected = form.branch === b;
                          return (
                            <button
                              key={b}
                              type="button"
                              onClick={() => {
                                setForm((f) => ({ ...f, branch: b }));
                                setBranchOpen(false);
                              }}
                              className={cx(
                                "w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors",
                                selected
                                  ? "bg-[color:var(--accent)] text-white"
                                  : "text-[color:var(--body)] hover:bg-[color:var(--surface)] hover:text-[color:var(--ink)]"
                              )}
                            >
                              <span className="text-[13.5px] font-medium truncate">{BRANCH_LABELS[b] || b}</span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={cx(
                                    "px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wide",
                                    selected ? "bg-white/20 text-white" : "bg-[color:var(--surface)] text-[color:var(--muted)]"
                                  )}
                                >
                                  {b}
                                </span>
                                {selected && <Check className="w-3.5 h-3.5" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">Section</span>
                    <div className="grid grid-cols-4 gap-2">
                      {SECTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, section: sec }))}
                          className={cx(
                            "h-10 rounded-xl border text-[14px] font-bold transition-all",
                            form.section === sec
                              ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                              : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:text-[color:var(--ink)]"
                          )}
                        >
                          {sec}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[12px] text-[color:var(--muted)]">{SECTION_HINT}</p>
                  </div>

                  <AuthInput
                    label="Roll number (optional)"
                    icon={Hash}
                    value={form.rollNo}
                    onChange={set("rollNo")}
                    placeholder="BTECH/10001/23"
                  />

                  <div className="flex gap-2.5">
                    <Button type="button" variant="glass" onClick={() => setStep(0)} className="flex-1">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </Button>
                    <Button type="button" onClick={nextStep} className="flex-[2]">
                      Continue <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <AuthInput
                    label="Password"
                    icon={KeyRound}
                    type={showPw ? "text" : "password"}
                    value={form.password}
                    onChange={set("password")}
                    placeholder="At least 8 characters"
                    required
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? "Hide password" : "Show password"}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)]"
                      >
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    }
                  />

                  {form.password && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((lvl) => (
                          <div
                            key={lvl}
                            className={cx(
                              "h-1.5 rounded-full transition-colors",
                              strength.level >= lvl ? BAR_TONES[strength.level] : "bg-[color:var(--track)]"
                            )}
                          />
                        ))}
                      </div>
                      <p className="text-[12px] text-[color:var(--muted)]">Strength: {strength.label}</p>
                    </div>
                  )}

                  <AuthInput
                    label="Confirm password"
                    icon={KeyRound}
                    type={showPw ? "text" : "password"}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="Re-enter password"
                    required
                  />

                  <div className="flex gap-2.5 pt-1">
                    <Button type="button" variant="glass" onClick={() => setStep(1)} disabled={saving} className="flex-1">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </Button>
                    <Button type="submit" loading={saving} className="flex-[2]">
                      {!saving && <Check className="w-4 h-4" />}
                      {saving
                        ? submitElapsed >= 8
                          ? warmup.isWarm
                            ? `Creating account (${submitElapsed}s)...`
                            : `Starting workspace (${submitElapsed}s)...`
                          : submitElapsed >= 2 && !warmup.isWarm
                            ? "Connecting..."
                            : "Creating account..."
                        : "Create account"}
                    </Button>
                  </div>
                  {saving && submitElapsed >= 3 && !warmup.isWarm && (
                    <p className="text-center text-[12px] text-[color:var(--muted)]">
                      Hang tight — starting up your workspace. No need to refresh.
                    </p>
                  )}
                </div>
              )}
            </form>

            <div className="mt-5 pt-4 border-t border-[color:var(--line-soft)] flex items-center justify-between text-[13px] text-[color:var(--muted)]">
              <span>
                Already have an account?{" "}
                <Link to="/login" className="font-semibold text-[color:var(--accent-soft)] hover:underline">
                  Log in
                </Link>
              </span>
              <Link to="/support" className="hover:text-[color:var(--ink)]">
                Support
              </Link>
            </div>
          </Card>
        </FadeIn>
      </div>
    </div>
  );
}

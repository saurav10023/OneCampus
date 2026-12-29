import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Building2,
  Check,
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
import { collegesApi, errMsg } from "../api/endpoints";
import {
  BRANCHES,
  BRANCH_LABELS,
  GENERAL_PROGRAM_OPTIONS,
  GENERAL_SECTION_OPTIONS,
  POPULAR_COLLEGES,
  SECTIONS,
  SECTION_HINT,
} from "../lib/academic";
import SearchSelect from "../components/SearchSelect";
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
  const [campusMode, setCampusMode] = useState("bit_mesra");
  const [extraColleges, setExtraColleges] = useState([]);

  useEffect(() => {
    let alive = true;
    collegesApi
      .list()
      .then((list) => alive && setExtraColleges(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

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
  const branchOptions = useMemo(
    () => BRANCHES.map((b) => ({ value: b, label: BRANCH_LABELS[b] ? `${BRANCH_LABELS[b]} (${b})` : b })),
    []
  );

  const [form, setForm] = useState({
    fullName: "",
    username: "",
    mobile: "",
    email: "",
    college: COLLEGES[0],
    branch: "",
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

  const formRef = useRef(null);

  // Mouse/keyboard devices only: focusing on touch would pop up the keyboard
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) {
      formRef.current?.querySelector("input")?.focus({ preventScroll: true });
    }
  }, [step]);

  useEffect(() => {
    if (error) formRef.current?.querySelector("[data-error]")?.scrollIntoView({ block: "nearest" });
  }, [error]);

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
      if (campusMode === "general" && !form.college.trim()) {
        shake();
        return setError("Enter your college or university name.");
      }
      if (!form.branch.trim() || !form.section.trim()) {
        shake();
        return setError("Enter or select your branch and section.");
      }
      setStep(2);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (step < 2) return nextStep(); // Enter key moves to the next step
    if (saving) return;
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
        campusMode,
        college: campusMode === "bit_mesra" ? COLLEGES[0] : form.college.trim(),
        branch: form.branch.trim(),
        section: form.section.trim(),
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
    <div className="min-h-[calc(100dvh-5rem)] flex items-start sm:items-center py-2 sm:py-6 px-2 sm:px-6">
      <div className="w-full max-w-md lg:max-w-4xl mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-10 lg:items-center">
        <aside className="hidden lg:block">
          <h2 className="text-2xl font-bold tracking-tight text-[color:var(--ink)]">Join BitAttend</h2>
          <p className="mt-1.5 text-sm text-[color:var(--muted)]">Three short steps and you're in.</p>
          <ol className="mt-6 space-y-3">
            {STEPS.map((label, i) => (
              <li key={label} aria-current={i === step ? "step" : undefined} className="flex items-center gap-3">
                <span
                  className={cx(
                    "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold",
                    i <= step ? "bg-[color:var(--accent)] text-white" : "bg-[color:var(--track)] text-[color:var(--muted)]"
                  )}
                >
                  {i < step ? <Check className="w-4 h-4" /> : i + 1}
                </span>
                <span className={i === step ? "text-sm font-semibold text-[color:var(--ink)]" : "text-sm text-[color:var(--muted)]"}>{label}</span>
              </li>
            ))}
          </ol>
        </aside>
        <FadeIn>
          <Card className={cx("p-4 sm:p-5", shaking && "animate-pulse")}>
            <AuthTabs current="register" />
            <AuthHero title="Create your account" subtitle="3 quick steps." />

            <AuthServerStatus
              status={warmup.status}
              isWarming={warmup.isWarming}
              showReadyBanner={warmup.showReadyBanner}
              elapsedSec={warmup.elapsedSec}
              onRetry={() => warmup.warmBackend({ force: true })}
            />

            {/* Animated 3-Step Indicator */}
            <div className="mb-3 space-y-1.5 lg:hidden">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-bold text-[color:var(--ink)]">{STEPS[step]}</span>
                <span className="text-[color:var(--muted)] tabular-nums">Step {step + 1} of 3</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {STEPS.map((label, i) => (
                  <div
                    key={label}
                    className={cx(
                      "h-1 rounded-full transition-colors duration-300",
                      i <= step ? "bg-[color:var(--accent)]" : "bg-[color:var(--track)]"
                    )}
                  />
                ))}
              </div>
            </div>

            <form
              ref={formRef}
              onSubmit={submit}
              className="space-y-3 [&_input]:min-h-11 [&_input]:text-base sm:[&_input]:min-h-10 sm:[&_input]:text-[13.5px]"
            >
              {error && (
                <div data-error role="alert">
                  <Alert type="error">{error}</Alert>
                </div>
              )}

              {step === 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <AuthInput
                    label="Full name"
                    icon={User}
                    value={form.fullName}
                    onChange={set("fullName")}
                    autoComplete="name"
                    placeholder="Saurav Kumar"
                    required
                  />
                  <AuthInput
                    label="Username"
                    icon={AtSign}
                    value={form.username}
                    onChange={set("username")}
                    autoComplete="username"
                    autoCapitalize="none"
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
                    autoComplete="tel"
                    placeholder="9876543210"
                    required
                  />
                  <AuthInput
                    label="Email (optional)"
                    icon={Mail}
                    type="email"
                    value={form.email}
                    onChange={set("email")}
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                  <Button type="submit" className="w-full min-h-11 sm:min-h-10 sm:col-span-2">
                    Continue <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-3">
                  <div>
                    <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">Campus mode</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCampusMode("bit_mesra");
                          setForm((f) => ({
                            ...f,
                            college: COLLEGES[0],
                            branch: BRANCHES.includes(f.branch) ? f.branch : "",
                            section: SECTIONS.includes(f.section) ? f.section : "A",
                          }));
                        }}
                        className={cx(
                          "min-h-11 sm:min-h-9 px-3 rounded-xl border text-[13px] font-semibold transition-all",
                          campusMode === "bit_mesra"
                            ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                            : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:text-[color:var(--ink)]"
                        )}
                      >
                        BIT Mesra, Ranchi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCampusMode("general");
                          setForm((f) => ({
                            ...f,
                            college: f.college === COLLEGES[0] ? "" : f.college,
                            section: "None",
                          }));
                        }}
                        className={cx(
                          "min-h-11 sm:min-h-9 px-3 rounded-xl border text-[13px] font-semibold transition-all",
                          campusMode === "general"
                            ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                            : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:text-[color:var(--ink)]"
                        )}
                      >
                        Other College
                      </button>
                    </div>
                  </div>

                  {campusMode === "bit_mesra" ? (
                    <>
                      <SearchSelect
                        label="Branch"
                        icon={GraduationCap}
                        value={form.branch}
                        onChange={(v) => setForm((f) => ({ ...f, branch: v }))}
                        options={branchOptions}
                        placeholder="Select your branch"
                        searchPlaceholder="Type branch name or code..."
                        required
                      />

                      <div>
                        <span className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">Section</span>
                        <div className="grid grid-cols-4 gap-2">
                          {SECTIONS.map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => setForm((f) => ({ ...f, section: sec }))}
                              aria-pressed={form.section === sec}
                              className={cx(
                                "h-11 sm:h-9 rounded-lg border text-[13px] font-bold transition-all",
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
                    </>
                  ) : (
                    <>
                      <SearchSelect
                        label="College / University"
                        icon={Building2}
                        value={form.college}
                        onChange={(v) => setForm((f) => ({ ...f, college: v }))}
                        options={collegeOptions}
                        placeholder="Search or enter your college / university"
                        searchPlaceholder="Search IIT, NIT, DU, AIIMS, VIT, or type your college..."
                        allowCustom
                        required
                      />

                      <SearchSelect
                        label="Degree / Branch"
                        icon={GraduationCap}
                        value={form.branch}
                        onChange={(v) => setForm((f) => ({ ...f, branch: v }))}
                        options={GENERAL_PROGRAM_OPTIONS}
                        placeholder="Select your degree or branch"
                        searchPlaceholder="Search B.Tech, MBBS, BBA, BCA, B.Com, LLB, B.Sc, MBA..."
                        required
                      />

                      <SearchSelect
                        label="Section / Batch"
                        icon={Hash}
                        value={form.section}
                        onChange={(v) => setForm((f) => ({ ...f, section: v }))}
                        options={GENERAL_SECTION_OPTIONS}
                        placeholder="Select section or batch"
                        searchPlaceholder="Search A-Z, Batch 1-6, G1-G6, Morning, None..."
                        hint="If your class has no section, choose None."
                        required
                      />
                    </>
                  )}

                  <AuthInput
                    label="Roll number (optional)"
                    icon={Hash}
                    value={form.rollNo}
                    onChange={set("rollNo")}
                    placeholder="BTECH/10001/23"
                  />

                  <div className="flex gap-2.5 sticky bottom-0 z-10 -mx-4 px-4 py-2.5 bg-[color:var(--surface)] backdrop-blur-xl sm:static sm:mx-0 sm:p-0 sm:bg-transparent sm:backdrop-blur-none">
                    <Button type="button" variant="glass" onClick={() => setStep(0)} className="flex-1 min-h-11 sm:min-h-10">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </Button>
                    <Button type="submit" className="flex-[2] min-h-11 sm:min-h-10">
                      Continue <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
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
                        className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)]"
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
                              "h-1 rounded-full transition-colors",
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

                  <div className="flex gap-2.5 sticky bottom-0 z-10 -mx-4 px-4 py-2.5 bg-[color:var(--surface)] backdrop-blur-xl sm:static sm:mx-0 sm:p-0 sm:bg-transparent sm:backdrop-blur-none">
                    <Button type="button" variant="glass" onClick={() => setStep(1)} disabled={saving} className="flex-1 min-h-11 sm:min-h-10">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </Button>
                    <Button type="submit" loading={saving} className="flex-[2] min-h-11 sm:min-h-10">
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

            <div className="mt-3 pt-3 border-t border-[color:var(--line-soft)] flex items-center justify-between text-[13px] text-[color:var(--muted)]">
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
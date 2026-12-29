import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { setupsApi, errMsg, pick } from "../api/endpoints";
import { Alert, Button, cx } from "../components/Ui";
import SetupForm from "../components/SetupForm";
import GeneralSetupForm from "../components/GeneralSetupForm";
import OfficialJoin from "../components/OfficialJoin";

const STEPS = [
  { title: "Create your setup", hint: "Start by choosing your semester." },
  { title: "Join your class", hint: "Use your CR's timetable, or skip for now." },
];

// One slim row (back, title, step count) over a two-part progress line.
const TopBar = ({ step, showBack }) => (
  <header className="mb-3">
    <div className="flex items-center gap-2">
      {showBack && (
        <Link
          to="/setups"
          aria-label="Back to setups"
          className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--muted)] hover:bg-[color:var(--inset)] hover:text-[color:var(--ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[18px] sm:text-[20px] font-semibold tracking-tight leading-tight text-[color:var(--ink)]">{STEPS[step].title}</h1>
        <p className="truncate text-[12.5px] text-[color:var(--muted)]">{STEPS[step].hint}</p>
      </div>
      <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--muted)]">
        Step {step + 1} of {STEPS.length}
      </span>
    </div>
    <div className="mt-2 grid grid-cols-2 gap-1.5" aria-hidden="true">
      {STEPS.map((s, i) => (
        <span key={s.title} className={cx("h-1 rounded-full", i <= step ? "bg-[#4F46E5]" : "bg-[color:var(--line)]")} />
      ))}
    </div>
  </header>
);

const Onboarding = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  // Someone who already has a current setup is adding another semester, not signing up.
  const [returning] = useState(() => Boolean(user?.activeSetupId)); // fixed on first render

  const [step, setStep] = useState(0);
  const [setupId, setSetupId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Start each step at the top, and bring a server error into view.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [step, error]);

  const create = async (body) => {
    setSaving(true);
    setError("");
    try {
      const data = await setupsApi.create(body);
      const created = pick(data, "setup");
      await setupsApi.activate(created._id).catch(() => {}); // already active is fine
      await refreshUser().catch(() => {}); // the setup exists, so don't send them back to create it again
      setSetupId(created._id);
      setStep(1);
    } catch (e) {
      setError(
        e?.response?.status === 409
          ? `${errMsg(e).replace(/[.\s]+$/, "")}. To replace it, tick "Archive my previous active setup" and try again.`
          : errMsg(e, "We couldn't create your setup. Please check the details and try again.")
      );
    } finally {
      setSaving(false);
    }
  };

  const finish = () => navigate("/", { replace: true });

  return (
    <div className="max-w-xl mx-auto px-3 sm:px-6 pt-3 pb-24 sm:pt-6 lg:pb-8">
      <TopBar step={step} showBack={returning && step === 0} />

      {step === 0 && (
        <>
          {user?.campusMode === "general" && (
            <div className="mb-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div>
                <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">
                  Already have a classmate&apos;s share code or link?
                </p>
                <p className="text-[12.5px] text-[color:var(--muted)]">
                  Skip manual setup and copy their timetable in one click.
                </p>
              </div>
              <Link
                to="/shared"
                className="shrink-0 inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl bg-[color:var(--accent)] text-white text-[13px] font-semibold"
              >
                Join by code / search
              </Link>
            </div>
          )}
          <Alert type="error" className="mb-3">{error}</Alert>
          {user?.campusMode === "general" ? (
            <GeneralSetupForm
              initial={{ branch: user?.branch, section: user?.section }}
              ownerName={user?.fullName?.split(/\s+/)[0]}
              submitLabel="Create setup and continue"
              loading={saving}
              allowArchivePrevious
              onSubmit={create}
            />
          ) : (
            <SetupForm
              initial={{ branch: user?.branch, section: user?.section }}
              submitLabel="Create setup and continue"
              loading={saving}
              allowArchivePrevious
              onSubmit={create}
            />
          )}
        </>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <Alert type="success">Your setup is ready.</Alert>
          {user?.campusMode === "general" ? (
            <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-4 space-y-3">
              <p className="text-[14px] font-semibold text-[color:var(--ink)]">Import a classmate&apos;s timetable</p>
              <p className="text-[13px] text-[color:var(--muted)]">
                Have a share code or link from someone in your college, or want to search shared setups?
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/shared"
                  className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#4F46E5] text-white text-[13.5px] font-semibold hover:bg-[#4338CA] transition-colors"
                >
                  Browse or join by code
                </Link>
                <Button variant="glass" onClick={finish}>
                  Add subjects myself
                </Button>
              </div>
            </div>
          ) : (
            <>
              <OfficialJoin setupId={setupId} onJoined={finish} autoContinue />
              <div className="border-t border-[color:var(--line)] pt-3">
                <Button variant="glass" className="w-full" onClick={finish}>
                  Skip for now
                </Button>
                <p className="mt-1.5 text-center text-[12px] text-[color:var(--muted)]">You can add subjects and classes yourself later.</p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default Onboarding;
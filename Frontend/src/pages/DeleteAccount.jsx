import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, LogIn, ShieldAlert, Smartphone, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { errMsg, profileApi } from "../api/endpoints";
import ConfirmDeleteCountdown, { DELETE_DELAY_SECONDS } from "../components/ConfirmDeleteCountdown";
import { Alert, Button, Card, PageHeader } from "../components/Ui";

const SUPPORT_EMAIL = "sauravsonu216@gmail.com";
const WHATSAPP_NUMBER = "919801733223";
const WHATSAPP_DISPLAY = "+91 98017 33223";

export default function DeleteAccount() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [delStep, setDelStep] = useState("confirm"); // "confirm" | "counting" | "deleting"
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleDelete = async () => {
    if (!user) return;
    setDelStep("deleting");
    setError("");
    try {
      await profileApi.requestDeletion();
      await logout();
      setDone(true);
    } catch (err) {
      setError(errMsg(err, "Could not delete the account."));
      setDelStep("confirm");
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-5">
      <PageHeader
        title="Delete BitAttend Account"
        subtitle="Deactivate your BitAttend account and remove access to your profile and attendance data."
      />

      {done ? (
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] text-[color:var(--ok-icon)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Account scheduled for deletion</h2>
              <p className="text-[13.5px] text-[color:var(--muted)]">
                Your account has been deactivated immediately and you have been signed out.
              </p>
            </div>
          </div>
          <p className="text-[13.5px] leading-relaxed text-[color:var(--body)]">
            If you change your mind, logging back in within the 10-day grace period restores your account. After 10
            days, your account can no longer be restored.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/" className="text-[13.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
              Return to Home
            </Link>
            <Link to="/privacy" className="text-[13.5px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]">
              View Privacy Policy
            </Link>
          </div>
        </Card>
      ) : user ? (
        <Card className="p-5 sm:p-6 space-y-4 border border-[color:var(--bad-line)]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[color:var(--bad-bg)] border border-[color:var(--bad-line)] text-[color:var(--bad-fg)] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Signed in as @{user.username}</h2>
              <p className="text-[13.5px] text-[color:var(--muted)] mt-0.5">
                Confirm your username below to deactivate your account immediately.
              </p>
            </div>
          </div>

          {error && <Alert type="error">{error}</Alert>}

          {delStep === "confirm" ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setError("");
                  setDelStep("counting");
                }}
              >
                <Trash2 className="w-4 h-4" />
                Confirm delete ({DELETE_DELAY_SECONDS}s timer)
              </Button>
              <Link to="/profile" className="text-[13.5px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]">
                Cancel and go to Profile
              </Link>
            </div>
          ) : (
            <ConfirmDeleteCountdown
              seconds={DELETE_DELAY_SECONDS}
              busy={delStep === "deleting"}
              itemLabel="my account"
              onStop={() => setDelStep("confirm")}
              onComplete={handleDelete}
            />
          )}
        </Card>
      ) : (
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] flex items-center justify-center shrink-0">
              <LogIn className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Delete your account online</h2>
              <p className="text-[13.5px] leading-relaxed text-[color:var(--body)]">
                Sign in with your BitAttend username or mobile number to verify ownership and delete your account right
                here.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => navigate("/login", { state: { from: { pathname: "/delete-account" } } })}
            >
              <LogIn className="w-4 h-4" />
              Log in to delete account
            </Button>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("BitAttend Account Deletion Request")}&body=${encodeURIComponent("Username or mobile number:")}`}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[color:var(--ink)] text-[14px] font-semibold hover:bg-[color:var(--hover)] transition-colors"
            >
              Email ({SUPPORT_EMAIL})
            </a>
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                "Hi BitAttend, I want to request deletion of my BitAttend account.\n\nUsername or mobile number:"
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[color:var(--ink)] text-[14px] font-semibold hover:bg-[color:var(--hover)] transition-colors"
            >
              Request via WhatsApp ({WHATSAPP_DISPLAY}) <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </Card>
      )}

      <Card className="p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-[color:var(--accent-soft)]" />
          <h2 className="text-[16px] font-bold text-[color:var(--ink)]">How to delete inside the BitAttend Android app</h2>
        </div>
        <ol className="space-y-1.5 text-[13.5px] text-[color:var(--body)] list-decimal pl-5">
          <li>Open the BitAttend app and sign in to your account.</li>
          <li>Open the navigation menu and tap <strong>Profile</strong>.</li>
          <li>Scroll to <strong>Delete account</strong>, expand it, and tap <strong>Delete my account</strong>.</li>
          <li>Click <strong>Confirm delete</strong> and let the 3-second safety timer finish (or tap <strong>Stop</strong> to cancel).</li>
        </ol>
      </Card>

      <Card className="p-5 sm:p-6 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-[color:var(--warn-icon)]" />
          <h2 className="text-[16px] font-bold text-[color:var(--ink)]">What happens to your data</h2>
        </div>
        <ul className="space-y-1.5 text-[13.5px] leading-relaxed text-[color:var(--body)] list-disc pl-5">
          <li>Your account, profile (name, username, mobile, email, roll number, avatar), setups, subjects, timetables, and attendance logs become inaccessible immediately.</li>
          <li>A 10-day grace period allows accidental deletions to be reversed by signing back in.</li>
          <li>After 10 days, the account is permanently unrecoverable.</li>
        </ul>
      </Card>
    </div>
  );
}

import { Link } from "react-router-dom";
import { ArrowRight, Database, Lock, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { Card, PageHeader } from "../components/Ui";

const LAST_UPDATED = "December 23, 2026";
const SUPPORT_EMAIL = "sauravsonu216@gmail.com";
const WHATSAPP_NUMBER = "919801733223";
const WHATSAPP_DISPLAY = "+91 98017 33223";

const SECTIONS = [
  {
    icon: Database,
    title: "1. Information We Collect",
    items: [
      "Account information you provide when registering or updating your profile: full name, username, mobile number, password (stored hashed), college, branch, section, and optional email address, roll number, and profile photo.",
      "Academic and attendance data you create or connect: semester setups, subjects, weekly timetables, attendance marks, skip planner targets, calendar holidays/events, and Class Representative (CR) Studio schedule items.",
      "Uploaded images: profile photos you upload (hosted securely via Cloudinary) and timetable or holiday images you choose to import.",
    ],
  },
  {
    icon: Smartphone,
    title: "2. Permissions & Optional Third-Party Processing",
    items: [
      "Network access: required to sync your account, timetable, official CR schedules, and attendance records with the BitAttend backend over HTTPS.",
      "Photo Library access: requested only when you tap to select a profile picture or import a timetable/holiday screenshot. We do not access your photos in the background.",
      "Optional Gemini Vision import: if you choose image extraction with a Gemini API key, only the selected timetable/holiday image is sent to Google's Gemini API for text extraction.",
      "Local device storage: session tokens, cached schedules, and (if you opt in) saved sign-in profiles are stored locally on your device and cleared when you log out or uninstall.",
    ],
  },
  {
    icon: Lock,
    title: "3. How We Use & Share Your Information",
    items: [
      "We use your data solely to operate BitAttend: authenticating your account, calculating attendance percentages and skip plans, and syncing published timetables with students in the matching college, branch, and section.",
      "We do not sell your personal information, rent it to advertisers, or display third-party behavioral ads.",
      "Profile details you share inside official schedules or shared setups are only used within the campus workflow you choose to join.",
    ],
  },
  {
    icon: Trash2,
    title: "4. Data Retention & Account Deletion",
    items: [
      "You can deactivate and delete your account at any time inside the BitAttend app (Profile -> Delete account) or on the web at our Account Deletion page.",
      "When you request deletion, your account is deactivated immediately. You have a 10-day grace period during which logging back in restores your account; after the grace period, the account can no longer be restored.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "5. Security & Contact",
    items: [
      "All network communication in release builds uses HTTPS encryption in transit, and account passwords are never stored in plain text on our servers.",
      `If you have privacy questions or need help with your data, email ${SUPPORT_EMAIL}, message BitAttend support on WhatsApp (${WHATSAPP_DISPLAY}), or visit the Support page.`,
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-5">
      <PageHeader
        title="Privacy Policy"
        subtitle={`How BitAttend collects, uses, and protects your information. Last updated ${LAST_UPDATED}.`}
      />

      <Card className="p-5 sm:p-6 space-y-3">
        <p className="text-[14px] leading-relaxed text-[color:var(--body)]">
          BitAttend helps college students track attendance, manage timetables, and sync official Class Representative
          schedules. This Privacy Policy applies to the BitAttend Android app (<code className="text-[13px]">com.bitattend.app</code>)
          and the BitAttend web application.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            to="/delete-account"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[color:var(--accent-soft)] hover:underline"
          >
            Request account deletion <ArrowRight className="w-4 h-4" />
          </Link>
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("BitAttend Privacy Inquiry")}`}
            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]"
          >
            {SUPPORT_EMAIL}
          </a>
          <a
            href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi BitAttend, I have a privacy question.")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]"
          >
            WhatsApp ({WHATSAPP_DISPLAY})
          </a>
        </div>
      </Card>

      <div className="space-y-4">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <Card key={sec.title} className="p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <h2 className="text-[17px] font-bold text-[color:var(--ink)]">{sec.title}</h2>
              </div>
              <ul className="space-y-2 pl-1">
                {sec.items.map((item) => (
                  <li key={item} className="text-[13.5px] leading-relaxed text-[color:var(--body)] flex gap-2">
                    <span className="text-[color:var(--accent-soft)] font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

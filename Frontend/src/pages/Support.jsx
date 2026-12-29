import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ExternalLink, HelpCircle, LifeBuoy, Mail, Megaphone, MessageCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Card, PageHeader, cx } from "../components/Ui";

const SUPPORT_EMAIL = "sauravsonu216@gmail.com";
const WHATSAPP_NUMBER = "919801733223";
const WHATSAPP_DISPLAY = "+91 98017 33223";

const waLink = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

const FAQS = [
  {
    q: "How do I join my Class Representative's official schedule?",
    a: "Go to Official (or your setup's Official Schedule tab). If a CR has published a timetable matching your branch and section, you'll see a banner to preview and connect it.",
  },
  {
    q: "What happens if I match my college ERP attendance?",
    a: "Matching ERP stores the exact offset between BitAttend and your college portal as extra class units so both percentages match immediately. If you backfill old classes afterwards, run Correct attendance again.",
  },
  {
    q: "How does 'Don't count' differ from 'Absent'?",
    a: "'Don't count' removes the lecture from both attended and held totals (as if that class wasn't conducted). 'Absent' increases held without increasing attended, lowering your percentage.",
  },
  {
    q: "How do I become a Class Representative (CR)?",
    a: "Log in and open CR Studio from the navigation bar, then click 'Request a role' and select your branch and section. An admin reviews requests quickly.",
  },
];

export default function Support() {
  const { user } = useAuth();
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-5">
      <PageHeader
        title="Help & Support"
        subtitle="Get quick help on WhatsApp, report a bug, or browse common questions."
      />

      <div className="grid sm:grid-cols-2 gap-4">
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <span className="w-10 h-10 rounded-xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] text-[color:var(--ok-icon)] flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </span>
            <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Chat on WhatsApp</h2>
            <p className="text-[13.5px] text-[color:var(--muted)] leading-relaxed">
              Message BitAttend support directly ({WHATSAPP_DISPLAY}) for quick account or timetable help.
            </p>
          </div>
          <a
            href={waLink("Hi BitAttend, I need some help with my account.")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[color:var(--ok-btn)] text-white text-[13.5px] font-semibold hover:brightness-95 transition-all"
          >
            Open WhatsApp chat <ExternalLink className="w-4 h-4" />
          </a>
        </Card>

        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <span className="w-10 h-10 rounded-xl bg-[color:var(--warn-bg)] border border-[color:var(--warn-line)] text-[color:var(--warn-icon)] flex items-center justify-center">
              <LifeBuoy className="w-5 h-5" />
            </span>
            <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Report a problem</h2>
            <p className="text-[13.5px] text-[color:var(--muted)] leading-relaxed">
              Found a wrong class, display issue, or bug? Send a pre-filled report template.
            </p>
          </div>
          <a
            href={waLink(
              `Hi BitAttend, I want to report a problem.\n\nAccount: ${user?.username || "not signed in"}\nPage / screen:\nWhat happened:`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[color:var(--ink)] text-[13.5px] font-semibold hover:bg-[color:var(--hover)] transition-colors"
          >
            Send bug report <ExternalLink className="w-4 h-4" />
          </a>
        </Card>
      </div>

      {user && (
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[color:var(--violet-bg)] border border-[color:var(--violet-line)] text-[color:var(--violet-icon)] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15.5px] font-bold text-[color:var(--ink)]">Are you a Class Representative?</h3>
              <p className="text-[13px] text-[color:var(--muted)]">Request CR access to publish official timetables for your batch.</p>
            </div>
          </div>
          <Link
            to="/cr-studio"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[color:var(--accent)] text-white text-[13.5px] font-semibold hover:bg-[color:var(--accent-hover)] transition-colors"
          >
            Open CR Studio
          </Link>
        </Card>
      )}

      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[color:var(--accent-soft)]" />
          <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Frequently asked questions</h2>
        </div>

        <div className="space-y-2">
          {FAQS.map((f, i) => {
            const on = openIdx === i;
            return (
              <div key={f.q} className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIdx(on ? -1 : i)}
                  aria-expanded={on}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left"
                >
                  <span className="text-[14px] font-semibold text-[color:var(--ink)]">{f.q}</span>
                  <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] shrink-0 transition-transform", on && "rotate-180")} />
                </button>
                {on && <p className="px-4 pb-4 text-[13.5px] leading-relaxed text-[color:var(--body)]">{f.a}</p>}
              </div>
            );
          })}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[color:var(--muted)]">
          <div className="flex items-center gap-2">
            <Mail className="w-3.5 h-3.5" />
            <span>
              Support email:{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-[color:var(--ink)] hover:underline">
                {SUPPORT_EMAIL}
              </a>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="font-semibold text-[color:var(--accent-soft)] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/delete-account" className="font-semibold text-[color:var(--accent-soft)] hover:underline">
              Delete Account
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}

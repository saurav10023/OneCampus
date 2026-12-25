import {
  AlertTriangle,
  Archive,
  BarChart3,
  BookOpen,
  Calculator,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coffee,
  Compass,
  EyeOff,
  GraduationCap,
  Grid3X3,
  HelpCircle,
  Home,
  ImagePlus,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  List,
  ListPlus,
  LogIn,
  Megaphone,
  Plus,
  RefreshCw,
  Scale,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  User,
  UserCog,
  UserPlus,
} from "lucide-react";
import {
  getCachedActiveSetup,
  hydrateActiveSetup,
  resolveActiveSetup,
} from "../api/endpoints";

export const FEATURE_CATEGORIES = [
  {
    id: "daily",
    label: "Daily & Attendance",
    subtitle: "Mark classes, check percentages, and plan safe skips.",
    icon: BarChart3,
    tone: "brand",
  },
  {
    id: "calendar",
    label: "Calendar & Events",
    subtitle: "View monthly schedules and add quizzes, exams, or holidays.",
    icon: CalendarRange,
    tone: "violet",
  },
  {
    id: "timetable",
    label: "Timetable & Classes",
    subtitle: "Manage weekly recurring slots, room details, and imports.",
    icon: CalendarDays,
    tone: "info",
  },
  {
    id: "subjects",
    label: "Subjects & Setup",
    subtitle: "Manage subjects, semester dates, targets, and setups.",
    icon: BookOpen,
    tone: "green",
  },
  {
    id: "official",
    label: "Official Schedule & Groups",
    subtitle: "Connect to your CR's timetable, sync updates, and switch batches.",
    icon: Link2,
    tone: "amber",
  },
  {
    id: "cr",
    label: "CR Studio & Admin",
    subtitle: "Publish class schedules, check joined students, and manage users.",
    icon: Megaphone,
    tone: "brand",
  },
  {
    id: "account",
    label: "Account & Support",
    subtitle: "Profile details, password, help, and privacy.",
    icon: User,
    tone: "neutral",
  },
];

export const FEATURES = [
  // ---- Daily & Attendance ----
  {
    id: "home",
    category: "daily",
    title: "Home & Daily Brief",
    description: "Greeting, today's overview, active setup summary, and quick links.",
    location: "Home (/)",
    icon: Home,
    to: "/",
    auth: false,
    keywords: ["home", "landing", "overview", "summary", "brief"],
  },
  {
    id: "today",
    category: "daily",
    title: "Mark Today's Classes",
    description: "Mark today's lectures Present, Absent, or Excused and view upcoming classes.",
    location: "Today (/dashboard)",
    icon: LayoutDashboard,
    to: "/dashboard?focus=mark",
    auth: true,
    popular: true,
    keywords: ["today", "dashboard", "mark class", "mark attendance", "present", "absent", "excused", "backlog", "classes today"],
  },
  {
    id: "attendance",
    category: "daily",
    title: "Attendance Overview",
    description: "Check overall and subject-wise attendance percentages and safe skips.",
    location: "Attendance (/attendance)",
    icon: BarChart3,
    to: "/attendance",
    auth: true,
    popular: true,
    keywords: ["attendance", "percentage", "subjects", "progress", "overall", "safe", "status", "target"],
  },
  {
    id: "attendance-planner",
    category: "daily",
    title: "Attendance Planner & Skip Calculator",
    description: "Simulate skipping or attending upcoming classes to see impact on percentage.",
    location: "Attendance → Planner",
    icon: Calculator,
    to: "/attendance?focus=planner",
    auth: true,
    popular: true,
    keywords: ["planner", "skip", "bunk", "calculator", "predict", "simulate", "recovery", "can i skip", "must attend"],
  },
  {
    id: "critical-subjects",
    category: "daily",
    title: "Critical & Below-Target Subjects",
    description: "Filter directly to subjects that are below target or at risk.",
    location: "Attendance → Critical",
    icon: AlertTriangle,
    to: "/attendance?filter=critical",
    auth: true,
    keywords: ["critical", "low attendance", "below target", "danger", "shortage", "warning", "recovery"],
  },
  {
    id: "match-erp",
    category: "daily",
    title: "Match College ERP Attendance",
    description: "Adjust attended/held totals to match your college ERP portal counts.",
    location: "Setup → Classes → Match ERP",
    icon: RefreshCw,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=classes&action=match`,
    fallbackTo: "/attendance",
    auth: true,
    keywords: ["erp", "college portal", "match", "offset", "extra classes", "sync counts", "adjust"],
  },
  {
    id: "attendance-archived",
    category: "daily",
    title: "Attendance with Archived Subjects",
    description: "Include archived subjects in your overall attendance breakdown.",
    location: "Attendance → Include Archived",
    icon: Archive,
    to: "/attendance?archived=1",
    auth: true,
    keywords: ["archived subjects", "dropped subject", "old attendance", "include archived"],
  },
  {
    id: "marking-guide",
    category: "daily",
    title: "How Attendance Marking Works",
    description: "Quick guide explaining Present, Absent, and Don't count (Excused).",
    location: "Today → Marking Guide",
    icon: HelpCircle,
    to: "/dashboard?help=1",
    auth: true,
    keywords: ["guide", "dont count", "excused", "how marking works", "help", "undo mark"],
  },

  // ---- Calendar & Events ----
  {
    id: "calendar-month",
    category: "calendar",
    title: "Calendar (Month View)",
    description: "Browse monthly classes, holidays, exams, quizzes, and mark past dates.",
    location: "Calendar (/calendar)",
    icon: CalendarRange,
    to: "/calendar?view=month",
    auth: true,
    popular: true,
    keywords: ["calendar", "month", "past classes", "catch up", "backfill", "dates", "history"],
  },
  {
    id: "calendar-agenda",
    category: "calendar",
    title: "Upcoming Events & Agenda",
    description: "List view of all upcoming quizzes, exams, holidays, and events.",
    location: "Calendar → Agenda",
    icon: List,
    to: "/calendar?view=agenda",
    auth: true,
    keywords: ["agenda", "upcoming", "events list", "schedule", "calendar list"],
  },
  {
    id: "calendar-week-day",
    category: "calendar",
    title: "Calendar Week & Day Views",
    description: "Inspect classes and events hour-by-hour for a week or single day.",
    location: "Calendar → Week / Day",
    icon: CalendarDays,
    to: "/calendar?view=week",
    auth: true,
    keywords: ["calendar week", "calendar day", "hourly", "timeline"],
  },
  {
    id: "calendar-day",
    category: "calendar",
    title: "Calendar Day View",
    description: "Focus on one date's lectures, events, and attendance marking.",
    location: "Calendar → Day",
    icon: Clock,
    to: "/calendar?view=day",
    auth: true,
    keywords: ["day view", "single day", "mark past day", "date detail"],
  },
  {
    id: "calendar-year",
    category: "calendar",
    title: "Calendar Year Overview",
    description: "See event counts per month and jump across the academic year.",
    location: "Calendar → Year",
    icon: CalendarRange,
    to: "/calendar?view=year",
    auth: true,
    keywords: ["year view", "12 months", "annual calendar", "jump month"],
  },
  {
    id: "add-event",
    category: "calendar",
    title: "Add Calendar Event",
    description: "Create a custom event on your calendar and choose if it cancels classes.",
    location: "Calendar → Add Event",
    icon: Sparkles,
    to: "/calendar?add=other",
    auth: true,
    popular: true,
    keywords: ["add event", "new event", "create event", "fest", "seminar", "workshop"],
  },
  {
    id: "add-quiz",
    category: "calendar",
    title: "Add Quiz",
    description: "Schedule a quiz date on your calendar.",
    location: "Calendar → Add Quiz",
    icon: ClipboardCheck,
    to: "/calendar?add=quiz",
    auth: true,
    keywords: ["add quiz", "new quiz", "test", "assessment", "quiz date"],
  },
  {
    id: "add-exam",
    category: "calendar",
    title: "Add Exam (Mid-sem / End-sem)",
    description: "Add an exam period and optionally cancel regular classes during exams.",
    location: "Calendar → Add Exam",
    icon: GraduationCap,
    to: "/calendar?add=exam",
    auth: true,
    keywords: ["add exam", "midsem", "endsem", "exam date", "finals", "tests"],
  },
  {
    id: "add-holiday",
    category: "calendar",
    title: "Add Holiday",
    description: "Mark holidays or breaks so classes on those dates don't count.",
    location: "Calendar → Add Holiday",
    icon: Sun,
    to: "/calendar?add=holiday",
    auth: true,
    keywords: ["add holiday", "vacation", "off day", "no class", "cancel day"],
  },
  {
    id: "add-break",
    category: "calendar",
    title: "Add Semester Break",
    description: "Add a multi-day break in your setup calendar to cancel classes in range.",
    location: "Setup → Calendar → Add Break",
    icon: Coffee,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=calendar&action=add&type=break`,
    fallbackTo: "/calendar?add=holiday",
    auth: true,
    keywords: ["add break", "mid sem break", "winter break", "summer break", "vacation"],
  },

  // ---- Timetable & Classes ----
  {
    id: "timetable-rules",
    category: "timetable",
    title: "Timetable & Weekly Classes",
    description: "View and manage your recurring weekly class rules.",
    location: "Timetable (/timetable)",
    icon: CalendarClock,
    to: "/timetable?view=rules",
    auth: true,
    keywords: ["timetable", "weekly", "recurring", "schedule", "routine"],
  },
  {
    id: "timetable-week-grid",
    category: "timetable",
    title: "Weekly Grid Timetable",
    description: "Visual Mon–Fri / Sat grid with subject color highlighting.",
    location: "Timetable → Week Grid",
    icon: Grid3X3,
    to: "/timetable?view=week",
    auth: true,
    keywords: ["week grid", "visual timetable", "matrix", "time table", "slots"],
  },
  {
    id: "timetable-day",
    category: "timetable",
    title: "Day-by-Day Class Schedule",
    description: "See classes, rooms, professors, and break gaps for any day of the week.",
    location: "Timetable → Day View",
    icon: Clock,
    to: "/timetable?view=day",
    auth: true,
    keywords: ["day timetable", "breaks", "room", "professor", "next class"],
  },
  {
    id: "add-class",
    category: "timetable",
    title: "Add Weekly Class",
    description: "Add a recurring lecture, lab, or tutorial slot to your setup.",
    location: "Setup → Classes → Add",
    icon: CalendarPlus,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=classes&action=add`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["add class", "new class", "lecture", "lab", "tutorial", "slot", "professor", "room"],
  },
  {
    id: "grid-add-classes",
    category: "timetable",
    title: "Quick Grid Class Builder",
    description: "Paint multiple weekly class slots quickly on an interactive grid.",
    location: "Setup → Classes → Grid Builder",
    icon: Grid3X3,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=classes&action=grid`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["grid builder", "bulk classes", "paint timetable", "quick add classes", "bitadd"],
  },
  {
    id: "import-image",
    category: "timetable",
    title: "Import Timetable from Image",
    description: "Upload a timetable screenshot or photo to extract subjects and classes.",
    location: "Setup → Import from Image",
    icon: ImagePlus,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=subjects&action=import`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["import", "ocr", "scan", "screenshot", "photo", "image", "ai import"],
  },
  {
    id: "extra-classes",
    category: "timetable",
    title: "Extra Class Adjustments",
    description: "Record extra attended or missed class counts for any subject.",
    location: "Setup → Classes → Extra Classes",
    icon: Scale,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=classes&action=extra`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["extra class", "makeup class", "adjustment", "bonus class", "offset"],
  },
  {
    id: "archived-classes",
    category: "timetable",
    title: "Archived Weekly Classes",
    description: "Inspect or restore weekly class slots you previously archived.",
    location: "Setup → Classes → Archived",
    icon: Archive,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=classes&showArchived=1`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["archived classes", "restore class", "hidden slots", "old timetable"],
  },

  // ---- Subjects & Setup ----
  {
    id: "setups",
    category: "subjects",
    title: "Your Setups (Semesters)",
    description: "Switch between active setups, view archived semesters, or create a new one.",
    location: "Setups (/setups)",
    icon: Layers,
    to: "/setups",
    auth: true,
    keywords: ["setups", "semesters", "switch setup", "archived setups", "current setup"],
  },
  {
    id: "new-setup",
    category: "subjects",
    title: "Create New Setup",
    description: "Start a fresh semester setup with branch, section, dates, and target.",
    location: "Onboarding (/onboarding/setup)",
    icon: Plus,
    to: "/onboarding/setup",
    auth: true,
    keywords: ["new setup", "create setup", "onboarding", "new semester", "start semester"],
  },
  {
    id: "manage-subjects",
    category: "subjects",
    title: "Manage Subjects",
    description: "Edit subject names, codes, colors, per-subject targets, or archive subjects.",
    location: "Setup → Subjects",
    icon: BookOpen,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=subjects`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["subjects", "courses", "subject target", "credits", "color", "archive subject"],
  },
  {
    id: "add-subject",
    category: "subjects",
    title: "Add Subject",
    description: "Add a new subject with optional code, credits, and custom attendance target.",
    location: "Setup → Subjects → Add",
    icon: Plus,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=subjects&action=add`,
    fallbackTo: "/setups",
    auth: true,
    popular: true,
    keywords: ["add subject", "new subject", "create course", "subject code"],
  },
  {
    id: "bulk-subjects",
    category: "subjects",
    title: "Add Many Subjects at Once",
    description: "Paste or enter multiple subjects together in bulk.",
    location: "Setup → Subjects → Add Many",
    icon: ListPlus,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=subjects&action=bulk`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["bulk subjects", "add many", "multiple subjects", "paste subjects"],
  },
  {
    id: "setup-calendar",
    category: "subjects",
    title: "Setup Calendar & Breaks",
    description: "Manage holidays, breaks, quizzes, and exams stored inside your setup.",
    location: "Setup → Calendar tab",
    icon: CalendarRange,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=calendar`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["setup calendar", "breaks", "holidays", "draft events", "confirm events"],
  },
  {
    id: "setup-settings",
    category: "subjects",
    title: "Setup Settings, Target % & Dates",
    description: "Change your attendance target %, semester start/end dates, or archive/delete setup.",
    location: "Setup → Settings tab",
    icon: Settings,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=settings`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["settings", "target percentage", "75%", "semester dates", "timezone"],
  },
  {
    id: "archived-subjects",
    category: "subjects",
    title: "Archived Subjects",
    description: "View or restore subjects you archived from your current setup.",
    location: "Setup → Subjects → Archived",
    icon: Archive,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=subjects&view=archived`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["archived subjects", "restore subject", "dropped course"],
  },
  {
    id: "archived-setups",
    category: "subjects",
    title: "Archived Semesters & Setups",
    description: "Browse past semester setups and inspect their attendance history.",
    location: "Setups → Archived",
    icon: Archive,
    to: "/setups?filter=archived",
    auth: true,
    keywords: ["archived setups", "past semesters", "old semesters", "history"],
  },
  {
    id: "delete-setup",
    category: "subjects",
    title: "Archive or Delete Setup",
    description: "Archive a finished semester or permanently delete a setup.",
    location: "Setup → Settings → Danger Zone",
    icon: Trash2,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=settings&section=danger`,
    fallbackTo: "/setups",
    auth: true,
    keywords: ["delete setup", "remove setup", "archive setup", "danger zone"],
  },

  // ---- Official Schedule & Groups ----
  {
    id: "official-hub",
    category: "official",
    title: "Official Schedule Updates & Sync",
    description: "Review updates from your CR, sync changes, or restore hidden official items.",
    location: "Official (/official)",
    icon: Link2,
    to: "/official",
    auth: true,
    keywords: ["official", "cr updates", "sync", "inbox", "hidden items", "opt outs", "leave official"],
  },
  {
    id: "join-official",
    category: "official",
    title: "Connect / Join Official Schedule",
    description: "Link your setup to a CR-published timetable for your branch and section.",
    location: "Setup → Official tab",
    icon: CheckCircle2,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=official`,
    fallbackTo: "/official",
    auth: true,
    keywords: ["join official", "connect cr", "follow schedule", "official timetable"],
  },
  {
    id: "change-groups",
    category: "official",
    title: "Change Batches / Electives (Groups)",
    description: "Switch your lab batch or PE electives and preview class & attendance changes.",
    location: "Setup → Official → Change Groups",
    icon: SlidersHorizontal,
    needsSetup: true,
    setupPath: (id) => `/setups/${id}?tab=official&changeGroups=1`,
    fallbackTo: "/official",
    auth: true,
    popular: true,
    keywords: ["change group", "switch group", "batch", "lab batch", "elective", "pe1", "pe2", "pe3", "pe4", "change batches"],
  },
  {
    id: "official-pending",
    category: "official",
    title: "Pending Official Updates",
    description: "Review and accept or dismiss CR schedule changes waiting for confirmation.",
    location: "Official → Needs you",
    icon: Inbox,
    to: "/official?tab=pending",
    auth: true,
    keywords: ["pending updates", "needs you", "accept update", "cr changes", "notifications"],
  },
  {
    id: "official-hidden",
    category: "official",
    title: "Hidden Official Items (Opt-outs)",
    description: "Restore official subjects, classes, or events you previously deleted/hid.",
    location: "Official → Hidden by you",
    icon: EyeOff,
    to: "/official?section=hidden",
    auth: true,
    keywords: ["hidden items", "opt outs", "restore official", "deleted official class"],
  },

  // ---- CR Studio & Admin ----
  {
    id: "cr-studio",
    category: "cr",
    title: "CR Studio",
    description: "Create, edit, publish official timetables, view joined students, or request CR role.",
    location: "CR Studio (/cr-studio)",
    icon: Megaphone,
    to: "/cr-studio",
    auth: true,
    popular: true,
    keywords: ["cr studio", "class representative", "publish schedule", "joined students", "request cr", "role requests", "history"],
  },
  {
    id: "cr-new-schedule",
    category: "cr",
    title: "Create New Official Schedule",
    description: "Start a new official class timetable draft for a semester in CR Studio.",
    location: "CR Studio → New Schedule",
    icon: Plus,
    to: "/cr-studio?action=new",
    auth: true,
    keywords: ["create official schedule", "new draft", "cr timetable", "publish class"],
  },
  {
    id: "cr-request-role",
    category: "cr",
    title: "Request CR or Admin Role",
    description: "Apply to become Class Representative for your branch and section.",
    location: "CR Studio → Request Role",
    icon: ShieldCheck,
    to: "/cr-studio?action=request",
    auth: true,
    keywords: ["become cr", "request role", "class representative", "apply cr", "admin role"],
  },
  {
    id: "cr-drafts",
    category: "cr",
    title: "CR Studio Draft & Archived Schedules",
    description: "Switch directly to Draft schedules in CR Studio before publishing.",
    location: "CR Studio → Drafts",
    icon: Archive,
    to: "/cr-studio?status=draft",
    auth: true,
    keywords: ["cr drafts", "unpublished schedule", "archived official schedule"],
  },
  {
    id: "admin-users",
    category: "cr",
    title: "Manage Users (Admin)",
    description: "Search accounts, inspect followed official schedules, change roles, and reset passwords.",
    location: "Admin → Users (/admin/users)",
    icon: UserCog,
    to: "/admin/users",
    auth: true,
    adminOnly: true,
    keywords: ["admin", "users", "manage users", "reset password", "force logout", "roles", "following official"],
  },

  // ---- Account & Support ----
  {
    id: "profile",
    category: "account",
    title: "Profile & Academic Info",
    description: "Edit name, username, branch, section, roll number, and profile photo.",
    location: "Account (/profile)",
    icon: User,
    to: "/profile",
    auth: true,
    keywords: ["profile", "account", "roll no", "branch", "section", "avatar", "mobile", "email"],
  },
  {
    id: "change-password",
    category: "account",
    title: "Change Password",
    description: "Update your account password and sign out other devices.",
    location: "Account → Change Password",
    icon: KeyRound,
    to: "/profile?section=password",
    auth: true,
    keywords: ["change password", "reset password", "security", "update password"],
  },
  {
    id: "account-danger",
    category: "account",
    title: "Deactivate / Delete My Account",
    description: "Open the account deletion section in your profile settings.",
    location: "Account → Danger Zone",
    icon: AlertTriangle,
    to: "/profile?section=danger",
    auth: true,
    keywords: ["deactivate", "delete account", "remove account", "danger zone"],
  },
  {
    id: "explore-all",
    category: "account",
    title: "All Features Directory",
    description: "Browse every BitAttend page and tool organized in a category grid.",
    location: "Explore (/explore)",
    icon: Compass,
    to: "/explore",
    auth: false,
    keywords: ["explore", "directory", "all features", "sitemap", "categories", "tools"],
  },
  {
    id: "support",
    category: "account",
    title: "Help, FAQs & WhatsApp Support",
    description: "Chat on WhatsApp, report a bug, or read frequently asked questions.",
    location: "Support (/support)",
    icon: LifeBuoy,
    to: "/support",
    auth: false,
    keywords: ["support", "help", "faq", "whatsapp", "bug report", "contact"],
  },
  {
    id: "privacy",
    category: "account",
    title: "Privacy Policy",
    description: "Read how BitAttend handles and protects your account and attendance data.",
    location: "Privacy (/privacy)",
    icon: Shield,
    to: "/privacy",
    auth: false,
    keywords: ["privacy", "policy", "data", "security"],
  },
  {
    id: "delete-account",
    category: "account",
    title: "Delete Account",
    description: "Schedule your account for deletion or learn about the grace period.",
    location: "Delete Account (/delete-account)",
    icon: Trash2,
    to: "/delete-account",
    auth: false,
    keywords: ["delete account", "remove account", "deactivate"],
  },
  {
    id: "login",
    category: "account",
    title: "Log In",
    description: "Sign in to your BitAttend account.",
    location: "Log in (/login)",
    icon: LogIn,
    to: "/login",
    guestOnly: true,
    keywords: ["login", "sign in", "account"],
  },
  {
    id: "register",
    category: "account",
    title: "Create Account",
    description: "Register a new student account on BitAttend.",
    location: "Register (/register)",
    icon: UserPlus,
    to: "/register",
    guestOnly: true,
    keywords: ["register", "sign up", "create account", "get started"],
  },
];

export const getAvailableFeatures = (user) => {
  const isAuthed = Boolean(user);
  const isAdmin = user?.role === "admin";
  return FEATURES.filter((f) => {
    if (f.auth && !isAuthed) return false;
    if (f.guestOnly && isAuthed) return false;
    if (f.adminOnly && !isAdmin) return false;
    return true;
  });
};

export const searchFeatures = (features, rawQuery) => {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return features;
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = [];
  for (const item of features) {
    const title = item.title.toLowerCase();
    const desc = item.description.toLowerCase();
    const loc = item.location.toLowerCase();
    const kws = (item.keywords || []).join(" ").toLowerCase();
    const haystack = `${title} ${kws} ${loc} ${desc}`;

    if (!tokens.every((t) => haystack.includes(t))) continue;

    let score = 0;
    if (title === q) score += 120;
    else if (title.startsWith(q)) score += 90;
    else if (title.includes(q)) score += 65;

    for (const t of tokens) {
      if (title.includes(t)) score += 25;
      if (kws.includes(t)) score += 15;
      if (loc.includes(t)) score += 10;
      if (desc.includes(t)) score += 5;
    }
    if (item.popular) score += 3;

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.map((s) => s.item);
};

const extractActiveSetupId = (payload) => {
  if (!payload) return null;
  const setup = payload.setup ?? (payload._id || payload.id ? payload : null);
  if (!setup || setup.status === "archived") return null;
  return setup._id || setup.id || null;
};

export const prefetchFeatureRoute = (item, prefetchFn) => {
  if (!item || typeof prefetchFn !== "function") return;
  if (item.to) prefetchFn(item.to);
  else if (item.needsSetup) prefetchFn("/setups/0");
};

export const resolveFeatureTarget = async (item, user) => {
  if (!item) return "/";
  if (!item.needsSetup) return item.to || "/";

  const cached = getCachedActiveSetup();
  let setupId = user?.activeSetupId || extractActiveSetupId(cached);

  if (!setupId && user && !cached) {
    try {
      setupId = extractActiveSetupId(await hydrateActiveSetup());
    } catch {
      setupId = null;
    }
  }

  if (!setupId && user) {
    try {
      setupId = extractActiveSetupId(await resolveActiveSetup());
    } catch {
      setupId = null;
    }
  }

  if (setupId && typeof item.setupPath === "function") {
    return item.setupPath(setupId);
  }
  return item.fallbackTo || "/setups";
};

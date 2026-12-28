# BitAttend (OneCampus) — Complete Features & Page-by-Page Guide

BitAttend is a cross-platform attendance, timetable, and academic schedule companion available as both a **Web App (`Frontend`)** and a **Native Android App (`OneCampus`)** with an **Android Home Screen Widget** and an **Offline-First Sync Engine**.

---

## 1. User Roles & Access Model

| Role | Capabilities |
| :--- | :--- |
| **Student** | Create/manage personal semester setups, join a CR's Official Schedule, select batch/elective groups, mark daily attendance, use the Skip/Attendance Planner, manage calendar events, configure reminders, and request CR/Admin access. |
| **CR (Class Representative)** | All Student capabilities plus **CR Studio**: create, edit, publish, and archive Official Schedules; manage official subjects, timetable items, rules, and events; view joined students and sync status; review publish history. |
| **Admin** | All Student and CR capabilities plus **Admin Users (`/admin/users`)** for managing users and role requests. |

---

## 2. Core Platform Capabilities (Cross-App)

### Offline-First Engine & Instant Cache (`OneCampus`)
- **Zero-Wait Rendering**: Powered by MMKV persistent storage (`appCache.js`), screens render preserved offline data immediately while fresh data syncs in the background.
- **Offline Projection Engine (`offlineEngine.js`)**: Computes today's classes, attendance totals, subject percentages, and safe-skip projections locally even without internet.
- **Mutation Queue (`offlineQueue.js`)**: Attendance marks and updates made offline are queued safely and flushed automatically when connectivity returns.
- **Background Prefetch (`offlinePrefetch.js`)**: When online, automatically prefetches active setup data, days, attendance, and schedules so the app remains fully usable offline.
- **Fast Online/Offline Detection & Sync UI**: `SyncStatusPill` and `TopSyncBar` cleanly show `Syncing`, `Offline`, queued change counts, and a manual **Retry** button without breaking page layouts.

### Smart Notifications & Haptics (`OneCampus`)
- **10-Minute Pre-Class Reminders**: Local scheduled triggers (`@notifee/react-native`) alert you 10 minutes before upcoming classes (up to 36 upcoming triggers, respecting cancelled/holiday classes).
- **8:30 PM Evening Nudge**: Daily reminder when you still have unmarked classes for the day.
- **Independent In-App Toggles**: Both the Pre-Class Reminder and Evening Nudge can be enabled/disabled independently inside **Profile (`/profile`)**.
- **Haptic Feedback (`haptics.js`)**: Subtle tactile feedback on attendance marking and key interactions.

### Android Home Screen Widget (`OneCampus`)
- **Adaptive Light & Dark Theme**: Automatically follows system day/night colors (`values/colors.xml` & `values-night/colors.xml`).
- **Header & Status Badges**: Displays active setup name alongside **Must Attend** (critical), **Should Attend**, or **On Track** status pills.
- **NOW / UP NEXT Hero Card**: Highlights the current or next upcoming class with time and room/details (live-updated via `widgetSync.js`).
- **Size-Adaptive Subject Breakdown**: Shows subject attendance percentages when resized to larger widget dimensions.

### Global Navigation & Quick Search
- **Bottom Glass Tab Bar (`GlassTabBar`)**: Quick switching across **Home**, **Today**, **Timetable**, **Attendance**, **Calendar**, and **Setups** with `freezeOnBlur` and fade transitions.
- **Quick Search Modal (`QuickSearchModal`)**: Instant search across all 30+ app features (`featureCatalog.js`) filtered by user role, jumping directly to the target page or sub-tab.
- **Pull-to-Refresh & Scroll-to-Top (`ScrollToTop.jsx`)**: Consistent pull-to-refresh across screens plus smooth programmatic scrolling.
- **Error Boundary & Recovery**: Graceful fallback UI with retry controls on unexpected runtime errors.
- **Theme Support**: Full Light and Dark mode across every page, card, modal, and widget.

---

## 3. Page-by-Page Features & Functionalities

### 3.1 Home (`/`)
- **Landing View (Signed Out)**: Introduces BitAttend with quick links to **Log In**, **Create Account**, **Explore**, **Support**, and **Privacy Policy**.
- **Live Home Header (Signed In)**:
  - Personalized time-of-day greeting (`Good morning/afternoon/evening, <FirstName>`) with sun/sunrise/sunset/moon icon and formatted date.
  - Live `SyncStatusPill` (syncing, offline, queued marks count, retry).
  - Active Setup indicator pill showing setup name and target attendance percentage (e.g., `Target 75%`).
  - Quick actions: **Dashboard** link and **Mark Class** button (displays remaining unmarked classes for today).
- **In-Page Mark Class Flow**:
  - Clicking **Mark Class** stays on **Home** (no page jump), switches the schedule card to **Today**, highlights the section, and **smoothly scrolls directly to the first unmarked class**.
- **Setup Ended Prompt (`SetupEndedPrompt`)**: Alerts when the active semester end date has passed with quick options to archive or delete the setup.
- **No-Setup Recovery (`NoSetupNavigator`)**: Guides users with 0 setups, paused setups, or archived-only setups to create, activate, or join a schedule.
- **Dashboard Summary & Next-Up Hero (`DashboardView` / `NextUpHero`)**:
  - Highlights the currently ongoing or next upcoming class.
  - Displays overall attendance health, classes attended/held, and safe-skip/needed indicators.
- **Today's Schedule Card (`ScheduleCard`)**:
  - **Chronological Ordering**: Classes remain in fixed chronological time order (marking a class does not move it to the bottom, making accidental marks easy to spot and undo).
  - **Consecutive-Mark Auto-Scroll**: Marking a class as `Present`, `Absent`, or `Don't count` smoothly scrolls directly to the next unmarked class.
  - **7-Day Week Strip & Month Calendar Modal**: Switch days smoothly or jump to any date within semester range.
  - **Day Events & Notices**: Shows holidays, exams, quizzes, and cancellations affecting that day.
  - **Override Cancelled Class**: Prompts confirmation before marking a class locked by a cancellation/holiday.
  - **Class Detail Drawer**: Tap any class row to inspect subject stats, attendance advice, room/time, and marking controls.

---

### 3.2 Today / Attendance Dashboard (`/dashboard`)
- **Deep-Link Focus (`?focus=mark`)**: Scrolls directly to the first unmarked class in Today's list.
- **Marking Guide (`?help=1`)**: Built-in explanation of `Present`, `Absent`, `Don't count`, locked/cancelled classes, and how percentages are calculated.
- **Today & Tomorrow Sections**:
  - View Today's and Tomorrow's full class lists with subject color accents, times, rooms, and live attendance advice (`Safe to skip`, `Must attend`, `Should attend`).
  - **Bulk Mark Today**: Mark all remaining pending classes for Today in one action.
  - **Chronological Order + Smooth Consecutive-Mark Scroll**: Same smooth auto-scroll to the next unmarked class as Home.
- **Date / Day Explorer**: Browse any day in the semester to inspect or update past attendance marks.
- **Sync & Offline Support**: Works offline via `offlineEngine` and queues marks in `offlineQueue`.

---

### 3.3 Attendance (`/attendance`)
- **Overall Attendance Overview**: Total attended vs held classes, overall percentage, and comparison against your semester target (e.g., 75%).
- **Filter Views**:
  - **Critical & Below-Target (`?filter=critical`)**: Isolates subjects below target so you can prioritize them.
  - **Include Archived Subjects (`?archived=1`)**: Toggle visibility of archived subjects in calculations/lists.
- **Per-Subject Breakdown Cards**:
  - Shows attended/held counts, current percentage, status badge (`On track`, `Should attend`, `Must attend`), and exact number of classes you can safely skip or must attend to hit your target.
- **Attendance Planner & Skip Calculator (`AttendancePlanner`, `?focus=planner`)**:
  - Interactive what-if simulator: test attending or skipping upcoming classes (per subject or overall) and see the resulting attendance percentage immediately, factoring in remaining classes in the semester (`useRemainingClasses`).

---

### 3.4 Calendar (`/calendar`)
- **5 Calendar Views**:
  - **Month (`?view=month`)**: Monthly grid with event & class indicators.
  - **Week (`?view=week`)**: Weekly schedule and event timeline.
  - **Day (`?view=day`)**: Focused single-day schedule and events.
  - **Agenda (`?view=agenda`)**: Chronological list of upcoming quizzes, exams, holidays, and breaks.
  - **Year (`?view=year`)**: Full-year semester overview.
- **Add & Manage Events**:
  - Quick-create shortcuts for **Event (`?add=other`)**, **Quiz (`?add=quiz`)**, **Exam (`?add=exam`)**, **Holiday (`?add=holiday`)**, and **Semester Break (`?add=break`)**.
  - Supports multi-day ranges and whether an event cancels classes on affected dates.

---

### 3.5 Timetable (`/timetable`)
- **Weekly Recurring Timetable**: Inspect your Monday–Sunday class slots with start/end times, subject codes/names, rooms, and attendance units.
- **Day & Grid Inspection**: Quickly see free slots, overlapping slots, and daily load.
- **Timetable Rules (`RulesPanel`)**: View and manage schedule rules/overrides (extra classes, recurring adjustments, or cancellations).
- **Quick Shortcuts**: Jump directly to Setup's **Classes Tab** to edit slots or import a timetable from an image.

---

### 3.6 Setups (`/setups`)
- **Active & Archived Semesters**: Switch between multiple setups (e.g., different semesters or backups) and filter archived setups (`?filter=archived`).
- **Create Setup**: Start a new personal semester setup with custom dates and attendance target.
- **Connect Official Schedule**: Join a CR's published timetable using a share/join flow.
- **Quick Status**: Clearly marks which setup is currently active across Home, Today, Attendance, and Widget.

---

### 3.7 Setup Detail (`/setups/:setupId`)
Each setup has 4 dedicated management tabs:

1. **Subjects Tab (`SubjectsTab`)**:
   - Add, edit, color-code, and archive subjects.
   - Toggle **Archived Subjects** view and restore archived subjects.
2. **Classes Tab (`ClassesTab`)**:
   - Add, edit, and delete recurring weekly class slots (day, time, subject, room, attendance units).
   - **Match College ERP Attendance**: Set baseline attended/held counts so BitAttend matches your college portal/ERP exactly from day one.
   - **Import Timetable from Image (`imageImport`)**: Upload/pick a timetable screenshot to extract and populate classes (powered by OCR/AI import).
   - Add extra/one-off classes.
3. **Calendar Tab (`CalendarTab`)**:
   - Manage setup-scoped holidays, semester breaks, exams, and academic calendar dates.
4. **Settings Tab (`SettingsTab`)**:
   - Update setup name, semester start/end dates, and target attendance percentage.
   - **Official Schedule & Groups**: Connect/disconnect an Official Schedule and switch **Batches / Electives (Groups)**.
   - **Danger Zone**: Archive setup or permanently delete setup (`DeleteSetupModal`, with unpublish option if applicable).

---

### 3.8 Official Schedule (`/official`)
- **Sync with CR's Timetable**: Stay in sync with class updates, cancellations, holidays, and slot changes published by your Class Representative.
- **Pending Official Updates (`?tab=pending`)**: Review incoming schedule updates before or after syncing.
- **Batch / Elective Group Switcher**: Switch between lab batches, sections, or elective groups so you only see classes relevant to you.
- **Hidden Official Items (`?section=hidden`)**: Opt out of specific official items/subjects and unhide them anytime.
- **Official Schedule Ended Prompt (`OfficialScheduleEndedPrompt`)**: Notifies when a connected official schedule reaches its end date.

---

### 3.9 CR Studio (`/cr-studio`) & CR Schedule (`/cr-studio/:scheduleId`)
- **Role Access & Request Flow**:
  - Students can submit a **Request CR or Admin Role (`?action=request`)**.
  - CRs/Admins can manage **Published**, **Draft (`?status=draft`)**, and **Archived** official schedules, or create a **New Schedule (`?action=new`)**.
- **CR Schedule Workspace (`CRSchedule`)**:
  - **Subjects Panel (`SubjectsPanel`)**: Define official subjects and batch/elective groups.
  - **Items Panel (`ItemsPanel`)**: Publish and edit recurring class slots, cancellations, holidays, exams, and announcements.
  - **Official Rules (`OfficialRules`)**: Configure official schedule rules and overrides.
  - **Students Panel (`StudentsPanel`)**: View the roster of joined students, filter by batch/group or sync status, and see total joined count.
  - **History Panel (`HistoryPanel`)**: Audit trail of published changes and updates.

---

### 3.10 Admin Users (`/admin/users`)
- **Admin-Only Management Console**: View registered users, inspect roles, approve/update user roles (Student / CR / Admin), and search/filter accounts.

---

### 3.11 Profile (`/profile`)
- **Profile & Academic Info**: Edit name, username, and academic details.
- **Reminders (Independent Toggles)**:
  - **Pre-Class Reminders (10 min before)**: Toggle upcoming class notifications on/off.
  - **Evening Nudge (8:30 PM)**: Toggle daily unmarked-class reminder on/off.
- **Appearance**: Switch between **Light** and **Dark** theme.
- **Change Password (`?section=password`)**: Update account password securely.
- **Danger Zone (`?section=danger`)**: Deactivate or permanently delete account.
- **Log Out**: Clears session and cached user scope cleanly.

---

### 3.12 Explore (`/explore`)
- **All Features Directory**: Categorized visual directory across all 7 areas (*Daily & Attendance*, *Calendar & Events*, *Timetable & Classes*, *Subjects & Setup*, *Official Schedule & Groups*, *CR Studio & Admin*, *Account & Support*) with live search filtering.

---

### 3.13 Onboarding, Auth & Info Pages
- **Onboarding (`/onboarding`)**: Guided first-run flow to either create your own semester setup or join an official CR schedule.
- **Login (`/login`)**: Sign in with username/email and password, plus session-expiry notice handling.
- **Register (`/register`)**: Create a new BitAttend account.
- **Support (`/support`)**: Frequently Asked Questions (FAQs) and direct **WhatsApp Support** link.
- **Privacy Policy (`/privacy`)**: Data handling, storage, and privacy details.
- **Not Found (`*`)**: Friendly fallback screen with quick navigation back to Home.

# BitAttend (OneCampus) — User Manual

A step-by-step, practical guide to setting up, using, and managing **BitAttend** on Android (`OneCampus`) and Web.

---

## 1. Getting Started

### 1.1 Creating an Account & Logging In
1. Open the app and tap **Create Account** (`/register`) or **Log In** (`/login`).
2. Enter your details (username/email and password).
3. After signing in for the first time, you are guided to **Onboarding** (`/onboarding`).

### 1.2 First-Time Setup (Two Ways to Start)
On **Onboarding**, choose one of the two paths:
- **Option A — Join an Official CR Schedule** *(Recommended if your CR already uses BitAttend)*:
  1. Open **Official** (`/official`) or tap **Connect Official Schedule** in **Onboarding** / **Setups**.
  2. Select or connect your class schedule.
  3. Choose your **Batch / Elective Group** (e.g., Lab Batch A/B, Electives) so only your classes appear.
- **Option B — Create Your Own Semester Setup**:
  1. Go to **Setups** (`/setups`) → **New Setup**.
  2. Enter your **Setup Name** (e.g., `Sem 5 CSE-A`), **Target Attendance %** (e.g., `75`), and **Semester Start / End Dates**.
  3. Add your subjects, weekly classes, and optional ERP baseline (see Section 2).

---

## 2. Setting Up Subjects, Timetable & ERP Baseline

Open **Setups** (`/setups`), tap your setup to open **Setup Detail** (`/setups/:setupId`), and use the 4 tabs:

### 2.1 Subjects Tab
- **Add Subject**: Enter subject name, optional code, color accent, and credits/details.
- **Archive / Restore**: Archive dropped or completed subjects without losing history. Toggle **Archived** to view or restore them.

### 2.2 Classes Tab (Timetable Slots)
- **Manual Slot Entry**: Add weekly recurring slots with **Day of Week**, **Start Time**, **End Time**, **Subject**, **Room**, and **Attendance Units** (e.g., `1` for lecture, `2` for a 2-hour lab).
- **Import Timetable from Image**:
  1. In **Classes Tab**, tap **Import from Image**.
  2. Pick a clear screenshot/photo of your timetable.
  3. Review extracted subjects and time slots, edit if needed, and save.
- **Match College ERP Attendance** *(if starting mid-semester)*:
  1. In **Classes Tab**, open **Match ERP**.
  2. Enter your current **Attended** and **Held** counts from your college portal for each subject.
  3. BitAttend adds your daily marks on top of that baseline so your percentages match your college ERP.

### 2.3 Calendar Tab & 2.4 Settings Tab
- **Calendar Tab**: Add semester-wide holidays, mid-sem/end-sem exam windows, and breaks.
- **Settings Tab**:
  - Edit setup name, target %, and semester start/end dates.
  - Connect/disconnect an **Official Schedule** or switch **Batch / Elective Groups**.
  - **Danger Zone**: **Archive Setup** (keeps history, hides from active daily view) or **Delete Setup** permanently.

---

## 3. Daily Attendance Marking (Home & Today)

### 3.1 Marking from Home (`/`)
1. The **Home** header shows your active setup, target %, sync status (`SyncStatusPill`), and the **Mark Class** button with the count of unmarked classes left today.
2. Tap **Mark Class** — the screen stays on **Home** and smoothly scrolls directly to your first unmarked class in **Today's Schedule**.
3. On each class row, choose one of three statuses:
   - **Present** — Counts toward both *Attended* and *Held*.
   - **Absent** — Counts toward *Held* only (lowers percentage).
   - **Don't count** — Excluded from attendance calculation (e.g., proxy/uncounted/special exemption).
4. **Chronological Order & Auto-Scroll**:
   - Classes stay in fixed chronological time order so you can immediately spot and fix an accidental tap.
   - Marking a class smoothly scrolls down to the next unmarked class automatically.
5. **Fixing a Mistake**: Tap the selected status again (to undo back to unmarked) or tap a different status directly.
6. **Class Details**: Tap a class card to view subject attendance stats, safe-skip advice, room, and time.

### 3.2 Marking from Today / Dashboard (`/dashboard`)
- Shows **Today** and **Tomorrow** schedules side by side / stacked, plus a date picker for past days.
- **Bulk Mark Today**: Use the bulk action to mark all remaining pending classes for Today at once.
- **Locked / Cancelled Classes**:
  - Classes cancelled by a holiday or CR notice show a lock/notice. If a class actually happened despite a cancellation notice, tap it and confirm **Mark anyway** in the override prompt.
  - Classes outside your semester start/end dates are locked as **Outside Range**.
- **Marking Guide**: Tap the help icon (`?help=1`) anytime for a quick visual legend of statuses and rules.

---

## 4. Tracking Attendance & Planning Safe Skips (`/attendance`)

1. Open the **Attendance** tab to see your **Overall Attendance %** and per-subject progress bars.
2. **Status Badges**:
   - **On Track** — Safely above target; shows how many classes you can skip (`Safe to skip N`).
   - **Should Attend** — Close to target; skipping may push you below target.
   - **Must Attend** — Below target; shows the exact number of consecutive classes you must attend to recover.
3. **Filter Critical Subjects**: Filter to view only below-target subjects.
4. **Include Archived**: Toggle archived subjects on/off.
5. **Attendance Planner (Skip Calculator)**:
   - Open the **Planner** section to simulate attending or skipping future classes for a subject (or overall) and see the projected percentage before deciding to skip.

---

## 5. Calendar & Events (`/calendar`)

1. Switch between **Month**, **Week**, **Day**, **Agenda**, and **Year** views at the top.
2. Tap **+ Add** (or use Quick Search) to create:
   - **Quiz**
   - **Exam** (Mid-sem / End-sem)
   - **Holiday**
   - **Semester Break**
   - **Other Event**
3. Set start/end dates and specify whether the event cancels regular classes on those dates.

---

## 6. Timetable & Rules (`/timetable`)

- View your complete Monday–Sunday weekly timetable with times, rooms, and subjects.
- Open **Rules** (`RulesPanel`) to inspect or manage recurring timetable rules and overrides.

---

## 7. Official Schedule & Sync (`/official`)

If connected to a CR's Official Schedule:
- **Pending Updates**: Review class cancellations, extra classes, or slot changes published by your CR.
- **Batch / Elective Groups**: Update your group selection anytime if your lab batch or elective changes.
- **Hidden Items**: Opt out of specific official classes/subjects you don't attend, and restore them from **Hidden by you** if needed.

---

## 8. CR Studio (For Class Representatives & Admins)

1. Open **Explore → CR Studio** (`/cr-studio`) (or request CR/Admin role via **Request Role** if you are a student).
2. Tap **New Schedule** to create an Official Schedule, or open an existing **Published** / **Draft** schedule (`/cr-studio/:scheduleId`).
3. Manage your class using the workspace panels:
   - **Subjects**: Add official subjects and define batch/elective groups.
   - **Items**: Add recurring timetable slots, cancellations, holidays, quizzes, and exams.
   - **Rules**: Configure official schedule rules.
   - **Students**: Monitor joined students, filter by group or sync status, and check total student count.
   - **History**: Review all published changes.

---

## 9. Profile, Reminders & Appearance (`/profile`)

- **Edit Profile**: Update your display name, username, and academic info.
- **Reminders (Independent Controls)**:
  - **Pre-Class Reminders**: Alerts you **10 minutes before** each upcoming class.
  - **Evening Nudge**: Sends an **8:30 PM** reminder if you still have unmarked classes for the day.
  - Toggle either one on/off independently without affecting the other.
- **Theme**: Switch between **Light** and **Dark** mode.
- **Change Password**: Update your account password.
- **Danger Zone**: Deactivate or permanently delete your account.

---

## 10. Android Home Screen Widget

### Adding the Widget
1. Long-press an empty area on your Android home screen → tap **Widgets**.
2. Find **BitAttend** and drag it onto your home screen.
3. Resize the widget horizontally or vertically to show either the compact **UP NEXT** view or the expanded view with **Subject Attendance %**.

### Reading the Widget
- **Top Bar**: Active setup name + **Must Attend** (red), **Should Attend** (amber), or **On Track** (green) badges.
- **Center Card (`NOW` / `UP NEXT`)**: Current or next scheduled class with time and room.
- **Subject List** *(medium/large widget sizes)*: Key subjects with their live attendance percentages.
- **Tap Widget**: Opens BitAttend directly.

---

## 11. Quick Search & Explore

- **Quick Search (`Search` button)**: Type any keyword (e.g., `skip`, `quiz`, `erp`, `password`, `cr`, `batch`) to jump straight to that screen or tab.
- **Explore (`/explore`)**: Browse all features grouped into 7 categories.

---

## 12. Offline Mode & Troubleshooting

### How Offline Mode Works
- All active setup data, schedules, and attendance stats are cached locally on your device.
- When offline, the **Offline** badge appears in the status pill; you can still browse schedules, check attendance, use the Planner, and **mark classes**.
- Offline marks are saved in the sync queue and uploaded automatically as soon as your internet reconnects. Tap **Retry** in the sync pill to force a sync immediately.

### Notifications Not Ringing on Android?
1. Ensure **Pre-Class Reminders** and/or **Evening Nudge** are enabled in **Profile (`/profile`)**.
2. In Android **Settings → Apps → BitAttend → Notifications**, make sure notifications and the `bitattend-classes` channel are allowed.
3. On devices with aggressive battery savers (e.g., ColorOS / MIUI / OneUI), set **Battery usage** for BitAttend to **Allow background activity / Don't optimize** and enable **Exact Alarms / Reminders** permission if prompted.

### Support
- Open **Support (`/support`)** for FAQs or direct **WhatsApp Support**.

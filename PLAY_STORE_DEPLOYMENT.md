# BitAttend — Google Play Store Deployment Guide

## 1. Release Build Configuration

| Setting | Value |
| --- | --- |
| **App Name** | `BitAttend` |
| **Package ID (`applicationId`)** | `com.bitattend.app` |
| **Version Code** | `1` (increment by `+1` for every new Play Store upload) |
| **Version Name** | `1.0.0` |
| **Target SDK / Compile SDK** | `36` / `37` (`minSdkVersion 24`) |
| **Release Bundle (`.aab`)** | `OneCampus/android/app/build/outputs/bundle/release/app-release.aab` |
| **Upload Keystore** | `OneCampus/android/app/bitattend-upload.keystore` (configured in `OneCampus/android/keystore.properties`) |
| **ProGuard / R8 + Native Debug Symbols** | Enabled (`minifyEnabled true`, `shrinkResources true`, `debugSymbolLevel "FULL"`) |
| **Production Backend** | `https://onecampus-0s7c.onrender.com` (`usesCleartextTraffic = false` in release) |

> **Important:** Back up `OneCampus/android/app/bitattend-upload.keystore` and `OneCampus/android/keystore.properties` in a secure password manager / cloud vault. Play App Signing relies on this upload key for every future update.

---

## 2. Deploy the Web Compliance Pages First

Google Play verifies that your **Privacy Policy URL** and **Account Deletion URL** return HTTP 200 in a public browser during review:

- **Privacy Policy page:** `Frontend/src/pages/PrivacyPolicy.jsx` -> `/privacy`
- **Account Deletion page:** `Frontend/src/pages/DeleteAccount.jsx` -> `/delete-account`

Deploy your updated `Frontend/` to Vercel (`https://one-campus-snowy.vercel.app`) before submitting the Play Console review so these two URLs are live:

- **Privacy Policy URL:** `https://one-campus-snowy.vercel.app/privacy`
- **Delete Account URL:** `https://one-campus-snowy.vercel.app/delete-account`

---

## 3. Store Listing Assets (`PlayStore-Assets/`)

| Asset | File | Spec |
| --- | --- | --- |
| **App Icon (512×512)** | `PlayStore-Assets/icon-512x512.png` | 512×512 PNG |
| **Feature Graphic (1024×500)** | `PlayStore-Assets/feature-graphic-1024x500.png` | 1024×500 PNG |
| **Screenshots (1–5)** | `Overview-And-Features/01_track_attendance.png` … `05_timetable.png` | 2400×2400 PNG (1:1 aspect ratio, accepted by Play Console) |

---

## 4. Store Listing Copy (Ready to Paste)

- **App name (30 chars max):** `BitAttend`
- **Short description (80 chars max):**
  `College attendance tracker, skip planner & official CR timetable sync.` *(70 chars)*
- **Full description:**

```text
BitAttend helps college students stay on top of their classes, attendance targets, and official batch timetables without messy spreadsheets.

KEY FEATURES
• Live Attendance Tracker: Mark Present, Absent, Cancelled, or Excused in one tap and track your percentage per subject against your target (such as 75%).
• Smart Skip & Catch-Up Planner: Instantly see how many upcoming classes you can safely skip or must attend to reach your goal.
• Official CR Schedule Sync: Connect your setup to your Class Representative's published timetable so class cancellations, makeup classes, quizzes, exams, and holidays sync automatically.
• ERP Attendance Match: Align BitAttend totals with your college ERP portal in seconds.
• Timetable & Calendar Views: View daily schedules, upcoming exams/quizzes, holidays, and semester progress at a glance.
• Image Import: Import timetable or holiday lists quickly via text paste or optional Gemini Vision extraction.
• Light & Dark Themes: Clean, fast native Android experience built for daily campus use.
```

- **App Category:** `Education`
- **Tags:** `Education`, `Productivity`, `College`, `Attendance`
- **Support Contact:** `sauravsonu216@gmail.com` / WhatsApp `+91 98017 33223` / `https://one-campus-snowy.vercel.app/support`

---

## 5. Google Play Console — App Content & Data Safety Answers

### A. Privacy Policy
- URL: `https://one-campus-snowy.vercel.app/privacy`

### B. App Access (Login Required)
Google Play reviewers must be able to test logged-in screens:
- Select **"All or some functionality is restricted"**.
- Provide a dedicated **demo student account** (username/mobile + password) in the Play Console App Access instructions so reviewers can sign in and test Dashboard, Timetable, Attendance, Calendar, Setups, and Profile.

### C. Ads
- **"No, my app does not contain ads."**

### D. Content Rating (IARC)
- Category: **Utility, Productivity, Communication, or Other** (or **Reference, News, or Educational**)
- Violence / Sexual Content / Profanity / Controlled Substances / Gambling: **No**
- User-to-user chat / sharing: Students do **not** have free-form public chat; CR schedules are structured academic timetables.

### E. Target Audience
- **18 and over** (or **13–15, 16–17, 18+** if college freshmen may be 17). Do **not** select under-13 children so you don't trigger Families Policy restrictions.

### F. Data Safety Form
- **Does your app collect or share any of the required user data types?** **Yes**
- **Is all user data collected by your app encrypted in transit?** **Yes** (HTTPS to Render backend; `usesCleartextTraffic` is `false` in release)
- **Do you provide a way for users to request that their data is deleted?** **Yes**
  - In-app deletion: `Profile -> Delete account`
  - Web deletion URL: `https://one-campus-snowy.vercel.app/delete-account`
- **Data types collected:**
  - **Personal info:** Name (`fullName`), Email address (optional), Phone number (`mobile`), User IDs (`username`, `rollNo`) — *Collected, App functionality, Account management*
  - **Photos and videos:** Optional profile avatar photo (uploaded to Cloudinary) and optional user-selected timetable/holiday image for import — *Collected, App functionality*
  - **App info and performance / App activity:** Academic setups, subjects, attendance marks, and calendar events — *Collected, App functionality*
- **Data sold to third parties?** **No**

---

## 6. Uploading to Google Play Console

1. Open [Google Play Console](https://play.google.com/console) -> **Create app** (`BitAttend`, Default language `English`, App, Free).
2. Complete all items under **App content** (Privacy Policy, App Access, Ads, Content Rating, Target Audience, Data Safety, Government Apps: No).
3. Complete **Main store listing** using the copy and images in Section 3 & 4.
4. Go to **Test and release -> Testing -> Closed testing** (note: personal Play Developer accounts created after Nov 2023 require 12+ testers opted in for 14 days before Production access; organization accounts can go directly to Production).
5. Upload:
   `OneCampus/android/app/build/outputs/bundle/release/app-release.aab`
6. When releasing future updates, bump `versionCode` (e.g. `2`, `3`, …) and `versionName` in `OneCampus/android/app/build.gradle`, then run:
   ```powershell
   cd d:\BitAttend\OneCampus\android
   .\gradlew.bat bundleRelease
   ```

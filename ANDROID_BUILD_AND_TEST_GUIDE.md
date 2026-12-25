# BitAttend — Android Side-by-Side Testing & Build Guide

This guide explains how to run a local USB test build alongside the Google Play Store version of **BitAttend** on the same Android phone, and when to use each build command.

---

## 1. Why USB Install Fails Over the Play Store App

By default, both the Play Store release and your local debug build use the same `applicationId` (`com.bitattend.app` in `OneCampus/android/app/build.gradle`), but they are signed with different certificates:

- **Play Store build:** Signed by Google Play App Signing (uploaded with `bitattend-upload.keystore`).
- **Local USB debug build:** Signed with `OneCampus/android/app/debug.keystore`.

Android rejects installing an APK with the same package ID and a different signature (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`).

---

## 2. How Both Install Side-by-Side (Configured)

`OneCampus/android/app/build.gradle` sets `applicationIdSuffix ".debug"` inside `buildTypes.debug`:

```groovy
    buildTypes {
        debug {
            applicationIdSuffix ".debug"
            signingConfig signingConfigs.debug
            manifestPlaceholders = [usesCleartextTraffic: "true"]
        }
```

### What this changes
- **Debug build package ID:** `com.bitattend.app.debug` (separate app & separate local storage on your phone).
- **Release build package ID:** Remains `com.bitattend.app` (Play Store configuration in `defaultConfig` is untouched).
- **No changes needed** to `namespace "com.bitattend.app"` or the Kotlin `package com.bitattend.app` in `MainActivity.kt` / `MainApplication.kt`.

### Distinct App Name for the Debug Build
`OneCampus/android/app/src/main/res/values/strings.xml` keeps `app_name` as `BitAttend` for Play Store/release builds, while `OneCampus/android/app/src/debug/res/values/strings.xml` overrides it for debug builds only:

```xml
<resources>
    <string name="app_name">BitAttend Dev</string>
</resources>
```

---

## 3. Build & Install Commands (When to Use What)

### A. Debug Build (`com.bitattend.app.debug`) — USB Real-Time Testing

**Build, install over USB, and launch with Metro:**
```powershell
cd d:\BitAttend\OneCampus
npm run android:debug
```

> `android:debug` in `OneCampus/package.json` runs `react-native run-android --appIdSuffix debug` so React Native CLI launches `com.bitattend.app.debug` instead of trying to open the Play Store app (`com.bitattend.app`).

**Or build a Debug APK file only:**
```powershell
cd d:\BitAttend\OneCampus\android
.\gradlew.bat assembleDebug
```
- **Output:** `OneCampus/android/app/build/outputs/apk/debug/app-debug.apk`

**When to use Debug builds:**
- Real-time USB development with Fast Refresh / live reload and Metro console logs.
- Keeping your Play Store **BitAttend** (`com.bitattend.app`) installed and logged in on the same phone while testing changes.
- Testing against local HTTP URLs (`usesCleartextTraffic` is `"true"` in `debug`).

---

### B. Release Build (`com.bitattend.app`) — Play Store & Production Testing

> Both release commands require `OneCampus/android/keystore.properties` to exist.

#### 1) Play Store App Bundle (`.aab`)
```powershell
cd d:\BitAttend\OneCampus\android
.\gradlew.bat bundleRelease
```
- **Output:** `OneCampus/android/app/build/outputs/bundle/release/app-release.aab`
- **When to use:** Uploading a new release or update to **Google Play Console** (after bumping `versionCode` and `versionName` in `OneCampus/android/app/build.gradle`).

#### 2) Standalone Release APK (`.apk`)
```powershell
cd d:\BitAttend\OneCampus\android
.\gradlew.bat assembleRelease
```
- **Output:** `OneCampus/android/app/build/outputs/apk/release/app-release.apk`
- **When to use:** Testing the exact production build offline from Metro (ProGuard/R8 shrinking enabled via `enableProguardInReleaseBuilds = true`, and `usesCleartextTraffic = "false"`), or sharing a standalone `.apk` directly.
- **Note:** Because `app-release.apk` uses `com.bitattend.app` with your upload key (not Google Play App Signing's key), uninstall the Play Store version first if you install `app-release.apk` on that same device.

---

## 4. Move Built Output(s) to `D:\Apps\BitAttend`

Run this single PowerShell command to create `D:\Apps\BitAttend` (if it doesn't exist) and move whichever built APK/AAB outputs exist there:

```powershell
New-Item -ItemType Directory -Force -Path "D:\Apps\BitAttend" | Out-Null; Get-ChildItem "d:\BitAttend\OneCampus\android\app\build\outputs\apk\release\app-release.apk","d:\BitAttend\OneCampus\android\app\build\outputs\bundle\release\app-release.aab","d:\BitAttend\OneCampus\android\app\build\outputs\apk\debug\app-debug.apk" -ErrorAction SilentlyContinue | Move-Item -Destination "D:\Apps\BitAttend" -Force
```

Or to move a single specific file (example for `app-release.apk`):

```powershell
New-Item -ItemType Directory -Force -Path "D:\Apps\BitAttend" | Out-Null; Move-Item -Force "d:\BitAttend\OneCampus\android\app\build\outputs\apk\release\app-release.apk" "D:\Apps\BitAttend\"
```

#!/usr/bin/env node
/**
 * React Native (CLI) Android setup check.
 * Read-only: it inspects your machine and project and prints what is missing and how to fix it.
 * It never installs, deletes or changes anything.
 *
 * Usage (from the project root, the folder with package.json):
 *   node scripts/check-setup.js
 */
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = process.cwd();
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

/* ---------- output helpers ---------- */

const useColor = process.stdout.isTTY;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const green = paint(32);
const yellow = paint(33);
const red = paint(31);
const dim = paint(2);
const bold = paint(1);

const results = { ok: 0, warn: 0, fail: 0 };

const section = (t) => console.log(`\n${bold(t)}`);
const ok = (m) => {
  results.ok++;
  console.log(`  ${green('OK  ')} ${m}`);
};
const warn = (m, fix) => {
  results.warn++;
  console.log(`  ${yellow('WARN')} ${m}`);
  if (fix) console.log(`       ${dim('-> ' + fix)}`);
};
const fail = (m, fix) => {
  results.fail++;
  console.log(`  ${red('FAIL')} ${m}`);
  if (fix) console.log(`       ${dim('-> ' + fix)}`);
};
const info = (m) => console.log(`  ${dim('    ' + m)}`);

/* ---------- utility helpers ---------- */

const readText = (p) => {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
};
const readJson = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};
const exists = (p) => {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
};
const run = (cmd) => {
  try {
    const r = spawnSync(cmd, { encoding: 'utf8', shell: true, timeout: 25000, windowsHide: true });
    return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim(), error: r.error };
  } catch (e) {
    return { code: -1, out: '', error: e };
  }
};
const toVer = (s) => ((String(s || '').match(/\d+(\.\d+){0,2}/) || [''])[0] || '0').split('.').map(Number);
const cmpVer = (a, b) => {
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
};
const listDir = (p) => {
  try {
    return fs.readdirSync(p);
  } catch {
    return [];
  }
};
// Newer platforms can be installed as "android-37.0" instead of "android-37".
const hasPlatform = (sdkDir, level) =>
  listDir(path.join(sdkDir, 'platforms')).some((n) => n === `android-${level}` || n.startsWith(`android-${level}.`));
const checkPortFree = (port) =>
  new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '127.0.0.1');
  });

function finish() {
  console.log('\n' + bold('Summary'));
  console.log(`  ${green(results.ok + ' ok')}   ${yellow(results.warn + ' warnings')}   ${red(results.fail + ' failed')}`);
  if (results.fail > 0) {
    console.log(`\n  Fix the ${red('FAIL')} items above (top to bottom), then run this check again.`);
    console.log(`  ${dim('Tip: the first failure often causes the ones after it.')}`);
  } else {
    console.log(`\n  Setup looks good. Next:`);
    console.log(`    ${dim('npx react-native run-android --mode release')}`);
    console.log(`  ${dim('If a build still fails: cd android && gradlew clean (Windows) or ./gradlew clean, then retry.')}`);
  }
  process.exit(results.fail > 0 ? 1 : 0);
}

/* ---------- main ---------- */

async function main() {
  console.log(bold('React Native Android setup check'));
  console.log(dim(`${os.type()} ${os.release()} | project: ${ROOT}`));

  /* 1. Project */
  section('1. Project');
  const pkg = readJson(path.join(ROOT, 'package.json'));
  if (!pkg) {
    fail('package.json not found in this folder', 'Run this from your project root (the folder that has package.json)');
    return finish();
  }
  ok(`package.json found (${pkg.name || 'unnamed'})`);

  const androidDir = path.join(ROOT, 'android');
  if (!exists(androidDir)) {
    fail('android/ folder not found', 'This must be a React Native CLI project (not Expo managed). Check you are in the right folder');
    return finish();
  }
  ok('android/ folder found');

  const rnPkg = readJson(path.join(ROOT, 'node_modules', 'react-native', 'package.json'));
  if (!rnPkg) {
    fail('node_modules/react-native is missing (dependencies not installed)', 'Run: npm install   (or: yarn install)');
  } else {
    ok(`react-native ${rnPkg.version} installed`);
  }
  const rnVersion = toVer(rnPkg ? rnPkg.version : (pkg.dependencies && pkg.dependencies['react-native']) || '0');
  const rnMinor = rnVersion[1] || 0;

  if (IS_WIN && ROOT.length > 50) {
    warn(
      `Project path is long (${ROOT.length} characters). Windows builds can fail with "path too long" errors`,
      'Move the project to a short path such as C:\\apps\\bitattend, and enable long paths in Windows'
    );
  }

  /* 2. Node and tools */
  section('2. Node and tools');
  const nodeVer = toVer(process.versions.node);
  let minNode = [18];
  const engines = rnPkg && rnPkg.engines && rnPkg.engines.node;
  if (engines) {
    const m = String(engines).match(/>=\s*(\d+(?:\.\d+)*)/);
    if (m) minNode = toVer(m[1]);
  }
  if (cmpVer(nodeVer, minNode) < 0) {
    fail(`Node ${process.versions.node} is too old (this React Native needs ${minNode.join('.')} or newer)`, 'Install a newer Node LTS from nodejs.org (or use nvm)');
  } else {
    ok(`Node ${process.versions.node}`);
  }

  const npm = run('npm --version');
  if (npm.code === 0) ok(`npm ${npm.out.split('\n')[0]}`);
  else fail('npm not found on PATH', 'Reinstall Node.js from nodejs.org (npm comes with it)');

  if (!IS_WIN) {
    const wm = run('watchman --version');
    if (wm.code === 0) ok('watchman installed');
    else warn('watchman not installed (optional, but makes Metro faster and avoids file-watch errors)', IS_MAC ? 'brew install watchman' : 'Install watchman from your package manager');
  }

  /* 3. Java */
  section('3. Java (JDK)');
  const needJava = rnMinor >= 73 ? 17 : 11;
  const java = run('java -version');
  if (java.code !== 0 || !/version/i.test(java.out)) {
    fail('java not found on PATH', `Install JDK ${needJava} (Temurin or Zulu) and make sure "java -version" works in a new terminal`);
  } else {
    const m = java.out.match(/version "(\d+)(?:\.(\d+))?/);
    const major = m ? (m[1] === '1' ? Number(m[2]) : Number(m[1])) : 0;
    if (major < needJava) {
      fail(`Java ${major} is too old (needs JDK ${needJava})`, `Install JDK ${needJava} and point JAVA_HOME and PATH to it`);
    } else if (major > 17 && rnMinor < 80) {
      warn(`Java ${major} found. This React Native version is tested with JDK 17; newer JDKs can break the Gradle build`, 'Install JDK 17 and set JAVA_HOME to it');
    } else {
      ok(`Java ${major}`);
    }
  }
  const javaHome = process.env.JAVA_HOME;
  if (!javaHome) {
    warn('JAVA_HOME is not set', IS_WIN ? 'Set JAVA_HOME to your JDK folder in System Environment Variables' : 'export JAVA_HOME=/path/to/jdk in your shell profile');
  } else if (!exists(path.join(javaHome, 'bin', IS_WIN ? 'java.exe' : 'java'))) {
    fail(`JAVA_HOME points to a folder without bin/java: ${javaHome}`, 'Fix JAVA_HOME so it points to the JDK root folder');
  } else {
    ok(`JAVA_HOME = ${javaHome}`);
  }

  /* 4. Android SDK */
  section('4. Android SDK');
  const localProps = readText(path.join(androidDir, 'local.properties'));
  const fromLocal = localProps && (localProps.match(/^\s*sdk\.dir\s*=\s*(.+)$/m) || [])[1];
  const defaults = IS_WIN
    ? [path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk')]
    : IS_MAC
    ? [path.join(os.homedir(), 'Library', 'Android', 'sdk')]
    : [path.join(os.homedir(), 'Android', 'Sdk')];
  const envSdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const cleanedLocal = fromLocal ? fromLocal.trim().replace(/\\\\/g, '\\').replace(/\\:/g, ':') : null;
  const sdk = [envSdk, cleanedLocal, ...defaults].find((p) => p && exists(p));

  if (!envSdk) {
    warn(
      'ANDROID_HOME is not set',
      IS_WIN
        ? 'Add ANDROID_HOME = %LOCALAPPDATA%\\Android\\Sdk and add %ANDROID_HOME%\\platform-tools to PATH'
        : 'export ANDROID_HOME=$HOME/Android/Sdk (macOS: $HOME/Library/Android/sdk) and add $ANDROID_HOME/platform-tools to PATH'
    );
  }
  if (!sdk) {
    fail('Android SDK folder not found', 'Install Android Studio, open SDK Manager, install the Android SDK, then set ANDROID_HOME');
  } else {
    ok(`Android SDK at ${sdk}`);
    if (!cleanedLocal && !envSdk) {
      warn('android/local.properties has no sdk.dir and ANDROID_HOME is unset, so Gradle may not find the SDK', `Create android/local.properties with: sdk.dir=${sdk.replace(/\\/g, '\\\\')}`);
    }
    if (exists(path.join(sdk, 'platform-tools'))) ok('platform-tools installed');
    else fail('platform-tools missing in the SDK (no adb)', 'Android Studio -> SDK Manager -> SDK Tools -> Android SDK Platform-Tools');
    if (!exists(path.join(sdk, 'cmdline-tools'))) {
      warn('cmdline-tools not installed (needed for some builds and CLI tools)', 'SDK Manager -> SDK Tools -> Android SDK Command-line Tools (latest)');
    }
  }

  /* 5. Gradle project config */
  section('5. Gradle project');
  const rootGradle = readText(path.join(androidDir, 'build.gradle')) || '';
  const grab = (re) => (rootGradle.match(re) || [])[1];
  const compileSdk = grab(/compileSdkVersion\s*=\s*(\d+)/);
  const targetSdk = grab(/targetSdkVersion\s*=\s*(\d+)/);
  const buildTools = grab(/buildToolsVersion\s*=\s*"([^"]+)"/);
  const ndkVersion = grab(/ndkVersion\s*=\s*"([^"]+)"/);

  if (sdk) {
    if (compileSdk) {
      if (hasPlatform(sdk, compileSdk)) ok(`Android platform ${compileSdk} installed`);
      else fail(`Android platform ${compileSdk} (compileSdk) is not installed`, `SDK Manager -> SDK Platforms -> Android API ${compileSdk}`);
    }
    if (targetSdk && targetSdk !== compileSdk && !hasPlatform(sdk, targetSdk)) {
      warn(`Android platform ${targetSdk} (targetSdk) is not installed`, `SDK Manager -> SDK Platforms -> Android API ${targetSdk}`);
    }
    if (buildTools) {
      if (listDir(path.join(sdk, 'build-tools')).includes(buildTools)) ok(`Build-tools ${buildTools} installed`);
      else fail(`Build-tools ${buildTools} not installed`, `SDK Manager -> SDK Tools -> Show Package Details -> Android SDK Build-Tools ${buildTools}`);
    }
    if (ndkVersion) {
      if (listDir(path.join(sdk, 'ndk')).includes(ndkVersion)) ok(`NDK ${ndkVersion} installed`);
      else warn(`NDK ${ndkVersion} not installed. Gradle will try to download it, which fails when offline`, `SDK Manager -> SDK Tools -> NDK (Side by side) ${ndkVersion}`);
    }
  } else {
    info('Skipping SDK component checks because the SDK was not found');
  }

  const wrapperName = IS_WIN ? 'gradlew.bat' : 'gradlew';
  const wrapperPath = path.join(androidDir, wrapperName);
  if (!exists(wrapperPath)) {
    fail(`android/${wrapperName} is missing`, 'Restore the android/ folder from git, or re-create it from a fresh React Native template');
  } else {
    ok(`android/${wrapperName} found`);
    if (!IS_WIN) {
      try {
        fs.accessSync(wrapperPath, fs.constants.X_OK);
      } catch {
        fail('android/gradlew is not executable', 'Run: chmod +x android/gradlew');
      }
    }
  }
  const wrapperProps = readText(path.join(androidDir, 'gradle', 'wrapper', 'gradle-wrapper.properties'));
  const gradleVer = wrapperProps && (wrapperProps.match(/gradle-([\d.]+)-/) || [])[1];
  if (gradleVer) ok(`Gradle wrapper ${gradleVer}`);
  else warn('Could not read the Gradle version from gradle-wrapper.properties');

  const appGradle = readText(path.join(androidDir, 'app', 'build.gradle')) || '';
  const appId = (appGradle.match(/applicationId\s+"([^"]+)"/) || appGradle.match(/applicationId\s*=\s*"([^"]+)"/) || [])[1];
  if (appId) ok(`applicationId: ${appId}`);
  else warn('Could not find applicationId in android/app/build.gradle');

  if (exists(path.join(androidDir, 'app', 'debug.keystore'))) ok('debug.keystore present (release test builds are signed with it by default)');
  else warn('android/app/debug.keystore is missing', 'Restore it from git, or generate one with keytool (see the React Native template)');

  const gradleProps = readText(path.join(androidDir, 'gradle.properties')) || '';
  if (/hermesEnabled\s*=\s*true/.test(gradleProps)) ok('Hermes enabled');
  else if (/hermesEnabled\s*=\s*false/.test(gradleProps)) warn('Hermes is disabled. Release builds will be larger and slower', 'Set hermesEnabled=true in android/gradle.properties');

  /* 6. Phone / adb */
  section('6. Phone connection (adb)');
  const sdkAdb = sdk ? path.join(sdk, 'platform-tools', IS_WIN ? 'adb.exe' : 'adb') : null;
  const adbOnPath = run('adb version');
  if (adbOnPath.code === 0) ok('adb is on PATH');
  else if (sdkAdb && exists(sdkAdb)) warn('adb exists in the SDK but is not on PATH, so "adb" commands will not work in your terminal', IS_WIN ? 'Add %ANDROID_HOME%\\platform-tools to PATH' : 'Add $ANDROID_HOME/platform-tools to PATH');
  else fail('adb not found', 'Install Android SDK Platform-Tools and add the folder to PATH');

  const adbCmd = adbOnPath.code === 0 ? 'adb' : sdkAdb && exists(sdkAdb) ? `"${sdkAdb}"` : null;
  if (adbCmd) {
    const dev = run(`${adbCmd} devices`);
    const lines = dev.out.split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith('*'));
    if (!lines.length) {
      warn(
        'No phone or emulator detected',
        'Enable Developer options + USB debugging, set USB mode to File transfer, use a data cable, then run: adb kill-server && adb devices' +
          (IS_WIN ? ' (Windows may also need your phone maker\'s USB driver)' : '')
      );
    }
    lines.forEach((l) => {
      const [serial, state] = l.split(/\s+/);
      if (state === 'device') ok(`Device ready: ${serial}`);
      else if (state === 'unauthorized') fail(`Device ${serial} is unauthorized`, 'Unlock the phone and tap "Allow" on the USB debugging prompt (or revoke USB debugging authorizations and reconnect)');
      else if (state === 'offline') warn(`Device ${serial} is offline`, 'Reconnect the cable, then run: adb kill-server && adb start-server');
      else warn(`Device ${serial}: ${state}`);
    });
  }

  /* 7. Ports */
  section('7. Metro port');
  const free = await checkPortFree(8081);
  if (free) ok('Port 8081 is free for Metro');
  else warn('Port 8081 is already in use (Metro may already be running, or another program uses it)', 'Close the other Metro terminal, or start Metro on another port: npx react-native start --port 8082');

  finish();
}

main().catch((e) => {
  console.error(red('Check crashed: ') + (e && e.message ? e.message : e));
  process.exit(2);
});
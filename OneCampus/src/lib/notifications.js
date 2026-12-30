import { AppState, Platform } from 'react-native';
import { addDays, todayInZone } from '@/lib/dates';
import { getBaseSnapshot, projectSetupState } from '@/lib/offlineEngine';
import { getQueuedMarks } from '@/lib/offlineQueue';
import { kv } from '@/lib/storage';

const CHANNEL_ID = 'bitattend-classes';
const PREF_CLASS_KEY = 'notifications:preClassEnabled';
const PREF_NUDGE_KEY = 'notifications:eveningNudgeEnabled';
const MAX_CLASS_TRIGGERS = 36;
let debounceTimer = null;
let permissionAsked = false;
let lastSetupId = null;
let appStateSub = null;

export const getPreClassRemindersEnabled = () => kv.getString(PREF_CLASS_KEY) !== '0';
export const getEveningNudgeEnabled = () => kv.getString(PREF_NUDGE_KEY) !== '0';
export const getRemindersEnabled = () => getPreClassRemindersEnabled() || getEveningNudgeEnabled();

const getNotifee = () => {
  if (process.env.JEST_WORKER_ID || Platform.OS === 'web') return null;
  try {
    return require('@notifee/react-native');
  } catch {
    return null;
  }
};

const ensureChannel = async (mod) => {
  const notifee = mod?.default || mod;
  const AndroidImportance = mod?.AndroidImportance;
  if (Platform.OS === 'android' && notifee?.createChannel) {
    await notifee.createChannel({
      id: CHANNEL_ID,
      name: 'Class & Attendance Reminders',
      importance: AndroidImportance?.HIGH ?? 4,
      sound: 'default',
      vibration: true,
    });
  }
};

const cancelAllScheduledTriggers = async () => {
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  try {
    const existingIds = await notifee?.getTriggerNotificationIds?.();
    if (Array.isArray(existingIds) && existingIds.length) {
      await notifee?.cancelTriggerNotifications?.(existingIds);
    }
  } catch {
    /* ignore */
  }
};

const handleToggleUpdate = async (setupId) => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (!getPreClassRemindersEnabled() && !getEveningNudgeEnabled()) {
    await cancelAllScheduledTriggers();
    return;
  }
  if (setupId) {
    scheduleReminderSync(setupId);
  } else {
    await cancelAllScheduledTriggers();
  }
};

export const setPreClassRemindersEnabled = async (enabled, setupId = null) => {
  const next = Boolean(enabled);
  kv.set(PREF_CLASS_KEY, next ? '1' : '0');
  await handleToggleUpdate(setupId);
  return next;
};

export const setEveningNudgeEnabled = async (enabled, setupId = null) => {
  const next = Boolean(enabled);
  kv.set(PREF_NUDGE_KEY, next ? '1' : '0');
  await handleToggleUpdate(setupId);
  return next;
};

export const setRemindersEnabled = async (enabled, setupId = null) => {
  const next = Boolean(enabled);
  kv.set(PREF_CLASS_KEY, next ? '1' : '0');
  kv.set(PREF_NUDGE_KEY, next ? '1' : '0');
  await handleToggleUpdate(setupId);
  return next;
};

const toEpochMs = (dateIso, hhmm) => {
  if (!dateIso || !hhmm) return null;
  const [y, m, d] = String(dateIso).split('-').map(Number);
  const [hh, mm] = String(hhmm).split(':').map(Number);
  if (!y || !m || !d || !Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
};

const isAuthorizedStatus = (settings, mod) => {
  const status = settings?.authorizationStatus;
  if (status === undefined || status === null) return true;
  const AuthStatus = mod?.AuthorizationStatus;
  const authorized = AuthStatus?.AUTHORIZED ?? 1;
  const provisional = AuthStatus?.PROVISIONAL ?? 2;
  return status === authorized || status === provisional;
};

const isExactAlarmEnabled = (settings, mod) => {
  if (Platform.OS !== 'android') return false;
  const AndroidSetting = mod?.AndroidNotificationSetting;
  const enabledVal = AndroidSetting?.ENABLED ?? 1;
  return settings?.android?.alarm === enabledVal;
};

const createTriggerSafe = async (notifee, mod, notification, triggerMs, exactAlarmAllowed) => {
  const TriggerType = mod?.TriggerType;
  const AlarmType = mod?.AlarmType;
  if (!notifee?.createTriggerNotification || !TriggerType) return false;

  if (Platform.OS === 'android' && AlarmType) {
    const alarmType = exactAlarmAllowed
      ? (AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE ?? 3)
      : (AlarmType.SET_AND_ALLOW_WHILE_IDLE ?? 1);
    try {
      await notifee.createTriggerNotification(notification, {
        type: TriggerType.TIMESTAMP,
        timestamp: triggerMs,
        alarmManager: { type: alarmType },
      });
      return true;
    } catch {
      /* fallback to inexact WorkManager trigger below */
    }
  }

  try {
    await notifee.createTriggerNotification(notification, {
      type: TriggerType.TIMESTAMP,
      timestamp: triggerMs,
    });
    return true;
  } catch {
    return false;
  }
};

const attachAppStateListener = () => {
  if (appStateSub || process.env.JEST_WORKER_ID || Platform.OS === 'web') return;
  try {
    appStateSub = AppState.addEventListener?.('change', (state) => {
      if (state === 'active' && lastSetupId && getRemindersEnabled()) {
        scheduleReminderSync(lastSetupId);
      }
    });
  } catch {
    /* ignore */
  }
};

const runSync = async (setupId) => {
  const preClassOn = getPreClassRemindersEnabled();
  const nudgeOn = getEveningNudgeEnabled();
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  const TriggerType = mod?.TriggerType;
  if (!notifee || !TriggerType || !setupId) return;

  if (!preClassOn && !nudgeOn) {
    await cancelAllScheduledTriggers();
    return;
  }

  const base = getBaseSnapshot(setupId);
  if (!base?.setup) return;

  try {
    let settings = await notifee.getNotificationSettings?.();
    if (!isAuthorizedStatus(settings, mod) && !permissionAsked) {
      permissionAsked = true;
      settings = await notifee.requestPermission?.();
    }
    if (!isAuthorizedStatus(settings, mod)) return;

    await ensureChannel(mod);

    const exactAlarmAllowed = isExactAlarmEnabled(settings, mod);
    const todayIso = todayInZone(base.setup.timezone);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(todayIso, i));
    const projected = projectSetupState(setupId, base, getQueuedMarks(setupId), { dates });
    const now = Date.now();

    await cancelAllScheduledTriggers();

    let scheduled = 0;
    if (preClassOn) {
      for (const d of dates) {
        if (scheduled >= MAX_CLASS_TRIGGERS) break;
        const list = projected.daysByDate?.[d] || [];
        for (const c of list) {
          if (scheduled >= MAX_CLASS_TRIGGERS) break;
          if (c.lock || c.status === 'cancelled') continue;
          if (c.status && c.status !== 'pending') continue;
          const startMs = toEpochMs(d, c.plannedStartTime || c.startTime || c.start);
          if (!startMs) continue;
          const triggerMs = startMs - 10 * 60 * 1000;
          if (triggerMs <= now + 30 * 1000) continue;

          const name = c.name || c.subject?.name || 'Class';
          const timeStr = c.plannedStartTime || c.startTime || c.start || '';
          const meta = [timeStr, c.room].filter(Boolean).join(' · ');

          const ok = await createTriggerSafe(
            notifee,
            mod,
            {
              id: `cls-${setupId}-${d}-${c.id || scheduled}`,
              title: `${name} starts in 10 min`,
              body: meta || 'Tap to view your schedule',
              android: { channelId: CHANNEL_ID, pressAction: { id: 'default' } },
            },
            triggerMs,
            exactAlarmAllowed
          );
          if (ok) scheduled += 1;
        }
      }
    }

    // Evening nudge at 20:30 if today still has pending classes
    if (nudgeOn) {
      const todayPending = (projected.daysByDate?.[todayIso] || []).filter(
        (c) => !c.lock && (!c.status || c.status === 'pending')
      );
      if (todayPending.length > 0) {
        const nudgeMs = toEpochMs(todayIso, '20:30');
        if (nudgeMs && nudgeMs > now + 60 * 1000) {
          await createTriggerSafe(
            notifee,
            mod,
            {
              id: `nudge-${setupId}-${todayIso}`,
              title: `${todayPending.length} ${todayPending.length === 1 ? 'class' : 'classes'} left unmarked today`,
              body: 'Tap to mark today’s attendance in BitAttend',
              android: { channelId: CHANNEL_ID, pressAction: { id: 'default' } },
            },
            nudgeMs,
            exactAlarmAllowed
          );
        }
      }
    }
  } catch {
    /* ignore notification permission/platform errors */
  }
};

export const scheduleReminderSync = (setupId) => {
  if (
    process.env.JEST_WORKER_ID ||
    Platform.OS === 'web' ||
    !setupId ||
    (!getPreClassRemindersEnabled() && !getEveningNudgeEnabled())
  ) {
    return;
  }
  lastSetupId = setupId;
  attachAppStateListener();
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    runSync(setupId).catch(() => {});
  }, 700);
};

export const getNotificationDiagnostics = async () => {
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  if (!notifee) {
    return {
      supported: false,
      authorized: true,
      exactAlarm: true,
      batteryOptimized: false,
      scheduledCount: 0,
    };
  }
  try {
    const [settings, ids, batteryOptimized] = await Promise.all([
      notifee.getNotificationSettings?.(),
      notifee.getTriggerNotificationIds?.(),
      Platform.OS === 'android' ? notifee.isBatteryOptimizationEnabled?.() : Promise.resolve(false),
    ]);
    return {
      supported: true,
      authorized: isAuthorizedStatus(settings, mod),
      exactAlarm: isExactAlarmEnabled(settings, mod),
      batteryOptimized: Boolean(batteryOptimized),
      scheduledCount: Array.isArray(ids) ? ids.length : 0,
    };
  } catch {
    return {
      supported: true,
      authorized: false,
      exactAlarm: false,
      batteryOptimized: false,
      scheduledCount: 0,
    };
  }
};

export const requestNotificationPermission = async (setupId = null) => {
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  if (!notifee) return false;
  try {
    const settings = await notifee.requestPermission?.();
    if (isAuthorizedStatus(settings, mod)) {
      if (setupId) scheduleReminderSync(setupId);
      return true;
    }
    await notifee.openNotificationSettings?.();
    return false;
  } catch {
    return false;
  }
};

export const openExactAlarmSettings = async () => {
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  try {
    await notifee?.openAlarmPermissionSettings?.();
  } catch {
    /* ignore */
  }
};

export const openBatterySettings = async () => {
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  try {
    await notifee?.openBatteryOptimizationSettings?.();
  } catch {
    /* ignore */
  }
};

export const sendTestNotification = async () => {
  const mod = getNotifee();
  const notifee = mod?.default || mod;
  if (!notifee) return { ok: false, reason: 'unavailable' };
  try {
    let settings = await notifee.getNotificationSettings?.();
    if (!isAuthorizedStatus(settings, mod)) {
      settings = await notifee.requestPermission?.();
    }
    if (!isAuthorizedStatus(settings, mod)) {
      return { ok: false, reason: 'denied' };
    }
    await ensureChannel(mod);
    await notifee.displayNotification({
      title: 'BitAttend alerts are working',
      body: 'You will receive class reminders and unmarked nudges on time.',
      android: { channelId: CHANNEL_ID, pressAction: { id: 'default' } },
    });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'error' };
  }
};

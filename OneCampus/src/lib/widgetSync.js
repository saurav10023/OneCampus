import { NativeModules, Platform } from 'react-native';
import { getCached } from '@/lib/appCache';
import { adviceOf, readRow, rowsOf } from '@/lib/attendance';
import { isVisibleClass, nowMinutesInZone, todayInZone } from '@/lib/dates';
import { getBaseSnapshot, projectSetupState } from '@/lib/offlineEngine';
import { getQueuedMarks, overlayQueuedMarksOnAttendance, overlayQueuedMarksOnClasses } from '@/lib/offlineQueue';

const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

const pickTodayClasses = (setupId, setup, todayIso, projected, vm) => {
  const todayCache = getCached(`setup:${setupId}:today`)?.value;
  if (todayCache && String(todayCache.date || '').slice(0, 10) === todayIso && Array.isArray(todayCache.classes)) {
    return todayCache.classes;
  }
  const ttCache = getCached(`setup:${setupId}:timetable:current`)?.value;
  const ttDays = ttCache?.week?.days || ttCache?.days;
  if (Array.isArray(ttDays)) {
    const match = ttDays.find((d) => String(d?.date || '').slice(0, 10) === todayIso);
    if (match && Array.isArray(match.classes)) return match.classes;
  }
  if (projected?.daysByDate?.[todayIso]?.length) {
    return projected.daysByDate[todayIso];
  }
  if (vm?.today && String(vm.today.date || '').slice(0, 10) === todayIso && Array.isArray(vm.today.classes)) {
    return vm.today.classes;
  }
  return [];
};

const toneRank = (level) => {
  if (level === 'must' || level === 'cant_skip') return 0;
  if (level === 'should' || level === 'close') return 1;
  return 2;
};

export const syncHomeWidget = (setupId, overrides = {}) => {
  if (process.env.JEST_WORKER_ID || Platform.OS !== 'android' || !setupId) return;
  const bridge = NativeModules?.WidgetBridge;
  if (!bridge || typeof bridge.updateWidget !== 'function') return;

  try {
    const base = getBaseSnapshot(setupId);
    const vm = getCached('home:vm')?.value;
    const setup = overrides.setup || base?.setup || vm?.setup;
    if (!setup) return;

    const todayIso = todayInZone(setup.timezone);
    const queued = getQueuedMarks(setupId);
    const projected = base ? projectSetupState(setupId, base, queued, { dates: [todayIso] }) : null;

    const rawClasses = Array.isArray(overrides.todayClasses)
      ? overrides.todayClasses
      : pickTodayClasses(setupId, setup, todayIso, projected, vm);

    const overlaid = overlayQueuedMarksOnClasses(setupId, rawClasses, queued) || [];
    const todayClasses = overlaid
      .filter((c) => c && isVisibleClass(c, setup, todayIso))
      .sort(
        (a, b) =>
          toMin(a.plannedStartTime || a.startTime || a.start) -
          toMin(b.plannedStartTime || b.startTime || b.start)
      );

    const nowMin = nowMinutesInZone(setup.timezone);
    const activeToday = todayClasses.filter((c) => !c.lock && c.status !== 'cancelled');
    const pendingCount = activeToday.filter((c) => !c.status || c.status === 'pending').length;
    const nextClass =
      activeToday.find((c) => toMin(c.plannedEndTime || c.endTime || c.end || '23:59') > nowMin) || null;

    // Build subject-level critical / must attend / should attend counts & rows
    const target = Number(setup.targetPercentage ?? 75);
    const ovCache = getCached(`setup:${setupId}:overview:false`)?.value;
    const rawOv = projected?.overview || ovCache || null;
    const effectiveOv = rawOv ? overlayQueuedMarksOnAttendance(setupId, rawOv, queued) : null;
    const rawRows = effectiveOv ? rowsOf(effectiveOv).map(readRow) : vm?.att?.subjects || [];

    let mustCount = 0;
    let shouldCount = 0;
    const subjectEntries = [];
    const adviceBySubjId = new Map();

    for (const row of rawRows) {
      const sid = String(row?.id ?? row?._id ?? '');
      const adv = adviceOf(row, target, 1, row?.left);
      if (!adv) continue;
      if (sid) adviceBySubjId.set(sid, adv);
      if (adv.level === 'must' || adv.level === 'cant_skip') mustCount += 1;
      else if (adv.level === 'should' || adv.level === 'close') shouldCount += 1;

      const pctText = adv.pct != null ? `${Math.round(adv.pct)}%` : '--';
      const tag =
        adv.level === 'must' || adv.level === 'cant_skip'
          ? 'Must'
          : adv.level === 'should' || adv.level === 'close'
            ? 'Should'
            : '';
      subjectEntries.push({
        name: row.code || row.name || 'Subject',
        value: tag ? `${pctText} · ${tag}` : pctText,
        tone: adv.toneKey || 'neutral',
        rank: toneRank(adv.level),
        pct: adv.pct ?? 999,
      });
    }

    subjectEntries.sort((a, b) => a.rank - b.rank || a.pct - b.pct);
    const subjects = subjectEntries.slice(0, 4).map(({ name, value, tone }) => ({ name, value, tone }));

    // Overall attendance %
    const ovTot = effectiveOv?.overall || vm?.att || {};
    const ovAtt = Number(ovTot.attended ?? ovTot.att ?? 0);
    const ovHeld = Number(ovTot.held ?? 0);
    const ovPct = ovHeld > 0 ? Math.round((ovAtt / ovHeld) * 100) : null;
    const overallPctText = ovPct != null ? `${ovPct}%` : '';
    const overallTone = ovPct == null ? 'brand' : ovPct >= target ? 'ok' : ovPct >= target - 5 ? 'warn' : 'bad';

    // Detect holiday / free day today
    const todayCache = getCached(`setup:${setupId}:today`)?.value;
    const todayEvents = (todayCache?.events || vm?.events || []).filter((e) => {
      const s = String(e?.startDate || e?.start || '').slice(0, 10);
      const end = String(e?.endDate || e?.end || s).slice(0, 10);
      return (e?.type === 'holiday' || e?.type === 'break') && s && s <= todayIso && end >= todayIso;
    });
    const holidayClassTitle = todayClasses.find(
      (c) => c.status === 'cancelled' && (c.cancelledBy?.type === 'holiday' || /holiday/i.test(c.cancelledBy?.title || c.reason || ''))
    )?.cancelledBy?.title;
    const holidayTitle = todayEvents[0]?.title || holidayClassTitle || '';
    const isHolidayToday = activeToday.length === 0 && Boolean(holidayTitle);
    const isFreeDayToday = activeToday.length === 0 && !isHolidayToday && todayClasses.length === 0;

    // Next class live status & badge
    let nextEyebrow = 'UP NEXT';
    let nextEyebrowTone = 'brand';
    let nextTime = '';
    let nextBadge = '';
    let nextBadgeTone = 'neutral';
    if (isHolidayToday) {
      nextEyebrow = 'HOLIDAY';
      nextEyebrowTone = 'warn';
      nextTime = 'Day off';
    } else if (isFreeDayToday) {
      nextEyebrow = 'FREE DAY';
      nextEyebrowTone = 'ok';
      nextTime = '0 classes';
    } else if (nextClass) {
      const start = nextClass.plannedStartTime || nextClass.startTime || nextClass.start || '';
      const end = nextClass.plannedEndTime || nextClass.endTime || nextClass.end || '';
      if (start && toMin(start) <= nowMin && (!end || toMin(end) > nowMin)) {
        nextEyebrow = 'NOW';
        nextEyebrowTone = 'ok';
      }
      nextTime = [start, end].filter(Boolean).join('–');
      const nextSid = String(nextClass.subjectId?._id ?? nextClass.subjectId ?? nextClass.subject?._id ?? nextClass.subject ?? '');
      const nextAdv = adviceBySubjId.get(nextSid);
      if (nextAdv && nextAdv.label) {
        nextBadge = nextAdv.label;
        nextBadgeTone = nextAdv.toneKey || 'neutral';
      }
    }

    const pendingText = isHolidayToday
      ? 'Holiday — attendance unaffected'
      : pendingCount > 0
        ? `${pendingCount} ${pendingCount === 1 ? 'class' : 'classes'} unmarked today`
        : 'All classes marked today';

    const payload = {
      setupName: setup.name || 'BitAttend',
      mustCount,
      shouldCount,
      hasAttendance: rawRows.length > 0,
      overallPctText,
      overallTone,
      nextEyebrow,
      nextEyebrowTone,
      nextBadge,
      nextBadgeTone,
      nextTime,
      pendingCount,
      pendingText,
      nextClassTitle: isHolidayToday
        ? holidayTitle
        : isFreeDayToday
          ? 'No classes today'
          : nextClass
            ? nextClass.name || nextClass.subject?.name || 'Class'
            : 'No more classes today',
      nextClassMeta: isHolidayToday
        ? 'No regular classes count against attendance'
        : isFreeDayToday
          ? 'Enjoy your free day'
          : nextClass
            ? [nextClass.room, nextClass.classType || nextClass.type].filter(Boolean).join(' · ') || 'Scheduled today'
            : pendingText,
      subjects,
      updatedAt: Date.now(),
    };

    bridge.updateWidget(JSON.stringify(payload));
  } catch {
    /* ignore widget bridge errors */
  }
};

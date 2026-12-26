import { getCached, hydratePersistedValue, setCached } from '@/lib/appCache';
import { pctOf, round1, statusDelta } from '@/lib/attendance';
import { addDays, isWithinSetupDates, todayInZone } from '@/lib/dates';

const DEFAULT_SPAN_DAYS = 180;

const ymd = (v) => (v ? String(v).slice(0, 10) : '');
const idOf = (x) => (x && typeof x === 'object' ? String(x._id ?? x.id ?? '') : x == null ? '' : String(x));
const refId = (x) => (x && typeof x === 'object' ? idOf(x) : x == null ? '' : String(x));

const utcDayOf = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? -1 : d.getUTCDay();
};

const baseKey = (setupId) => `offlineBase:${setupId}`;

export const getBaseSnapshot = (setupId) => {
  if (!setupId) return null;
  return getCached(baseKey(setupId))?.value || null;
};

export const hydrateBaseSnapshot = async (setupId) => {
  if (!setupId) return null;
  const mem = getBaseSnapshot(setupId);
  if (mem) return mem;
  return (await hydratePersistedValue(baseKey(setupId))) || null;
};

export const updateBaseSnapshot = (setupId, patch = {}) => {
  if (!setupId) return null;
  const prev = getBaseSnapshot(setupId) || {};
  const next = {
    ...prev,
    ...patch,
    daysByDate: patch.daysByDate
      ? { ...(prev.daysByDate || {}), ...patch.daysByDate }
      : prev.daysByDate || {},
    updatedAt: Date.now(),
  };
  setCached(baseKey(setupId), next, { persist: true });
  return next;
};

export const recordOccurrencesInBase = (setupId, itemsOrDayMap) => {
  if (!setupId || !itemsOrDayMap) return;
  const patchDays = {};
  if (Array.isArray(itemsOrDayMap)) {
    for (const day of itemsOrDayMap) {
      if (day?.date) patchDays[ymd(day.date)] = Array.isArray(day.classes) ? day.classes : [];
    }
  } else if (typeof itemsOrDayMap === 'object') {
    for (const [d, list] of Object.entries(itemsOrDayMap)) {
      if (d && Array.isArray(list)) patchDays[ymd(d)] = list;
    }
  }
  if (Object.keys(patchDays).length) {
    updateBaseSnapshot(setupId, { daysByDate: patchDays });
  }
};

const isCancellingEvent = (ev) => {
  if (!ev) return false;
  const confirmed = ev.confirmed !== false && ev.confirmedAt !== null;
  if (!confirmed || ev.type === 'quiz') return false;
  if (typeof ev.affectsClasses === 'boolean') return ev.affectsClasses;
  return ev.type === 'holiday' || ev.type === 'break';
};

const eventCoversClass = (ev, dateIso, startTime, endTime) => {
  if (!isCancellingEvent(ev)) return false;
  const s = ymd(ev.startDate ?? ev.start ?? ev.date);
  const e = ymd(ev.endDate ?? ev.end) || s;
  if (!s || dateIso < s || dateIso > e) return false;
  if (ev.startTime && ev.endTime && startTime && endTime) {
    return ev.startTime < endTime && startTime < ev.endTime;
  }
  return true;
};

const ruleMatchesDate = (rule, dateIso) => {
  if (!rule || rule.isActive === false) return false;
  const wd = utcDayOf(dateIso);
  const rawDay = rule.weekday ?? rule.dayOfWeek;
  if (wd < 0 || rawDay == null || Number(rawDay) !== wd) return false;
  const s = ymd(rule.effectiveStartDate);
  const e = ymd(rule.effectiveEndDate);
  if (s && dateIso < s) return false;
  if (e && dateIso > e) return false;
  return true;
};

const toSubjectObj = (raw, fallbackId = '', fallbackMeta = null) => {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const sid = idOf(obj) || fallbackId || '';
  const name = obj.name || obj.subjectName || fallbackMeta?.name || '';
  const code = obj.code ?? fallbackMeta?.code ?? '';
  const color = obj.color || fallbackMeta?.color || '';
  if (!sid && !name) return null;
  return {
    ...(sid ? { _id: sid, id: sid } : {}),
    name: name || 'Class',
    code: code || '',
    color: color || '#6366F1',
    isActive: obj.isActive !== false,
  };
};

const normProjectedOcc = (occ, subjectById, setup) => {
  const occSubjRaw =
    (occ.subject && typeof occ.subject === 'object' ? occ.subject : null) ||
    (occ.subjectId && typeof occ.subjectId === 'object' ? occ.subjectId : null);
  const sid = refId(occ.subject ?? occ.subjectId) || idOf(occSubjRaw);
  const subj = subjectById.get(sid) || occSubjRaw || null;
  const subjObj = toSubjectObj(subj, sid, { name: occ.name, code: occ.code, color: occ.color });
  return {
    ...occ,
    _id: occ._id || occ.id,
    id: occ.id || occ._id,
    subject: subjObj || occ.subject || sid,
    subjectId: subjObj || occ.subjectId || sid,
    name: subjObj?.name || occ.name || 'Class',
    code: subjObj?.code || occ.code || '',
    color: subjObj?.color || occ.color || '#6366F1',
    plannedStartTime: occ.plannedStartTime || occ.startTime || occ.start || '09:00',
    plannedEndTime: occ.plannedEndTime || occ.endTime || occ.end || '10:00',
    startTime: occ.plannedStartTime || occ.startTime || occ.start || '09:00',
    endTime: occ.plannedEndTime || occ.endTime || occ.end || '10:00',
    attendanceUnits: Number(occ.attendanceUnits) || 1,
    classType: occ.classType || 'lecture',
    status: occ.status || 'pending',
    lock: occ.lock || null,
    isOutOfRange: !isWithinSetupDates(ymd(occ.date), setup),
  };
};

const buildPredictedOcc = (rule, dateIso, subjectById, events) => {
  const ruleSubjRaw =
    (rule.subject && typeof rule.subject === 'object' ? rule.subject : null) ||
    (rule.subjectId && typeof rule.subjectId === 'object' ? rule.subjectId : null);
  const sid = refId(rule.subjectId ?? rule.subject) || idOf(ruleSubjRaw);
  const subj = subjectById.get(sid) || ruleSubjRaw || null;
  const subjObj = toSubjectObj(subj, sid, {
    name: rule.subjectName || rule.name,
    code: rule.subjectCode || rule.code,
    color: rule.color,
  });
  const rid = idOf(rule);
  const start = rule.startTime || '09:00';
  const end = rule.endTime || '10:00';
  const cancelledBy = events.find((ev) => eventCoversClass(ev, dateIso, start, end));
  const id = `pred:${rid}:${dateIso}`;
  return {
    _id: id,
    id,
    predictedOffline: true,
    recurringRuleId: rid,
    ruleId: rid,
    date: dateIso,
    subject: subjObj || sid,
    subjectId: subjObj || sid,
    name: subjObj?.name || 'Class',
    code: subjObj?.code || '',
    color: subjObj?.color || '#6366F1',
    plannedStartTime: start,
    plannedEndTime: end,
    startTime: start,
    endTime: end,
    room: rule.room || '',
    professor: rule.professor || '',
    classType: rule.classType || 'lecture',
    attendanceUnits: Number(rule.attendanceUnits) || 1,
    status: cancelledBy ? 'cancelled' : 'pending',
    lock: cancelledBy ? 'cancelled_by_cause' : null,
  };
};

const applyMarksToDayList = (list, markItems, dateIso) => {
  if (!Array.isArray(list) || !list.length || !markItems.length) return list;
  return list.map((c) => {
    const cid = idOf(c);
    const crid = refId(c.recurringRuleId || c.ruleId);
    const match = markItems.find((m) => {
      if (m.occurrenceId && cid && m.occurrenceId === cid) return true;
      if (crid && m.ruleId && m.ruleId === crid && ymd(m.date) === dateIso) return true;
      return false;
    });
    if (!match) return c;
    return {
      ...c,
      status: match.status,
      lock: c.lock,
      queuedOffline: true,
    };
  });
};

const computeSetupSpan = (setup, today) => {
  const s = ymd(setup?.startDate);
  const e = ymd(setup?.endDate);
  return {
    from: s || addDays(today, -DEFAULT_SPAN_DAYS),
    to: e || addDays(today, DEFAULT_SPAN_DAYS),
  };
};

/**
 * Deterministically replays all user-queued mutations onto the latest cached
 * base snapshot for a setup so every offline screen reflects every user edit
 * across restarts without waiting for the network.
 */
export const projectSetupState = (setupId, baseSnap, allOutboxItems = [], options = {}) => {
  const setupItems = (allOutboxItems || []).filter((it) => String(it.setupId) === String(setupId));
  const base = baseSnap || {};

  let setup = base.setup ? { ...base.setup } : options.fallbackSetup ? { ...options.fallbackSetup } : null;
  let subjects = Array.isArray(base.subjects) ? base.subjects.map((s) => ({ ...s })) : [];
  let rules = Array.isArray(base.rules) ? base.rules.map((r) => ({ ...r })) : [];
  let events = Array.isArray(base.events) ? base.events.map((e) => ({ ...e })) : [];
  let extras = Array.isArray(base.extras) ? base.extras.map((x) => ({ ...x })) : [];

  const deletedSubjectIds = new Set();
  const deletedRuleIds = new Set();
  const updatedRuleIds = new Set();
  const deletedEventIds = new Set();
  const newEvents = [];
  const markItems = [];

  for (const item of setupItems) {
    const p = item.payload || {};
    switch (item.kind) {
      case 'setup_update':
        if (setup) setup = { ...setup, ...p };
        break;
      case 'setup_archive':
        if (setup) setup = { ...setup, status: 'archived' };
        break;
      case 'setup_activate':
        if (setup && setup.status === 'archived') setup = { ...setup, status: 'active' };
        break;
      case 'subject_create':
        subjects.push({
          _id: item.tempId,
          id: item.tempId,
          isActive: true,
          ...p,
          offlinePending: true,
        });
        break;
      case 'subject_update':
        subjects = subjects.map((s) => (idOf(s) === String(p.subjectId) ? { ...s, ...p.body, offlinePending: true } : s));
        break;
      case 'subject_archive':
        subjects = subjects.map((s) => (idOf(s) === String(p.subjectId) ? { ...s, isActive: false, offlinePending: true } : s));
        break;
      case 'subject_restore':
        subjects = subjects.map((s) => (idOf(s) === String(p.subjectId) ? { ...s, isActive: true, offlinePending: true } : s));
        break;
      case 'subject_delete':
        deletedSubjectIds.add(String(p.subjectId));
        subjects = subjects.filter((s) => idOf(s) !== String(p.subjectId));
        rules = rules.filter((r) => refId(r.subjectId) !== String(p.subjectId));
        break;
      case 'rule_create':
        rules.push({
          _id: item.tempId,
          id: item.tempId,
          isActive: true,
          ...p,
          offlinePending: true,
        });
        break;
      case 'rule_update':
        updatedRuleIds.add(String(p.ruleId));
        rules = rules.map((r) => (idOf(r) === String(p.ruleId) ? { ...r, ...p.body, offlinePending: true } : r));
        break;
      case 'rule_delete':
        deletedRuleIds.add(String(p.ruleId));
        rules = rules.filter((r) => idOf(r) !== String(p.ruleId));
        break;
      case 'event_create': {
        const type = p.type || 'holiday';
        const ev = {
          _id: item.tempId,
          id: item.tempId,
          ...p,
          type,
          source: 'manual',
          confirmed: true,
          confirmedAt: new Date(item.queuedAt || Date.now()).toISOString(),
          affectsClasses: type === 'quiz' ? false : (p.affectsClasses ?? (type === 'holiday' || type === 'break')),
          offlinePending: true,
        };
        events.push(ev);
        newEvents.push(ev);
        break;
      }
      case 'event_update': {
        let updatedEv = null;
        events = events.map((e) => {
          if (idOf(e) !== String(p.eventId)) return e;
          updatedEv = { ...e, ...p.body, offlinePending: true };
          return updatedEv;
        });
        if (updatedEv) newEvents.push(updatedEv);
        break;
      }
      case 'event_confirm':
        events = events.map((e) =>
          idOf(e) === String(p.eventId)
            ? { ...e, confirmed: true, confirmedAt: new Date(item.queuedAt || Date.now()).toISOString(), offlinePending: true }
            : e
        );
        break;
      case 'event_delete':
        deletedEventIds.add(String(p.eventId));
        events = events.filter((e) => idOf(e) !== String(p.eventId));
        break;
      case 'extra_set': {
        const sid = String(p.subjectId);
        const idx = extras.findIndex((x) => refId(x.subjectId) === sid);
        const entry = {
          subjectId: sid,
          totalCount: Number(p.body?.totalCount) || 0,
          attendedCount: Number(p.body?.attendedCount) || 0,
          missedCount: Number(p.body?.missedCount) || 0,
          note: p.body?.note || '',
          offlinePending: true,
        };
        if (idx >= 0) extras[idx] = { ...extras[idx], ...entry };
        else extras.push(entry);
        break;
      }
      case 'extra_match': {
        const sid = String(p.subjectId);
        const ovRow = (base.overview?.subjects || []).find((row) => idOf(row?.subject || row) === sid);
        const ttAtt = Number(ovRow?.timetable?.attendedUnits ?? p.ttAttended ?? 0);
        const ttHeld = Number(ovRow?.timetable?.heldUnits ?? p.ttHeld ?? 0);
        const colAtt = Number(p.body?.collegeAttended ?? 0);
        const colHeld = Number(p.body?.collegeHeld ?? 0);
        const totalCount = colHeld - ttHeld;
        const attendedCount = colAtt - ttAtt;
        const missedCount = Math.max(0, totalCount - attendedCount);
        const idx = extras.findIndex((x) => refId(x.subjectId) === sid);
        const entry = {
          subjectId: sid,
          totalCount,
          attendedCount,
          missedCount,
          note: p.body?.note || '',
          offlinePending: true,
        };
        if (idx >= 0) extras[idx] = { ...extras[idx], ...entry };
        else extras.push(entry);
        break;
      }
      case 'extra_delete':
        extras = extras.filter((x) => refId(x.subjectId) !== String(p.subjectId));
        break;
      case 'mark':
        markItems.push({
          occurrenceId: String(p.occurrenceId || item.occurrenceId || ''),
          ruleId: p.ruleId ? String(p.ruleId) : '',
          status: p.status ?? item.status,
          override: Boolean(p.override ?? item.override),
          date: ymd(p.date ?? item.date),
          subjectId: String(p.subjectId ?? item.subjectId ?? ''),
          attendanceUnits: Number(p.attendanceUnits ?? item.attendanceUnits) || 1,
          prevStatus: p.prevStatus ?? item.prevStatus ?? 'pending',
        });
        break;
      default:
        break;
    }
  }

  const baseDays = base.daysByDate || {};
  const subjectById = new Map();
  const mergeSubjectEntry = (sid, info) => {
    if (!sid || !info || typeof info !== 'object') return;
    const prev = subjectById.get(sid) || {};
    subjectById.set(sid, {
      ...prev,
      _id: info._id || info.id || prev._id || sid,
      id: info.id || info._id || prev.id || sid,
      name: info.name || info.subjectName || prev.name || '',
      code: info.code ?? prev.code ?? '',
      color: info.color || prev.color || '',
      isActive: info.isActive !== undefined ? info.isActive : prev.isActive !== false,
      targetPercentage: info.targetPercentage ?? prev.targetPercentage,
    });
  };
  for (const row of base.overview?.subjects || []) {
    const info =
      (row?.subject && typeof row.subject === 'object' ? row.subject : null) ||
      (row?.subjectId && typeof row.subjectId === 'object' ? row.subjectId : null) ||
      row;
    const sid = refId(row?.subject || row?.subjectId || row);
    mergeSubjectEntry(sid, {
      ...info,
      name: info?.name || row?.subjectName || row?.name,
      code: info?.code ?? row?.code,
      color: info?.color || row?.color,
    });
  }
  for (const dayList of Object.values(baseDays)) {
    if (!Array.isArray(dayList)) continue;
    for (const occ of dayList) {
      const info =
        (occ?.subject && typeof occ.subject === 'object' ? occ.subject : null) ||
        (occ?.subjectId && typeof occ.subjectId === 'object' ? occ.subjectId : null);
      const sid = refId(occ?.subject ?? occ?.subjectId) || idOf(info);
      if (sid && (info || occ?.name)) {
        mergeSubjectEntry(sid, {
          ...(info || {}),
          name: info?.name || occ?.name,
          code: info?.code ?? occ?.code,
          color: info?.color || occ?.color,
        });
      }
    }
  }
  for (const r of rules) {
    const info =
      (r?.subject && typeof r.subject === 'object' ? r.subject : null) ||
      (r?.subjectId && typeof r.subjectId === 'object' ? r.subjectId : null);
    const sid = idOf(info);
    if (sid) mergeSubjectEntry(sid, info);
  }
  for (const s of subjects) {
    mergeSubjectEntry(idOf(s), s);
  }

  const today = options.todayKey ? ymd(options.todayKey) : todayInZone(setup?.timezone);
  const span = computeSetupSpan(setup, today);
  const rangeFrom = options.from ? ymd(options.from) : span.from;
  const rangeTo = options.to ? ymd(options.to) : span.to;
  const projectedDays = {};
  const hasRuleOrSubjectChange =
    deletedSubjectIds.size > 0 ||
    deletedRuleIds.size > 0 ||
    updatedRuleIds.size > 0 ||
    rules.some((r) => String(idOf(r)).startsWith('temp:')) ||
    newEvents.length > 0 ||
    deletedEventIds.size > 0;

  let cursor = rangeFrom;
  let guard = 0;
  while (cursor && rangeTo && cursor <= rangeTo && guard < 420) {
    guard += 1;
    const rawList = baseDays[cursor];
    let list;
    if (Array.isArray(rawList)) {
      list = rawList
        .map((o) => normProjectedOcc(o, subjectById, setup))
        .filter((o) => {
          const sid = refId(o.subjectId);
          const rid = refId(o.recurringRuleId || o.ruleId);
          if (sid && deletedSubjectIds.has(sid)) return false;
          if (rid && deletedRuleIds.has(rid)) return false;
          return true;
        });

      if (hasRuleOrSubjectChange) {
        // Re-sync edited rule fields on existing occurrences & add locally created rules
        const ruleById = new Map(rules.map((r) => [idOf(r), r]));
        list = list.map((o) => {
          const rid = refId(o.recurringRuleId || o.ruleId);
          const editedRule = rid && updatedRuleIds.has(rid) ? ruleById.get(rid) : null;
          let updated = o;
          if (editedRule) {
            updated = {
              ...updated,
              plannedStartTime: editedRule.startTime || updated.plannedStartTime,
              plannedEndTime: editedRule.endTime || updated.plannedEndTime,
              startTime: editedRule.startTime || updated.startTime,
              endTime: editedRule.endTime || updated.endTime,
              room: editedRule.room ?? updated.room,
              professor: editedRule.professor ?? updated.professor,
              attendanceUnits: Number(editedRule.attendanceUnits) || updated.attendanceUnits,
              classType: editedRule.classType || updated.classType,
            };
          }
          if (
            updated.status === 'pending' &&
            newEvents.some((ev) => eventCoversClass(ev, cursor, updated.plannedStartTime, updated.plannedEndTime))
          ) {
            updated = { ...updated, status: 'cancelled', lock: 'cancelled_by_cause' };
          }
          return updated;
        });

        const existingRids = new Set(list.map((o) => refId(o.recurringRuleId || o.ruleId)).filter(Boolean));
        for (const r of rules) {
          const rid = idOf(r);
          if (!rid || existingRids.has(rid)) continue;
          if (!String(rid).startsWith('temp:')) continue;
          const sid = refId(r.subjectId);
          const subj = subjectById.get(sid);
          if (subj && subj.isActive === false) continue;
          if (ruleMatchesDate(r, cursor)) {
            list.push(buildPredictedOcc(r, cursor, subjectById, events));
          }
        }
      }
    } else {
      // Predict full day directly from cached + offline rules & events
      list = [];
      for (const r of rules) {
        const sid = refId(r.subjectId);
        const subj = subjectById.get(sid);
        if (subj && subj.isActive === false) continue;
        if (ruleMatchesDate(r, cursor)) {
          list.push(buildPredictedOcc(r, cursor, subjectById, events));
        }
      }
    }

    list = applyMarksToDayList(list, markItems, cursor);
    list.sort((a, b) => String(a.plannedStartTime || a.startTime).localeCompare(String(b.plannedStartTime || b.startTime)));
    projectedDays[cursor] = list;
    cursor = addDays(cursor, 1);
  }

  // Remaining classes from today -> semester endDate
  const remainingBySubject = {};
  let remainingTotal = 0;
  for (const [d, dayClasses] of Object.entries(projectedDays)) {
    if (d < today) continue;
    if (!isWithinSetupDates(d, setup)) continue;
    for (const c of dayClasses) {
      if (c.status && c.status !== 'pending') continue;
      if (c.lock === 'cancelled_by_cause' || c.lock === 'official_cancellation' || c.lock === 'not_counted') continue;
      const sid = refId(c.subjectId);
      if (!sid) continue;
      const subj = subjectById.get(sid);
      if (subj && subj.isActive === false) continue;
      const units = Number(c.attendanceUnits) || 1;
      remainingBySubject[sid] = (remainingBySubject[sid] || 0) + units;
      remainingTotal += units;
    }
  }

  // Re-project attendance overview with offline subject creates, extra adjustments, and queued marks
  let overview = base.overview ? JSON.parse(JSON.stringify(base.overview)) : null;
  if (overview || subjects.length) {
    if (!overview) {
      overview = {
        asOf: today,
        includesArchived: false,
        overall: { attendedUnits: 0, heldUnits: 0, percentage: null, target: setup?.targetPercentage ?? 75, subjectsCounted: 0 },
        subjects: [],
      };
    }
    const baseTarget = Number(setup?.targetPercentage ?? overview.overall?.target ?? 75);
    const existingRows = new Map(
      (overview.subjects || []).map((row) => [idOf(row.subject || row.subjectId || row), row])
    );

    // Ensure every local/new subject has a row
    const nextRows = subjects.map((s) => {
      const sid = idOf(s);
      const existing = existingRows.get(sid);
      const rowTarget = s.targetPercentage != null ? Number(s.targetPercentage) : baseTarget;
      const extraAdj = extras.find((x) => refId(x.subjectId) === sid) || null;

      let attended = Number(existing?.attended ?? existing?.attendedUnits ?? 0);
      let held = Number(existing?.held ?? existing?.heldUnits ?? 0);

      // Replace extra contribution if extra adjustment was changed offline
      const hadPendingExtra = setupItems.some(
        (it) => (it.kind === 'extra_set' || it.kind === 'extra_match' || it.kind === 'extra_delete') && String(it.payload?.subjectId) === sid
      );
      if (hadPendingExtra) {
        const oldExtraAtt = Number(existing?.extra?.attendedCount ?? 0);
        const oldExtraTotal = Number(existing?.extra?.totalCount ?? 0);
        const nextExtraAtt = Number(extraAdj?.attendedCount ?? 0);
        const nextExtraTotal = Number(extraAdj?.totalCount ?? 0);
        attended = Math.max(0, attended - oldExtraAtt + nextExtraAtt);
        held = Math.max(0, held - oldExtraTotal + nextExtraTotal);
      }

      // Apply mark deltas for this subject
      for (const m of markItems) {
        if (m.subjectId !== sid) continue;
        const delta = statusDelta(m.prevStatus, m.status, m.attendanceUnits);
        attended = Math.max(0, attended + delta.dAtt);
        held = Math.max(0, held + delta.dHeld);
      }

      const upcomingUnits = remainingBySubject[sid] ?? Number(existing?.left ?? existing?.upcomingUnits ?? existing?.projection?.upcomingUnits ?? 0);
      const pct = held > 0 ? round1(pctOf(attended, held)) : null;

      return {
        ...(existing || {}),
        subject: {
          ...(existing?.subject || {}),
          id: sid,
          _id: sid,
          name: s.name,
          code: s.code ?? null,
          color: s.color ?? null,
          isActive: s.isActive !== false,
        },
        target: rowTarget,
        targetSource: s.targetPercentage != null ? 'subject' : 'setup',
        attended,
        attendedUnits: attended,
        held,
        heldUnits: held,
        percentage: pct,
        left: upcomingUnits,
        upcomingUnits,
        extra: extraAdj
          ? {
              totalCount: Number(extraAdj.totalCount) || 0,
              attendedCount: Number(extraAdj.attendedCount) || 0,
              missedCount: Number(extraAdj.missedCount) || 0,
              unrecordedCount:
                (Number(extraAdj.totalCount) || 0) -
                (Number(extraAdj.attendedCount) || 0) -
                (Number(extraAdj.missedCount) || 0),
            }
          : hadPendingExtra
            ? null
            : existing?.extra ?? null,
      };
    });

    const activeRows = nextRows.filter((r) => r.subject?.isActive !== false);
    const totalAtt = activeRows.reduce((sum, r) => sum + (Number(r.attendedUnits) || 0), 0);
    const totalHeld = activeRows.reduce((sum, r) => sum + (Number(r.heldUnits) || 0), 0);
    const overallPct = totalHeld > 0 ? round1(pctOf(totalAtt, totalHeld)) : null;

    overview = {
      ...overview,
      subjects: nextRows,
      overall: {
        ...(overview.overall || {}),
        attended: totalAtt,
        attendedUnits: totalAtt,
        held: totalHeld,
        heldUnits: totalHeld,
        percentage: overallPct,
        target: baseTarget,
        subjectsCounted: activeRows.length,
        upcomingUnits: remainingTotal,
      },
    };
  }

  return {
    setup,
    subjects,
    rules,
    events,
    extras,
    daysByDate: projectedDays,
    remaining: { bySubject: remainingBySubject, total: remainingTotal },
    overview,
    cached: {
      setup: Boolean(base.setup),
      subjects: Array.isArray(base.subjects),
      rules: Array.isArray(base.rules),
      events: Array.isArray(base.events),
      extras: Array.isArray(base.extras),
      overview: Boolean(base.overview),
      days: Boolean(base.daysByDate && Object.keys(base.daysByDate).length),
    },
  };
};

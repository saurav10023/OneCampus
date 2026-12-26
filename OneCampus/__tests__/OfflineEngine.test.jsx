/* eslint-env jest */
import AsyncStorage from '@react-native-async-storage/async-storage';
import API, { clearSession } from '@/api/axios';
import { eventsApi, rulesApi, subjectsApi } from '@/api/endpoints';
import { clearAppCache, setCacheScope } from '@/lib/appCache';
import {
  getBaseSnapshot,
  hydrateBaseSnapshot,
  projectSetupState,
  updateBaseSnapshot,
} from '@/lib/offlineEngine';
import {
  clearOfflineQueue,
  enqueueOfflineMark,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOutboxItems,
  hasPendingOfflineChanges,
  hydrateOfflineQueue,
  markNetworkOffline,
  markNetworkOnline,
  probeNetworkStatus,
  resolveSyncConflict,
  useNetworkOffline,
  useOnReconnect,
  useSyncConflicts,
} from '@/lib/offlineQueue';
import { normOcc } from '@/api/home';
import { buildWeeklyFromRules } from '@/pages/Timetable';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';

afterEach(async () => {
  await AsyncStorage.clear();
  clearSession();
  clearOfflineQueue();
  clearAppCache();
  jest.restoreAllMocks();
});

test('projectSetupState predicts full semester classes, applies offline holiday + subject/rule + mark, and updates overview & remaining', () => {
  const setupId = 'setup-1';
  const baseSnap = {
    setup: {
      _id: setupId,
      name: 'Sem 6',
      status: 'active',
      startDate: '2026-09-07', // Monday
      endDate: '2026-09-18',   // Friday of week 2 (2 Mondays: 2026-09-07, 2026-09-14)
      targetPercentage: 75,
      timezone: 'Asia/Kolkata',
    },
    subjects: [
      { _id: 'sub-math', name: 'Maths', code: 'MA101', targetPercentage: 75, isActive: true },
    ],
    rules: [
      {
        _id: 'rule-math-mon',
        subjectId: 'sub-math',
        kind: 'weekly',
        weekday: 1, // Monday
        startTime: '09:00',
        endTime: '10:00',
        attendanceUnits: 1,
        isActive: true,
      },
    ],
    events: [],
    extras: [],
    overview: {
      overall: { heldUnits: 4, attendedUnits: 3, percentage: 75 },
      subjects: [
        { subjectId: 'sub-math', subjectName: 'Maths', heldUnits: 4, attendedUnits: 3, percentage: 75, isActive: true },
      ],
    },
    occurrencesByDate: {},
  };

  const outbox = [
    {
      id: 'm1',
      kind: 'subject_create',
      setupId,
      tempId: 'temp:subj:phy',
      payload: { name: 'Physics', code: 'PH102', targetPercentage: 80 },
      queuedAt: 1000,
    },
    {
      id: 'm2',
      kind: 'rule_create',
      setupId,
      tempId: 'temp:rule:phy',
      payload: {
        subjectId: 'temp:subj:phy',
        kind: 'weekly',
        weekday: 3, // Wednesday (2026-09-09, 2026-09-16)
        startTime: '11:00',
        endTime: '12:00',
        attendanceUnits: 1,
      },
      queuedAt: 1001,
    },
    {
      id: 'm3',
      kind: 'event_create',
      setupId,
      tempId: 'temp:event:hol',
      payload: {
        title: 'Founders Day',
        type: 'holiday',
        startDate: '2026-09-14',
        endDate: '2026-09-14',
        affectsClasses: true,
      },
      queuedAt: 1002,
    },
    {
      id: `${setupId}:pred:rule-math-mon:2026-09-07`,
      kind: 'mark',
      setupId,
      occurrenceId: 'pred:rule-math-mon:2026-09-07',
      ruleId: 'rule-math-mon',
      subjectId: 'sub-math',
      date: '2026-09-07',
      status: 'present',
      prevStatus: 'pending',
      attendanceUnits: 1,
      queuedAt: 1003,
    },
  ];

  // Anchor today before semester start so Sept 9 and Sept 16 are future countable units
  const projected = projectSetupState(setupId, baseSnap, outbox, {
    todayKey: '2026-09-07',
    rangeStart: '2026-09-07',
    rangeEnd: '2026-09-18',
  });

  // Subjects include temp created Physics
  expect(projected.subjects.some((s) => s._id === 'temp:subj:phy' && s.name === 'Physics')).toBe(true);

  // 2026-09-07 has Maths marked present with real name and code on both subject and occurrence
  const mon1 = projected.daysByDate['2026-09-07'] || [];
  expect(mon1).toHaveLength(1);
  expect(mon1[0].status).toBe('present');
  expect(mon1[0].subject?.name).toBe('Maths');
  expect(mon1[0].subject?.code).toBe('MA101');
  expect(normOcc(mon1[0]).name).toBe('Maths');
  expect(normOcc(mon1[0]).code).toBe('MA101');

  // 2026-09-14 Maths is cancelled by offline Founders Day holiday
  const mon2 = projected.daysByDate['2026-09-14'] || [];
  expect(mon2).toHaveLength(1);
  expect(mon2[0].status).toBe('cancelled');

  // 2026-09-09 and 2026-09-16 have predicted Physics classes from temp rule with real name/code
  expect((projected.daysByDate['2026-09-09'] || []).length).toBe(1);
  expect((projected.daysByDate['2026-09-16'] || []).length).toBe(1);
  const phyOcc = projected.daysByDate['2026-09-09'][0];
  expect(phyOcc.subjectId._id).toBe('temp:subj:phy');
  expect(phyOcc.subject?.name).toBe('Physics');
  expect(phyOcc.subject?.code).toBe('PH102');
  expect(normOcc(phyOcc).name).toBe('Physics');
  expect(normOcc(phyOcc).code).toBe('PH102');

  // Overview updated with the attended Maths unit (4+1 = 5 held, 3+1 = 4 attended -> 80%)
  expect(projected.overview.overall.heldUnits).toBe(5);
  expect(projected.overview.overall.attendedUnits).toBe(4);
  expect(projected.overview.overall.percentage).toBe(80);

  // Remaining future classes after 2026-09-07 exclude cancelled 2026-09-14 Maths and include 2 future Physics classes
  expect(projected.remaining.total).toBe(2);
  expect(projected.remaining.bySubject['temp:subj:phy']).toBe(2);
});

test('Offline outbox persists across logout (preserveOfflineData) and replays temp IDs & predicted marks in order on login', async () => {
  const setupId = 'setup-sync';
  setCacheScope('user-alpha');
  updateBaseSnapshot(setupId, {
    setup: { _id: setupId, name: 'Sem 4', status: 'active', startDate: '2026-09-01', endDate: '2026-12-20' },
  });

  enqueueOfflineMutation({
    kind: 'subject_create',
    setupId,
    tempId: 'temp:subj:os',
    payload: { name: 'Operating Systems', code: 'CS301' },
  });
  enqueueOfflineMutation({
    kind: 'rule_create',
    setupId,
    tempId: 'temp:rule:os',
    payload: {
      subjectId: 'temp:subj:os',
      kind: 'weekly',
      dayOfWeek: 2,
      startTime: '10:00',
      endTime: '11:00',
    },
  });
  enqueueOfflineMark({
    setupId,
    occurrenceId: 'pred:temp:rule:os:2026-09-08',
    ruleId: 'temp:rule:os',
    subjectId: 'temp:subj:os',
    date: '2026-09-08',
    status: 'present',
    startTime: '10:00',
  });

  expect(hasPendingOfflineChanges('user-alpha')).toBe(true);

  // Wait for AsyncStorage writes to settle
  await Promise.resolve();

  // Logout keeping offline data saved under user-alpha
  clearSession({ preserveOfflineData: true });
  setCacheScope('anon');
  expect(hasPendingOfflineChanges()).toBe(false);

  // Different user does NOT see user-alpha's pending queue
  setCacheScope('user-beta');
  await hydrateOfflineQueue('user-beta');
  expect(getOutboxItems()).toHaveLength(0);

  // Log back in as user-alpha after cold restart
  setCacheScope('user-alpha');
  await hydrateOfflineQueue('user-alpha');
  const hydratedBase = await hydrateBaseSnapshot(setupId);
  expect(hydratedBase?.setup?.name).toBe('Sem 4');
  expect(getBaseSnapshot(setupId)?.setup?.name).toBe('Sem 4');
  expect(getOutboxItems()).toHaveLength(3);

  const calls = [];
  jest.spyOn(API, 'post').mockImplementation(async (url, body) => {
    calls.push({ m: 'POST', url, body });
    if (url.endsWith('/subjects')) {
      return { data: { data: { subject: { _id: 'real-subj-os' } } } };
    }
    if (url.endsWith('/rules')) {
      return { data: { data: { rule: { _id: 'real-rule-os' } } } };
    }
    return { data: { data: {} } };
  });
  jest.spyOn(API, 'get').mockImplementation(async (url) => {
    calls.push({ m: 'GET', url });
    if (url.includes('/occurrences')) {
      return {
        data: {
          data: {
            occurrences: [
              { _id: 'real-occ-sep8', ruleId: 'real-rule-os', dateKey: '2026-09-08', startTime: '10:00' },
            ],
          },
        },
      };
    }
    return { data: { data: {} } };
  });
  jest.spyOn(API, 'patch').mockImplementation(async (url, body) => {
    calls.push({ m: 'PATCH', url, body });
    return { data: { data: {} } };
  });

  const res = await flushOfflineQueue();
  expect(res).toEqual({ flushed: 3, remaining: 0 });
  expect(getOutboxItems()).toHaveLength(0);

  // Verify temp:subj:os -> real-subj-os, temp:rule:os -> real-rule-os -> real-occ-sep8
  const ruleCall = calls.find((c) => c.m === 'POST' && c.url.endsWith('/rules'));
  expect(ruleCall.body.subjectId).toBe('real-subj-os');

  const markCall = calls.find((c) => c.m === 'PATCH' && c.url.includes('/occurrences/real-occ-sep8/status'));
  expect(markCall).toBeTruthy();
  expect(markCall.body.status).toBe('present');

  // Explicit discard clears preserved queue
  enqueueOfflineMark({ setupId, occurrenceId: 'occ-1', status: 'present' });
  expect(hasPendingOfflineChanges('user-alpha')).toBe(true);
  clearSession({ preserveOfflineData: false, userId: 'user-alpha' });
  expect(hasPendingOfflineChanges('user-alpha')).toBe(false);
});

test('CR cancellation conflict (409) records conflict for review and allows 1-tap override', async () => {
  const setupId = 'setup-cr';
  setCacheScope('user-cr');

  enqueueOfflineMark({
    setupId,
    occurrenceId: 'occ-cancelled-by-cr',
    className: 'DBMS Lab',
    date: '2026-09-10',
    status: 'present',
  });

  jest.spyOn(API, 'patch').mockImplementation(async (_url, body) => {
    if (!body?.overrideCancellation) {
      const err = new Error('Class was cancelled by CR');
      err.response = { status: 409, data: { message: 'Class was cancelled by CR' } };
      throw err;
    }
    return { data: { data: { ok: true } } };
  });

  let conflictState = { conflicts: [] };
  const Harness = () => {
    conflictState = useSyncConflicts();
    return null;
  };
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(<Harness />);
  });

  let res;
  await act(async () => {
    res = await flushOfflineQueue();
  });
  expect(res.remaining).toBe(0);

  expect(conflictState.conflicts).toHaveLength(1);
  expect(conflictState.conflicts[0].canOverride).toBe(true);
  expect(conflictState.conflicts[0].title).toBe('DBMS Lab');

  let resolved;
  await act(async () => {
    resolved = await resolveSyncConflict(conflictState.conflicts[0].id, 'override');
  });
  expect(resolved.ok).toBe(true);
  expect(conflictState.conflicts).toHaveLength(0);

  await act(async () => {
    tree.unmount();
  });
});

test('Predicted future classes retain real subject name and code from overview or rule metadata even if subjects list is empty', () => {
  const setupId = 'setup-fallback-meta';
  const projected = projectSetupState(
    setupId,
    {
      setup: { _id: setupId, name: 'Sem 7', startDate: '2026-09-07', endDate: '2026-09-14', timezone: 'Asia/Kolkata' },
      subjects: [],
      rules: [
        {
          _id: 'rule-algo',
          subjectId: 'sub-algo',
          weekday: 1,
          startTime: '09:00',
          endTime: '10:00',
          isActive: true,
        },
        {
          _id: 'rule-net',
          subject: { id: 'sub-net', name: 'Computer Networks', code: 'CS405', color: '#0EA5E9' },
          weekday: 2,
          startTime: '10:00',
          endTime: '11:00',
          isActive: true,
        },
      ],
      overview: {
        subjects: [
          { subject: { id: 'sub-algo', name: 'Algorithms', code: 'CS401', color: '#10B981' }, heldUnits: 2, attendedUnits: 2 },
        ],
      },
    },
    [],
    { todayKey: '2026-09-07', from: '2026-09-07', to: '2026-09-10' }
  );

  const monOcc = (projected.daysByDate['2026-09-07'] || [])[0];
  const tueOcc = (projected.daysByDate['2026-09-08'] || [])[0];

  expect(monOcc?.subject?.name).toBe('Algorithms');
  expect(monOcc?.subject?.code).toBe('CS401');
  expect(normOcc(monOcc).name).toBe('Algorithms');
  expect(normOcc(monOcc).code).toBe('CS401');

  expect(tueOcc?.subject?.name).toBe('Computer Networks');
  expect(tueOcc?.subject?.code).toBe('CS405');
  expect(normOcc(tueOcc).name).toBe('Computer Networks');
  expect(normOcc(tueOcc).code).toBe('CS405');
});

test('Uncached offline setup lists flag uncached state instead of masquerading as empty', async () => {
  const setupId = 'setup-uncached';
  setCacheScope('user-uncached');
  updateBaseSnapshot(setupId, { setup: { _id: setupId, name: 'Sem 8' } });

  const netErr = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
  jest.spyOn(API, 'get').mockRejectedValue(netErr);

  const subjRes = await subjectsApi.list(setupId, { limit: 100 });
  expect(subjRes.offline).toBe(true);
  expect(subjRes.uncached).toBe(true);
  expect(subjRes.subjects).toEqual([]);

  const rulesRes = await rulesApi.list(setupId);
  expect(rulesRes._offlineUncached).toBe(true);
  expect(rulesRes).toHaveLength(0);

  const eventsRes = await eventsApi.list(setupId);
  expect(eventsRes._offlineUncached).toBe(true);
  expect(eventsRes).toHaveLength(0);

  // Once a subject is cached as genuinely empty, uncached becomes false
  updateBaseSnapshot(setupId, { subjects: [] });
  const cachedEmptySubj = await subjectsApi.list(setupId, { limit: 100 });
  expect(cachedEmptySubj.offline).toBe(true);
  expect(cachedEmptySubj.uncached).toBe(false);
});

test('buildWeeklyFromRules renders colorful WeeklyGrid days consistently for future-semester classes', () => {
  const futureSetup = {
    _id: 'setup-future',
    name: 'Spring Future',
    startDate: '2028-02-07', // Monday
    endDate: '2028-05-20',
    timezone: 'Asia/Kolkata',
  };
  const subjects = [
    { _id: 's1', name: 'Linear Algebra', code: 'MA201', color: '#EC4899', isActive: true },
  ];
  const rules = [
    {
      _id: 'r1',
      subjectId: 's1',
      weekday: 1, // Monday
      startTime: '09:00',
      endTime: '10:00',
      room: 'LH-2',
      isActive: true,
    },
    {
      _id: 'r2',
      subjectId: 's1',
      weekday: 4, // Thursday
      startTime: '14:00',
      endTime: '15:00',
      isActive: true,
    },
  ];

  const days = buildWeeklyFromRules(rules, subjects, futureSetup);
  expect(days).toHaveLength(2);
  expect(days[0].date).toBe('2028-02-07');
  expect(days[0].isToday).toBe(false);
  expect(days[0].classes[0].subject.name).toBe('Linear Algebra');
  expect(days[0].classes[0].subject.code).toBe('MA201');
  expect(days[0].classes[0].subject.color).toBe('#EC4899');
  expect(days[0].classes[0].room).toBe('LH-2');
  expect(days[1].date).toBe('2028-02-10');
});

test('probeNetworkStatus auto-detects online recovery, clears offline state, triggers useOnReconnect, and flushes queued marks', async () => {
  const setupId = 'setup-probe';
  setCacheScope('user-probe');
  markNetworkOnline();

  let offlineVal = false;
  let reconnectCalls = 0;
  const Harness = () => {
    offlineVal = useNetworkOffline();
    useOnReconnect(() => {
      reconnectCalls += 1;
    });
    return null;
  };

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(<Harness />);
  });
  expect(offlineVal).toBe(false);

  // Transition offline and queue a mark
  await act(async () => {
    markNetworkOffline();
  });
  expect(offlineVal).toBe(true);
  enqueueOfflineMark({ setupId, occurrenceId: 'occ-probe', status: 'present' });

  // Probe while server still unreachable -> stays offline
  const getSpy = jest.spyOn(API, 'get').mockRejectedValueOnce(new Error('Network Error'));
  await act(async () => {
    const ok = await probeNetworkStatus();
    expect(ok).toBe(false);
  });
  expect(offlineVal).toBe(true);
  expect(reconnectCalls).toBe(0);

  // Server comes back -> /health succeeds -> auto-detects online, triggers useOnReconnect, and flushes queue
  getSpy.mockResolvedValueOnce({ data: { ok: true } });
  const patchSpy = jest.spyOn(API, 'patch').mockResolvedValue({ data: { data: {} } });

  await act(async () => {
    const ok = await probeNetworkStatus();
    expect(ok).toBe(true);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(offlineVal).toBe(false);
  expect(reconnectCalls).toBe(1);
  expect(patchSpy).toHaveBeenCalledWith(
    `/api/v1/setup/${setupId}/occurrences/occ-probe/status`,
    { status: 'present', overrideCancellation: false }
  );
  expect(getOutboxItems(setupId)).toHaveLength(0);

  await act(async () => {
    tree.unmount();
  });
  markNetworkOnline();
});

import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { errMsg, occurrencesApi } from '@/api/endpoints';
import { dedupeInflight, getCached, getFreshCached, hydratePersistedValue, setCached } from '@/lib/appCache';
import { getBaseSnapshot, hydrateBaseSnapshot, projectSetupState } from '@/lib/offlineEngine';
import { useNetworkOffline, useOfflineQueue } from '@/lib/offlineQueue';
import { todayInZone } from '@/lib/dates';

const DAY = 86400000;
const REMAINING_TTL_MS = 60000;
const iso = (d) => d.toISOString().slice(0, 10);

const listOf = (res) => {
  if (Array.isArray(res)) return res;
  for (const x of [res, res?.data, res?.data?.data]) {
    if (Array.isArray(x?.occurrences)) return x.occurrences;
  }
  return [];
};

const subjectIdOf = (o) => {
  const s = o?.subject;
  const id = (s && typeof s === 'object' ? s.id ?? s._id : s) ?? o?.subjectId;
  return id == null ? null : String(typeof id === 'object' ? id._id ?? id.id : id);
};

/** Derives remaining upcoming units directly from backend attendance subjects when `projection.upcomingUnits` (`left`) is present. */
export const deriveRemainingFromSubjects = (subjects) => {
  if (!Array.isArray(subjects) || subjects.length === 0) return null;
  const bySubject = {};
  let total = 0;
  let hasUpcoming = false;
  for (const s of subjects) {
    const left = s?.left ?? s?.upcomingUnits ?? s?.projection?.upcomingUnits;
    if (left == null || left === '' || !Number.isFinite(Number(left))) continue;
    hasUpcoming = true;
    const units = Number(left);
    const sid = s?.id ?? s?._id ?? (typeof s?.subject === 'object' ? s.subject.id ?? s.subject._id : s?.subject);
    if (sid != null) bySubject[String(sid)] = units;
    total += units;
  }
  return hasUpcoming ? { bySubject, total } : null;
};

const cacheKeyFor = (setup, today) => {
  if (!setup?._id || !setup?.startDate || !setup?.endDate) return null;
  const startDateObj = new Date(setup.startDate);
  const endDateObj = new Date(setup.endDate);
  if (Number.isNaN(startDateObj.getTime()) || Number.isNaN(endDateObj.getTime())) return null;
  const curToday = today || todayInZone(setup.timezone);
  const start = iso(startDateObj);
  const end = iso(endDateObj);
  const from = curToday > start ? curToday : start;
  return { key: `setup:${setup._id}:remaining:${from}:${end}`, from, end };
};

export const useRemainingClasses = (setup, { subjects = null, enabled = true } = {}) => {
  const setupId = setup?._id;
  const startDate = setup?.startDate;
  const endDate = setup?.endDate;
  const timezone = setup?.timezone;

  const [today, setToday] = useState(() => todayInZone(timezone));

  useEffect(() => {
    const syncToday = () => {
      const next = todayInZone(timezone);
      setToday((prev) => (prev === next ? prev : next));
    };
    syncToday();
    const timer = setInterval(syncToday, 60000);
    if (typeof timer.unref === 'function') timer.unref();
    const sub = AppState?.addEventListener?.('change', (state) => {
      if (state === 'active') syncToday();
    });
    return () => {
      clearInterval(timer);
      sub?.remove?.();
    };
  }, [timezone]);

  const derived = useMemo(() => deriveRemainingFromSubjects(subjects), [subjects]);

  const info = useMemo(
    () => cacheKeyFor({ _id: setupId, startDate, endDate, timezone }, today),
    [setupId, startDate, endDate, timezone, today]
  );

  const queue = useOfflineQueue(setupId);
  const netOffline = useNetworkOffline();

  const offlineProjected = useMemo(() => {
    if (derived || !enabled || !info || (!queue.items.length && !netOffline)) return null;
    const base = getBaseSnapshot(setupId);
    if (!base) return null;
    const proj = projectSetupState(setupId, base, queue.items, { from: info.from, to: info.end });
    return proj?.remaining || null;
  }, [derived, enabled, info, queue.items, netOffline, setupId]);

  const freshCached = useMemo(
    () => (!derived && !offlineProjected && enabled && info ? getFreshCached(info.key, REMAINING_TTL_MS) : null),
    [derived, offlineProjected, enabled, info]
  );
  const persistedFallback = useMemo(() => {
    if (derived || offlineProjected || !enabled || !setupId) return null;
    const snap = getCached(`setup:${setupId}:remaining`)?.value;
    if (!snap || snap.date !== today) return null;
    return snap;
  }, [derived, offlineProjected, enabled, setupId, today]);

  const [state, setState] = useState(() => {
    const initial = offlineProjected || freshCached || persistedFallback;
    if (initial) return { status: 'ready', bySubject: initial.bySubject, total: initial.total, message: '' };
    return { status: 'loading', bySubject: {}, total: 0, message: '' };
  });

  useEffect(() => {
    if (!derived && !offlineProjected && enabled && info && (queue.items.length || netOffline)) {
      let alive = true;
      hydrateBaseSnapshot(setupId).then((base) => {
        if (!alive || !base) return;
        const proj = projectSetupState(setupId, base, queue.items, { from: info.from, to: info.end });
        if (proj?.remaining) {
          setState({ status: 'ready', bySubject: proj.remaining.bySubject, total: proj.remaining.total, message: '' });
        }
      });
      return () => {
        alive = false;
      };
    }
    return undefined;
  }, [derived, offlineProjected, enabled, info, queue.items, netOffline, setupId]);

  useEffect(() => {
    if (derived || !enabled || !setupId || freshCached || persistedFallback) return undefined;
    let alive = true;
    hydratePersistedValue(`setup:${setupId}:remaining`).then((snap) => {
      if (alive && snap && snap.date === today) {
        setState((prev) =>
          prev.status === 'ready' ? prev : { status: 'ready', bySubject: snap.bySubject, total: snap.total, message: '' }
        );
      }
    });
    return () => {
      alive = false;
    };
  }, [derived, enabled, setupId, freshCached, persistedFallback, today]);

  useEffect(() => {
    if (derived || !enabled) return undefined;

    if (!info) {
      setState({ status: 'ready', bySubject: {}, total: 0, message: '' });
      return undefined;
    }

    if (freshCached) return undefined;

    let dead = false;
    setState((s) => (s.status === 'ready' ? s : { ...s, status: 'loading' }));

    (async () => {
      try {
        const result = await dedupeInflight(`${info.key}:req`, async () => {
          const bySubject = {};
          let total = 0;

          if (info.from <= info.end) {
            const chunks = [];
            let cursor = new Date(`${info.from}T00:00:00Z`);
            const last = new Date(`${info.end}T00:00:00Z`);
            while (cursor <= last) {
              const chunkEnd = new Date(Math.min(cursor.getTime() + 89 * DAY, last.getTime()));
              chunks.push({ from: iso(cursor), to: iso(chunkEnd) });
              cursor = new Date(chunkEnd.getTime() + DAY);
            }
            const responses = await Promise.all(chunks.map((c) => occurrencesApi.range(setupId, c)));
            for (const res of responses) {
              for (const o of listOf(res)) {
                if (o.status !== 'pending') continue;
                const units = Number(o.attendanceUnits) || 1;
                total += units;
                const id = subjectIdOf(o);
                if (id) bySubject[id] = (bySubject[id] || 0) + units;
              }
            }
          }
          const value = { bySubject, total };
          setCached(info.key, value);
          if (setupId) setCached(`setup:${setupId}:remaining`, { date: today, ...value }, { persist: true });
          return value;
        });

        if (!dead) setState({ status: 'ready', bySubject: result.bySubject, total: result.total, message: '' });
      } catch (e) {
        console.error('Could not load remaining classes', e);
        if (!dead) setState({ status: 'error', bySubject: {}, total: 0, message: errMsg(e, 'Request failed') });
      }
    })();

    return () => {
      dead = true;
    };
  }, [derived, enabled, info, freshCached, setupId, today]);

  return useMemo(() => {
    if (derived) return { status: 'ready', bySubject: derived.bySubject, total: derived.total, message: '' };
    if (freshCached) return { status: 'ready', bySubject: freshCached.bySubject, total: freshCached.total, message: '' };
    return state;
  }, [derived, freshCached, state]);
};

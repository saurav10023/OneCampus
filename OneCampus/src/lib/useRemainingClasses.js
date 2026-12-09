import { useEffect, useState } from 'react';
import { errMsg, occurrencesApi } from '@/api/endpoints';

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);

const todayIn = (tz) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Kolkata' }).format(new Date());
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
};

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

export const useRemainingClasses = (setup) => {
  const [state, setState] = useState({ status: 'loading', bySubject: {}, total: 0, message: '' });

  useEffect(() => {
    if (!setup?._id || !setup?.startDate || !setup?.endDate) {
      setState({ status: 'ready', bySubject: {}, total: 0, message: '' });
      return;
    }

    const startDateObj = new Date(setup.startDate);
    const endDateObj = new Date(setup.endDate);
    if (Number.isNaN(startDateObj.getTime()) || Number.isNaN(endDateObj.getTime())) {
      setState({ status: 'ready', bySubject: {}, total: 0, message: '' });
      return;
    }

    let dead = false;
    setState((s) => ({ ...s, status: 'loading' }));

    (async () => {
      try {
        const today = todayIn(setup.timezone);
        const start = iso(startDateObj);
        const end = iso(endDateObj);
        const from = today > start ? today : start;
        const bySubject = {};
        let total = 0;

        if (from <= end) {
          let cursor = new Date(`${from}T00:00:00Z`);
          const last = new Date(`${end}T00:00:00Z`);
          while (cursor <= last) {
            const chunkEnd = new Date(Math.min(cursor.getTime() + 89 * DAY, last.getTime()));
            const res = await occurrencesApi.range(setup._id, { from: iso(cursor), to: iso(chunkEnd) });
            for (const o of listOf(res)) {
              if (o.status !== 'pending') continue;
              const units = Number(o.attendanceUnits) || 1;
              total += units;
              const id = subjectIdOf(o);
              if (id) bySubject[id] = (bySubject[id] || 0) + units;
            }
            cursor = new Date(chunkEnd.getTime() + DAY);
          }
        }
        if (!dead) setState({ status: 'ready', bySubject, total, message: '' });
      } catch (e) {
        console.error('Could not load remaining classes', e);
        if (!dead) setState({ status: 'error', bySubject: {}, total: 0, message: errMsg(e, 'Request failed') });
      }
    })();

    return () => {
      dead = true;
    };
  }, [setup._id, setup.startDate, setup.endDate, setup.timezone]);

  return state;
};

// Timetable & holiday parsing helpers for mobile.
// Keeps the exact parseTimetable and parseHolidays logic from the web frontend,
// and adapts ocr() for React Native using Gemini Vision (when an API key is provided)
// or pasted text fallback (since browser Tesseract/Canvas workers are not available in Hermes).

import { ENV } from '@/config/env';

let uid = 0;
const nid = () => `i${++uid}`;
const pad = (n) => String(n).padStart(2, '0');
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] || 10;
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cx = (w) => (w.x0 + w.x1) / 2;
const cy = (w) => (w.y0 + w.y1) / 2;
const clean = (s) => s.replace(/[|_[\]{}~=]+/g, ' ').replace(/\s+/g, ' ').trim();

const STOP = new Set(['of', 'and', 'the', 'to', 'in', 'for', 'a', 'an', 'on', 'with']);
const abbreviate = (name = '') => {
  const words = String(name).replace(/[^A-Za-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const sig = words.filter((w) => !STOP.has(w.toLowerCase()));
  const use = sig.length ? sig : words;
  if (!use.length) return '';
  if (use.length === 1) return use[0].slice(0, 4).toUpperCase();
  return use
    .map((w) => (/^(\d+|[IVX]+)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase()))
    .join('')
    .slice(0, 8);
};

const tidyTitle = (s) => {
  let t = clean(s).replace(/\b([A-Z]) ([a-z]{3,})/g, '$1$2');
  const toks = t.split(' ');
  while (toks.length > 1 && (toks[0].replace(/[^A-Za-z0-9]/g, '').length <= 2 || /^[a-z]{1,4}[.:,]?$/.test(toks[0]))) toks.shift();
  while (toks.length > 1 && toks[toks.length - 1].replace(/[^A-Za-z0-9]/g, '').length <= 1) toks.pop();
  return toks.join(' ');
};

// Optional Gemini Vision extraction when the user supplies a Gemini API key in mobile import or .env.
export async function extractFromImageWithGemini(asset, { mode, apiKey, semStart, semEnd, onProgress }) {
  const key = String(apiKey || ENV.GEMINI_API_KEY || '').trim();
  if (!key) {
    throw new Error('Enter a Gemini API key or paste your timetable/holiday text below to import on mobile.');
  }
  if (!ENV.GEMINI_API_URL) {
    throw new Error('GEMINI_API_URL is missing in .env.');
  }
  if (!asset?.base64) {
    throw new Error('Could not read base64 image data from the selected photo.');
  }
  onProgress?.(0.25);
  const prompt =
    mode === 'table'
      ? `Extract the college timetable from this image as strict JSON with keys:
{
  "subjects": [{ "name": string, "code": string, "credits": string }],
  "classes": [{ "subjectName": string, "weekday": 0..6 (0=Sun,1=Mon..6=Sat), "startTime": "HH:mm", "endTime": "HH:mm", "classType": "lecture"|"lab"|"tutorial", "room": string, "professor": string }]
}
Return ONLY valid JSON without markdown fences.`
      : `Extract all academic holidays from this image as strict JSON with key:
{
  "holidays": [{ "title": string, "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }]
}
Semester range hint: ${semStart || 'current'} to ${semEnd || 'current'}. Return ONLY valid JSON without markdown fences.`;

  const res = await fetch(
    `${ENV.GEMINI_API_URL}?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: asset.type || 'image/jpeg',
                  data: asset.base64,
                },
              },
            ],
          },
        ],
      }),
    }
  );
  onProgress?.(0.75);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || 'Image recognition request failed');
  }
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  onProgress?.(1);

  if (mode === 'table') {
    const subjects = (parsed.subjects || []).map((s) => ({
      id: nid(),
      name: String(s.name || '').trim().slice(0, 80),
      code: String(s.code || abbreviate(s.name)).trim().slice(0, 20),
      credits: s.credits != null ? String(s.credits) : '',
    }));
    const findSubId = (name) => {
      const k = norm(name);
      return subjects.find((s) => norm(s.name) === k || norm(s.code) === k)?.id || subjects[0]?.id || '';
    };
    const classes = (parsed.classes || [])
      .map((c) => ({
        id: nid(),
        subjectId: findSubId(c.subjectName),
        weekday: Number(c.weekday ?? 1),
        startTime: String(c.startTime || '09:00'),
        endTime: String(c.endTime || '10:00'),
        classType: ['lecture', 'lab', 'tutorial'].includes(c.classType) ? c.classType : 'lecture',
        room: String(c.room || ''),
        professor: String(c.professor || ''),
        on: true,
      }))
      .filter((c) => c.subjectId);
    return { subjects, classes, warning: classes.length ? '' : 'No classes were detected in this image.' };
  }

  const holidays = (parsed.holidays || []).map((h) => {
    const startDate = String(h.startDate || '').slice(0, 10);
    const endDate = String(h.endDate || startDate).slice(0, 10);
    const inside = (!semStart || startDate >= semStart) && (!semEnd || endDate <= semEnd);
    return {
      id: nid(),
      title: String(h.title || 'Holiday').slice(0, 100),
      startDate,
      endDate,
      on: inside,
    };
  });
  return { holidays };
}

/* ---------- timetable parser (pure JS) ---------- */

const DAY_RE = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?$/i;
const DAY_NUM = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 };
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const SKIP_CELL = /^(free|break|lunch|recess|nil|na|n\/a|[-–—_.\s]*)$/i;
const TIME = /(\d{1,2})[:.](\d{2})/g;

const to24 = (h, m) => {
  h = Number(h);
  if (h < 7) h += 12;
  return `${pad(h)}:${m}`;
};
const plusHour = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h >= 23 ? '23:59' : `${pad(h + 1)}:${pad(m)}`;
};

const fixCode = (t) => {
  const s = String(t).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (s.length !== 7) return null;
  const f = s.slice(0, 2) + s.slice(2).replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5');
  return /^[A-Z]{2}\d{5}$/.test(f) ? f : null;
};

const edgesOf = (cs, fallback) => {
  const gap0 = cs.length > 1 ? cs[1] - cs[0] : fallback;
  const gapN = cs.length > 1 ? cs[cs.length - 1] - cs[cs.length - 2] : fallback;
  const e = [cs[0] - gap0 / 2];
  for (let i = 1; i < cs.length; i++) e.push((cs[i - 1] + cs[i]) / 2);
  e.push(cs[cs.length - 1] + gapN / 2);
  return e;
};
const bandOf = (edges, v) => {
  for (let i = 0; i < edges.length - 1; i++) if (v >= edges[i] && v < edges[i + 1]) return i;
  return -1;
};

export function parseTimetable(rawWords) {
  const empty = (warning) => ({ subjects: [], classes: [], warning });
  if (!Array.isArray(rawWords) || !rawWords.length) return empty('No words extracted.');
  const th = median(rawWords.map((w) => w.y1 - w.y0));
  let words = rawWords;

  const findDays = () => words.filter((w) => w.t.length >= 3 && DAY_RE.test(w.t));
  let dayWords = findDays();
  if (dayWords.length < 2) return empty('Could not find the day names (Mon, Tue…) in the timetable image.');
  const spread = (f) => Math.max(...dayWords.map(f)) - Math.min(...dayWords.map(f));
  if (spread(cx) > spread(cy)) {
    words = words.map((w) => ({ ...w, x0: w.y0, x1: w.y1, y0: w.x0, y1: w.x1 }));
    dayWords = findDays();
  }

  const medX = median(dayWords.map(cx));
  const perDay = new Map();
  dayWords
    .filter((w) => Math.abs(cx(w) - medX) < th * 6)
    .forEach((w) => {
      const d = DAY_NUM[w.t.slice(0, 3).toLowerCase()];
      if (!perDay.has(d)) perDay.set(d, w);
    });
  const dayRows = [...perDay.entries()].map(([d, w]) => ({ d, w, y: cy(w) })).sort((a, b) => a.y - b.y);
  if (dayRows.length < 2) return empty('Could not read the day column clearly.');
  const pitch = median(dayRows.slice(1).map((r, i) => r.y - dayRows[i].y));

  const headTop = dayRows[0].y - pitch / 2;
  const ranged = [];
  const singles = [];
  let dash = false;
  words.forEach((w) => {
    if (cy(w) >= headTop) return;
    if (/^[-–—~]$/.test(w.t)) dash = true;
    const ms = [...w.t.matchAll(TIME)].filter((m) => +m[1] < 24 && +m[2] < 60);
    if (ms.length >= 2) ranged.push({ s: to24(ms[0][1], ms[0][2]), e: to24(ms[1][1], ms[1][2]), x: cx(w) });
    else if (ms.length === 1) singles.push({ s: to24(ms[0][1], ms[0][2]), x: cx(w) });
  });
  let cols = [];
  if (ranged.length >= 2) cols = ranged.sort((a, b) => a.x - b.x);
  else if (singles.length >= 2) {
    singles.sort((a, b) => a.x - b.x);
    if (dash && singles.length % 2 === 0) {
      for (let i = 0; i < singles.length; i += 2) cols.push({ s: singles[i].s, e: singles[i + 1].s, x: (singles[i].x + singles[i + 1].x) / 2 });
    } else {
      singles.forEach((t, i) => cols.push({ s: t.s, e: singles[i + 1]?.s || plusHour(t.s), x: t.x }));
    }
  }
  if (cols.length < 2) return empty('Could not find the time slots (like 09:00-09:50) in the timetable image.');
  const colEdges = edgesOf(cols.map((c) => c.x), th * 12);

  const ys = dayRows.map((r) => r.y);
  const n = ys.length;
  const plain = [ys[0] - pitch / 2, ...ys.slice(1).map((y, i) => (ys[i] + y) / 2), ys[n - 1] + pitch / 2];
  const rowOf = (y) => {
    if (y < plain[0] || y >= plain[n]) return -1;
    for (let i = 0; i < n; i++) if (y < plain[i + 1]) return i;
    return -1;
  };

  const dayWordSet = new Set(dayRows.map((r) => r.w));
  const rowWords = dayRows.map(() => []);
  const legendWords = [];
  words.forEach((w) => {
    if (dayWordSet.has(w)) return;
    if (!/[A-Za-z0-9]/.test(w.t)) return;
    if (cy(w) >= plain[n] - 2) return legendWords.push(w);
    if (cx(w) <= colEdges[0] || cx(w) >= colEdges[cols.length]) return;
    const r = rowOf(cy(w));
    if (r >= 0) rowWords[r].push(w);
  });

  const legend = new Map();
  const lines = [];
  legendWords
    .sort((a, b) => cy(a) - cy(b))
    .forEach((w) => {
      const L = lines.find((l) => Math.abs(l.y - cy(w)) < th * 0.7);
      if (L) L.ws.push(w);
      else lines.push({ y: cy(w), ws: [w] });
    });
  lines.forEach(({ ws }) => {
    const t = ws.sort((a, b) => a.x0 - b.x0).map((w) => w.t);
    for (let k = 0; k < t.length - 1; k++) if (/^[DM]$/.test(t[k]) && /^(r|rs|s)\.?$/.test(t[k + 1])) t.splice(k, 2, t[k] + t[k + 1]);
    const i = t.findIndex((x) => fixCode(x));
    if (i < 0) return;
    let j = i + 1;
    while (j < t.length && !/^[1-6]$/.test(t[j]) && !/^(dr|prof|mr|mrs|ms)\.?$/i.test(t[j])) j++;
    const rawTitle = clean(t.slice(i + 1, j).join(' ')).replace(/[\s/:-]+$/, '');
    const title = tidyTitle(rawTitle);
    const teacher = clean(t.slice(/^[1-6]$/.test(t[j] || '') ? j + 1 : j).join(' ')).slice(0, 80);
    const code = fixCode(t[i]);
    const credits = /^[1-6]$/.test(t[j] || '') ? t[j] : '';
    if (title && !legend.has(code)) legend.set(code, { title: title.slice(0, 80), teacher, credits, key: norm(rawTitle) });
  });

  const describe = (raw) => {
    let code = null;
    let text = raw
      .split(' ')
      .filter((t) => {
        const c = fixCode(t);
        if (c && !code) { code = c; return false; }
        return true;
      })
      .join(' ');
    let room = '';
    const rm = text.match(/[/-]\s*(\d{2,4}[A-Z]?|online)\s*$/i);
    if (rm) { room = rm[1]; text = text.slice(0, rm.index).trim(); }
    const label = text.replace(/\s+[A-Z]{1,5}(?:\+[A-Z]{1,5})*$/, '').trim();
    let entry = code ? legend.get(code) : null;
    let matched = false;
    if (!code) {
      const base = norm(label);
      if (base.length >= 3) {
        const hit = (b) => { for (const [c, e] of legend) if (e.key.includes(b) || norm(e.title).startsWith(b)) return [c, e]; return null; };
        const m = hit(base) || (base.length >= 5 ? hit(base.slice(0, base.length - 2)) : null);
        if (m) { code = m[0]; entry = m[1]; matched = true; }
      }
    }
    let short = '';
    const sm = text.match(/^([A-Za-z][A-Za-z0-9 -]{0,11}?)\s*\/\s*[A-Z][A-Z+ .&]*$/);
    if (code && sm) short = sm[1].trim();
    else if (matched && label.length <= 12) short = label;
    const lab = /\blab\b|\bpractical\b/i.test(text) || /\blab\b/i.test(entry?.title || '');
    const tut = /\btut(orial)?\b/i.test(text);
    return {
      code: code || '',
      name: (entry?.title || code || label || raw).slice(0, 80),
      professor: entry?.teacher || '',
      short,
      credits: entry?.credits || '',
      room,
      classType: lab ? 'lab' : tut ? 'tutorial' : 'lecture',
    };
  };

  const subjects = new Map();
  const classes = [];
  rowWords.forEach((ws, r) => {
    const parent = ws.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let a = 0; a < ws.length; a++)
      for (let b = a + 1; b < ws.length; b++) {
        const A = ws[a], B = ws[b];
        const gx = Math.max(0, Math.max(A.x0, B.x0) - Math.min(A.x1, B.x1));
        const gy = Math.max(0, Math.max(A.y0, B.y0) - Math.min(A.y1, B.y1));
        if (gx <= th * 0.9 && gy <= th * 1.3) parent[find(a)] = find(b);
      }
    const groups = new Map();
    ws.forEach((w, i) => {
      const k = find(i);
      (groups.get(k) || groups.set(k, []).get(k)).push(w);
    });

    groups.forEach((g) => {
      g.sort((a, b) => (Math.abs(cy(a) - cy(b)) > th * 0.5 ? cy(a) - cy(b) : a.x0 - b.x0));
      const text = clean(g.map((w) => w.t).join(' '));
      if (SKIP_CELL.test(text) || text.replace(/[^A-Za-z0-9]/g, '').length < 3) return;

      const x0 = Math.min(...g.map((w) => w.x0));
      const x1 = Math.max(...g.map((w) => w.x1));
      const covered = [];
      cols.forEach((_, c) => {
        const ov = Math.min(x1, colEdges[c + 1]) - Math.max(x0, colEdges[c]);
        if (ov > 0.35 * (colEdges[c + 1] - colEdges[c])) covered.push(c);
      });
      if (!covered.length) {
        const c = bandOf(colEdges, (x0 + x1) / 2);
        if (c < 0) return;
        covered.push(c);
      }
      const a = Math.min(...covered), b = Math.max(...covered);

      const info = describe(text);
      const key = info.code || norm(info.name);
      if (!key) return;
      if (!subjects.has(key)) {
        const short = info.short || (info.name === info.code ? info.code : abbreviate(info.name) || info.code);
        subjects.set(key, { id: nid(), name: info.name, code: short.slice(0, 20), credits: info.credits });
      }
      classes.push({
        id: nid(),
        subjectId: subjects.get(key).id,
        weekday: dayRows[r].d,
        startTime: cols[a].s,
        endTime: cols[b].e,
        classType: info.classType,
        room: info.room,
        professor: info.professor,
        on: true,
      });
    });
  });

  classes.sort((a, b) => ORDER.indexOf(a.weekday) - ORDER.indexOf(b.weekday) || a.startTime.localeCompare(b.startTime));
  const warn = [];
  if (!classes.length) warn.push('Found the grid but no class names in it. Try a sharper, straighter image.');
  else if (!legend.size) warn.push('Could not read the course list at the bottom, so subjects show course codes. Rename them below.');
  return { subjects: [...subjects.values()].slice(0, 40), classes, warning: warn.join(' ') };
}

/* ---------- holidays parser (pure JS) ---------- */

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b';
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const WD = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 };
const WD_SRC = '\\b(mon|tues?|wednes|thurs?|fri|satur|sun)(?:d(?:a(?:y)?)?)?\\b';
const D = '(\\d{1,2})(?:st|nd|rd|th)?';
const DASH = '\\s*(?:-|–|—|to)\\s*';
const Y = '[\\s,]*(\\d{4})?';
const RX = {
  R2: new RegExp(`${D}\\s*(${MONTH})\\.?${Y}${DASH}${D}\\s*(${MONTH})\\.?${Y}`, 'i'),
  R1: new RegExp(`${D}${DASH}${D}\\s*(${MONTH})\\.?${Y}`, 'i'),
  S1: new RegExp(`${D}[\\s-]*(${MONTH})\\.?${Y}`, 'i'),
  S2: new RegExp(`(${MONTH})\\.?\\s*${D}${Y}`, 'i'),
};

const tidyHoliday = (s) => {
  const toks = clean(s).split(' ').filter(Boolean);
  const bad = (t) => t.replace(/[^A-Za-z]/g, '').length < 2;
  while (toks.length > 1 && (bad(toks[toks.length - 1]) || /^[A-Za-z]{1,2}$/.test(toks[toks.length - 1]))) toks.pop();
  while (toks.length > 1 && bad(toks[0])) toks.shift();
  return toks.join(' ').replace(/^[^A-Za-z0-9]+|[\s\-–—:,.]+$/g, '');
};

export function parseHolidays(text, semStart, semEnd) {
  const y0 = Number((semStart || '').slice(0, 4)) || new Date().getFullYear();
  const y1 = Number((semEnd || '').slice(0, 4)) || y0;
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const valid = (y, m, d) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  };
  const pickYear = (m, d, wd) => {
    if (wd !== undefined) for (const y of [y0, y1, y0 - 1, y1 + 1]) if (valid(y, m, d) && new Date(Date.UTC(y, m - 1, d)).getUTCDay() === wd) return y;
    for (let y = y0; y <= y1; y++) if (valid(y, m, d) && iso(y, m, d) >= semStart && iso(y, m, d) <= semEnd) return y;
    return y0;
  };
  const mk = (d, m, y, wd) => {
    d = Number(d);
    m = typeof m === 'string' ? MON[m.slice(0, 3).toLowerCase()] : Number(m);
    y = y ? (String(y).length === 2 ? 2000 + Number(y) : Number(y)) : pickYear(m, d, wd);
    return valid(y, m, d) ? iso(y, m, d) : null;
  };
  const mkEnd = (start, d, m, y) => {
    let e = mk(d, m, y || start.slice(0, 4));
    if (e && e < start && !y) e = mk(d, m, Number(start.slice(0, 4)) + 1);
    return e;
  };

  function findDates(line, wd) {
    let m;
    const nums = [...line.matchAll(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)];
    if (nums.length) {
      const l = nums[nums.length > 1 ? 1 : 0];
      const a = mk(nums[0][1], nums[0][2], nums[0][3]);
      const b = mk(l[1], l[2], l[3]);
      if (a) return { start: a, end: b && b >= a ? b : a, from: nums[0].index, to: l.index + l[0].length };
    }
    if ((m = line.match(RX.R2))) {
      const a = mk(m[1], m[2], m[3], wd);
      const b = a && mkEnd(a, m[4], m[5], m[6]);
      if (a && b) return { start: a, end: b, from: m.index, to: m.index + m[0].length };
    }
    if ((m = line.match(RX.R1))) {
      const a = mk(m[1], m[3], m[4], wd);
      const b = a && mkEnd(a, m[2], m[3], m[4]);
      if (a && b) return { start: a, end: b, from: m.index, to: m.index + m[0].length };
    }
    if ((m = line.match(RX.S1))) {
      const a = mk(m[1], m[2], m[3], wd);
      if (a) return { start: a, end: a, from: m.index, to: m.index + m[0].length };
    }
    if ((m = line.match(RX.S2))) {
      const a = mk(m[2], m[1], m[3], wd);
      if (a) return { start: a, end: a, from: m.index, to: m.index + m[0].length };
    }
    return null;
  }

  const wdAll = new RegExp(WD_SRC, 'gi');
  const wdTail = new RegExp(`(?:\\s*[-–—]?\\s*${WD_SRC})+(?:[\\s|:,.!-]+[A-Za-z0-9]{1,2})*[\\s|:,.!-]*$`, 'i');
  const serial = new RegExp(`^\\d{1,2}[.)]?\\s+(?!${MONTH})`, 'i');

  return String(text || '')
    .split('\n')
    .map((l) => l.replace(/^[|_\s]+/, '').replace(serial, '').trim())
    .filter((l) => l.length > 5)
    .map((line) => {
      let f = findDates(line);
      if (!f) return null;
      const pre0 = clean(line.slice(0, f.from));
      const tail = pre0.match(wdTail);
      const first = tail ? [...tail[0].matchAll(wdAll)][0] : null;
      const wd = first ? WD[first[1].slice(0, 3).toLowerCase()] : undefined;
      if (wd !== undefined) f = findDates(line, wd) || f;
      const pre = pre0.replace(wdTail, '');
      const title = (tidyHoliday(pre) || tidyHoliday(clean(line.slice(f.to)))).slice(0, 100);
      const inside = (!semStart || f.start >= semStart) && (!semEnd || f.end <= semEnd);
      return { id: nid(), title: title || 'Holiday', startDate: f.start, endDate: f.end, on: inside };
    })
    .filter(Boolean);
}

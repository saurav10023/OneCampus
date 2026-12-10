import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { Image as ImageIcon } from 'lucide-react-native';
import { officialSchedulesApi, errMsg, toDateInput } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import { isWithdrawn } from '@/lib/prompt';
import { Alert, Button, Field } from './Ui';
import { FormModal } from './FormKit';
import { ImportBetaModal } from './ImportBetaWarning';
import DraftSections from './DraftSections';
import { extractFromImageWithGemini, parseHolidays } from '@/lib/imageImport';
import { useThemeTokens } from '@/styles/darkTheme';

const MAX_SCHEDULE_SUBJECTS = 20;
const MAX_FILE_MB = 15;
const idOf = (x) => x?._id || x?.id;
const keyOf = (s) => s.key || idOf(s);

const ImportFromImages = ({ open, onClose, schedule, scheduleId, onDone }) => {
  const { colors } = useThemeTokens();
  const [ttFile, setTtFile] = useState(null);
  const [holFile, setHolFile] = useState(null);
  const [holText, setHolText] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [draft, setDraft] = useState(null);
  const [notes, setNotes] = useState([]);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [betaAck, setBetaAck] = useState(false);

  const semStart = toDateInput(schedule?.semesterStart);
  const semEnd = toDateInput(schedule?.semesterEnd);

  useEffect(() => {
    if (!open) setBetaAck(false);
  }, [open]);

  const close = () => {
    setTtFile(null);
    setHolFile(null);
    setHolText('');
    setDraft(null);
    setNotes([]);
    setError('');
    setBetaAck(false);
    onClose();
  };

  const pickImage = async (setter) => {
    try {
      const res = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, quality: 0.9 });
      if (res.didCancel) return;
      const asset = res.assets?.[0];
      if (!asset) return;
      if (/heic|heif/i.test(`${asset.type || ''} ${asset.fileName || ''}`)) {
        return setError('This photo is in HEIC format. Please convert it to JPG or PNG and try again.');
      }
      if (asset.fileSize && asset.fileSize > MAX_FILE_MB * 1024 * 1024) {
        return setError(`That image is larger than ${MAX_FILE_MB} MB. Please choose a smaller one.`);
      }
      setError('');
      setter(asset);
    } catch (e) {
      setError(errMsg(e, 'Could not open image picker.'));
    }
  };

  const read = async () => {
    if (busy) return;
    if (!ttFile && !holFile && !holText.trim()) return setError('Choose an image or paste holiday text.');
    setBusy(true);
    setError('');
    try {
      const next = { subjects: [], classes: [], holidays: [] };
      const warn = [];
      if (ttFile) {
        setStatus('Reading timetable');
        const r = await extractFromImageWithGemini(ttFile, { mode: 'table', apiKey: apiKey.trim(), semStart, semEnd, onProgress: setProgress });
        next.subjects = r.subjects;
        next.classes = r.classes;
        if (r.warning) warn.push(r.warning);
      }
      if (holFile) {
        setStatus('Reading holiday list');
        const r = await extractFromImageWithGemini(holFile, { mode: 'list', apiKey: apiKey.trim(), semStart, semEnd, onProgress: setProgress });
        next.holidays = r.holidays;
        if (!next.holidays.length) warn.push('No holidays were found in the holiday image.');
      } else if (holText.trim()) {
        next.holidays = parseHolidays(holText, semStart, semEnd);
        if (!next.holidays.length) warn.push('No holidays were matched from the text.');
      }
      setDraft(next);
      setNotes(warn);
    } catch (err) {
      setError(errMsg(err, 'Could not read the image. Try a clearer one.'));
    } finally {
      setBusy(false);
      setStatus('');
      setProgress(0);
    }
  };

  const upd = (key, id, patch) => setDraft((d) => ({ ...d, [key]: d[key].map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const del = (key, id) => setDraft((d) => ({ ...d, [key]: d[key].filter((x) => x.id !== id) }));
  const delSubject = (id) =>
    setDraft((d) => ({ ...d, subjects: d.subjects.filter((s) => s.id !== id), classes: d.classes.filter((c) => c.subjectId !== id) }));
  const nameOf = (id) => draft.subjects.find((s) => s.id === id)?.name || '?';

  const validate = () => {
    const names = new Set();
    for (const s of draft.subjects) {
      const n = s.name.trim();
      if (!n) return 'A subject has no name.';
      if (n.length > 80) return `"${n.slice(0, 20)}…" is longer than 80 characters.`;
      if (names.has(n.toLowerCase())) return `Two subjects are named "${n}". Rename or remove one.`;
      names.add(n.toLowerCase());
    }
    const on = draft.classes.filter((c) => c.on);
    for (const c of on) {
      if (!c.startTime || !c.endTime || c.endTime <= c.startTime) {
        return `${nameOf(c.subjectId)} on ${WEEKDAYS[c.weekday]}: the end time must be after the start time.`;
      }
    }
    for (let i = 0; i < on.length; i++)
      for (let j = i + 1; j < on.length; j++) {
        const a = on[i], b = on[j];
        if (a.weekday === b.weekday && a.startTime < b.endTime && b.startTime < a.endTime) {
          return `${WEEKDAYS[a.weekday]}: ${nameOf(a.subjectId)} and ${nameOf(b.subjectId)} overlap.`;
        }
      }
    for (const h of draft.holidays.filter((x) => x.on)) {
      if (!h.title.trim() || !h.startDate || !h.endDate || h.endDate < h.startDate) return `Check the holiday "${h.title || 'untitled'}".`;
    }
    return '';
  };

  const save = async () => {
    if (busy) return;
    const problem = validate();
    if (problem) return setError(problem);

    setBusy(true);
    setError('');
    const failed = [];
    try {
      const existing = (await officialSchedulesApi.subjects.list(scheduleId)).filter((s) => !isWithdrawn(s));
      const known = new Set(existing.map((s) => s.name.toLowerCase()));
      const fresh = draft.subjects.filter((s) => !known.has(s.name.trim().toLowerCase()));
      if (existing.length + fresh.length > MAX_SCHEDULE_SUBJECTS) {
        return setError(
          `A schedule can have ${MAX_SCHEDULE_SUBJECTS} subjects. You have ${existing.length} and this adds ${fresh.length}. Remove a few subjects below.`
        );
      }

      for (const s of fresh) {
        try {
          const code = s.code.trim();
          await officialSchedulesApi.subjects.create(scheduleId, { name: s.name.trim(), ...(code ? { code } : {}) });
        } catch (err) {
          failed.push(`${s.name}: ${errMsg(err, 'failed')}`);
        }
      }
      const all = (await officialSchedulesApi.subjects.list(scheduleId)).filter((s) => !isWithdrawn(s));
      const keyByName = new Map(all.map((s) => [s.name.toLowerCase(), keyOf(s)]));

      const doneC = new Set();
      for (const c of draft.classes.filter((x) => x.on)) {
        const subjectKey = keyByName.get(nameOf(c.subjectId).trim().toLowerCase());
        if (!subjectKey) {
          failed.push(`${nameOf(c.subjectId)} ${WEEKDAYS[c.weekday]}: subject was not created`);
          continue;
        }
        try {
          await officialSchedulesApi.rules.create(scheduleId, {
            subjectKey,
            entryType: 'weekly',
            weekday: Number(c.weekday),
            startTime: c.startTime,
            endTime: c.endTime,
            classType: c.classType,
            group: null,
            room: (c.room || '').trim(),
            professor: (c.professor || '').trim(),
            attendanceUnits: 1,
          });
          doneC.add(c.id);
        } catch (err) {
          failed.push(`${nameOf(c.subjectId)} ${WEEKDAYS[c.weekday]} ${c.startTime}: ${errMsg(err, 'failed')}`);
        }
      }

      const items = await officialSchedulesApi.items.list(scheduleId).catch(() => []);
      const have = new Set(items.filter((i) => i.kind === 'holiday').map((i) => `${toDateInput(i.startDate)}|${(i.title || '').toLowerCase()}`));
      const doneH = new Set();
      for (const h of draft.holidays.filter((x) => x.on)) {
        if (have.has(`${h.startDate}|${h.title.trim().toLowerCase()}`)) {
          doneH.add(h.id);
          continue;
        }
        try {
          await officialSchedulesApi.items.create(scheduleId, {
            kind: 'holiday',
            title: h.title.trim(),
            startDate: h.startDate,
            endDate: h.endDate,
          });
          doneH.add(h.id);
        } catch (err) {
          failed.push(`${h.title}: ${errMsg(err, 'failed')}`);
        }
      }

      onDone?.();
      if (!failed.length) return close();
      setDraft((d) => ({ ...d, classes: d.classes.filter((c) => !doneC.has(c.id)), holidays: d.holidays.filter((h) => !doneH.has(h.id)) }));
      setError(`Saved what worked. These need attention: ${failed.join(' | ')}`);
    } catch (err) {
      setError(errMsg(err, 'Could not save. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const nClasses = draft?.classes.filter((c) => c.on).length || 0;
  const nHolidays = draft?.holidays.filter((h) => h.on).length || 0;

  if (open && !betaAck) {
    return (
      <ImportBetaModal
        open
        onClose={close}
        onContinue={() => setBetaAck(true)}
      />
    );
  }

  return (
    <FormModal
      open={Boolean(open && betaAck)}
      onClose={close}
      title={draft ? 'Review before saving' : 'Import from images (Beta)'}
      onSubmit={draft ? save : read}
      submitLabel={draft ? `Save ${draft.subjects.length} subjects, ${nClasses} classes, ${nHolidays} holidays` : 'Read'}
      saving={busy}
      dirty={Boolean(ttFile || holFile || holText.trim() || draft)}
      error={error}
    >
      {!draft ? (
        <View style={{ gap: 14 }}>
          <Alert type="warning">
            Beta version: detailed review is required on every extracted subject, time slot, and holiday before saving.
          </Alert>
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body }}>Class timetable image</Text>
            <Button variant="glass" onPress={() => pickImage(setTtFile)}>
              <ImageIcon size={16} color={colors.ink} />
              {ttFile ? ttFile.fileName || 'Timetable selected' : 'Choose timetable photo'}
            </Button>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body }}>Academic holiday list image</Text>
            <Button variant="glass" onPress={() => pickImage(setHolFile)}>
              <ImageIcon size={16} color={colors.ink} />
              {holFile ? holFile.fileName || 'Holiday list selected' : 'Choose holiday list photo'}
            </Button>
          </View>
          {(ttFile || holFile) && (
            <Field
              label="Gemini API key (for image reading)"
              value={apiKey}
              onChangeText={setApiKey}
              placeholder="Paste Gemini API key"
              type="password"
            />
          )}
          <Field
            as="textarea"
            rows={3}
            label="Or paste holiday list text directly"
            value={holText}
            onChangeText={setHolText}
            placeholder={'15 Aug Independence Day\n2 Oct Gandhi Jayanti'}
          />
          {busy && (
            <Alert type="info">
              {status}… {Math.round(progress * 100)}%
            </Alert>
          )}
          <Alert type="info">
            Nothing is saved yet. Review and edit everything on the next screen before saving.
          </Alert>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {notes.map((n) => (
            <Alert key={n} type="warning">{n}</Alert>
          ))}
          <DraftSections draft={draft} upd={upd} del={del} delSubject={delSubject} semStart={semStart} semEnd={semEnd} />
        </View>
      )}
    </FormModal>
  );
};

export default ImportFromImages;

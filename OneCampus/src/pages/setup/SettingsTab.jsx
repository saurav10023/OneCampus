import React, { useEffect, useState } from 'react';
import { Clipboard, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Archive, Check, ChevronDown, ChevronUp, Copy, Link2, Lock, RefreshCw, Share2, Trash2 } from 'lucide-react-native';
import { publicationsApi, setupsApi, errMsg, pick, toDateInput } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { useNavigate, useSearchParams } from '@/lib/router';
import { Alert, Warnings } from '@/components/Ui';
import SetupForm from '@/components/SetupForm';
import GeneralSetupForm from '@/components/GeneralSetupForm';
import DeleteSetupModal from '@/components/DeleteSetupModal';
import { ConfirmDialog, FadeIn, Skeleton } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const pretty = (k) => k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const SCOPE = ['academicYear', 'semesterLabel', 'branch', 'section'];
const FIELDS = ['name', ...SCOPE, 'startDate', 'endDate', 'timezone', 'targetPercentage'];

const norm = (k, v) => {
  if (k === 'startDate' || k === 'endDate') return toDateInput(v);
  if (k === 'targetPercentage') return Number(v);
  return String(v ?? '');
};

const diff = (setup, body) => {
  const out = {};
  FIELDS.forEach((k) => {
    if (body[k] !== undefined && norm(k, body[k]) !== norm(k, setup[k])) out[k] = body[k];
  });
  return out;
};

/* ---------- glass helpers (same as Setups) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.36 : 0.24, 'rgba(15,23,42,0.08)'),
});

/* ---------- building blocks ---------- */

// variant: 'glass' | 'primary' | 'danger'
const Btn = ({ label, icon: Icon, onPress, variant = 'glass', disabled, busy, style }) => {
  const { colors, dark } = useThemeTokens();
  const fg = variant === 'primary' ? (dark ? ON_SOLID : '#FFFFFF') : variant === 'danger' ? '#FFFFFF' : colors.ink;
  const look =
    variant === 'primary'
      ? { backgroundColor: dark ? SOLID : colors.accent }
      : variant === 'danger'
        ? { backgroundColor: colors.badSolid }
        : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        look ? [look, { opacity: pressed ? 0.88 : 1 }] : surface(colors, dark, pressed),
        (disabled || busy) && { opacity: 0.5 },
        style,
      ]}
    >
      {Icon ? <Icon size={14} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{busy ? 'Working…' : label}</Text>
    </Pressable>
  );
};

const Note = ({ icon: Icon, color, textColor, children }) => {
  const { dark } = useThemeTokens();
  return (
    <View style={[styles.note, tinted(color, dark)]}>
      <Icon size={14} color={color} />
      <Text style={[styles.sub, styles.flex, { color: textColor }]}>{children}</Text>
    </View>
  );
};

const PublishShareCard = ({ setup, colors, dark }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [pub, setPub] = useState(setup?.publishedAs || null);
  const [copied, setCopied] = useState('');

  const publishNow = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await publicationsApi.publish(setup._id, {});
      setPub(pick(res, 'publication') || res);
    } catch (e) {
      setErr(errMsg(e, 'Could not publish setup.'));
    } finally {
      setBusy(false);
    }
  };

  const copyValue = (key, value) => {
    if (!value) return;
    try {
      Clipboard?.setString?.(String(value));
    } catch {
      /* noop */
    }
    setCopied(key);
    setTimeout(() => setCopied((prev) => (prev === key ? '' : prev)), 1800);
  };

  const shareNative = async () => {
    const code = pub?.shareCode || (typeof pub === 'string' ? pub : '');
    if (!code) return;
    await Share.share({
      message: `Join "${setup.name}" on BitAttend!\nShare code: ${code}\nLink: https://bitattend.vercel.app/shared/${code}`,
    }).catch(() => {});
  };

  const shareCode = pub?.shareCode || (typeof setup?.publishedAs === 'object' ? setup.publishedAs?.shareCode : '');
  const shareLink = shareCode ? `https://bitattend.vercel.app/shared/${shareCode}` : '';

  return (
    <View style={[styles.card, styles.pad, surface(colors, dark)]}>
      <View style={styles.actions}>
        <View style={[styles.iconTile, { backgroundColor: colors.brandBg, borderColor: colors.brandLine, borderWidth: 1 }]}>
          <Share2 size={15} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.itemName, { color: colors.ink }]}>Publish &amp; share with classmates</Text>
          <Text style={[styles.meta, { color: colors.muted }]}>
            {shareCode ? `Share code: ${shareCode}` : 'Generate a share code & link so classmates can copy your timetable in 1 tap.'}
          </Text>
        </View>
      </View>
      {err ? <Alert type="error">{err}</Alert> : null}
      <View style={styles.actions}>
        {shareCode ? (
          <Btn
            icon={copied === 'code' ? Check : Copy}
            iconColor={copied === 'code' ? colors.okSolid : undefined}
            label={copied === 'code' ? 'Copied code!' : `Code: ${shareCode}`}
            onPress={() => copyValue('code', shareCode)}
          />
        ) : null}
        {shareLink ? (
          <Btn
            icon={copied === 'link' ? Check : Link2}
            iconColor={copied === 'link' ? colors.okSolid : undefined}
            label={copied === 'link' ? 'Copied link!' : 'Copy link'}
            onPress={() => copyValue('link', shareLink)}
          />
        ) : null}
        <Btn
          icon={shareCode ? RefreshCw : Share2}
          label={shareCode ? 'Refresh listing' : 'Publish & get code'}
          busy={busy}
          onPress={publishNow}
        />
        {shareCode ? (
          <Btn icon={Share2} label="Share" onPress={shareNative} />
        ) : null}
      </View>
    </View>
  );
};

/* ---------- tab ---------- */

const SettingsTab = ({ setup, onUpdated, readOnly }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshUser } = useAuth();
  const { colors, dark } = useThemeTokens();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);
  const [pendingLeave, setPendingLeave] = useState(null);

  const [impact, setImpact] = useState(null);
  const [impactError, setImpactError] = useState('');
  const [dangerOpen, setDangerOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState('');

  useEffect(() => {
    if (searchParams.get('section') !== 'danger') return;
    setDangerOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('section');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let alive = true;
    setupsApi
      .deleteImpact(setup._id)
      .then((d) => alive && setImpact(d))
      .catch((e) => alive && setImpactError(errMsg(e, 'Could not load delete preview')));
    return () => {
      alive = false;
    };
  }, [setup._id]);

  const send = async (changes, leaveOfficial) => {
    setSaving(true);
    setError('');
    setSaved(null);
    try {
      const payload = leaveOfficial ? { ...changes, leaveOfficial: true } : changes;
      const data = await setupsApi.update(setup._id, payload);
      onUpdated({ ...setup, ...pick(data, 'setup') });
      setSaved(data);
      setPendingLeave(null);
    } catch (e) {
      const message = errMsg(e, 'Could not save changes');
      if (!leaveOfficial && setup.officialScheduleId && /official|leave/i.test(message)) setPendingLeave(changes);
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const save = async (body) => {
    setSaved(null);
    setError('');
    const changes = diff(setup, body);
    if (Object.keys(changes).length === 0) {
      setError('Nothing was changed.');
      return;
    }
    if (setup.officialScheduleId && SCOPE.some((k) => k in changes)) {
      setPendingLeave(changes);
      return;
    }
    setPendingLeave(null);
    await send(changes, false);
  };

  const archive = async () => {
    setArchiveBusy(true);
    setArchiveError('');
    try {
      const data = await setupsApi.archive(setup._id);
      await refreshUser?.().catch(() => {});
      setArchiveOpen(false);
      onUpdated({ ...setup, ...pick(data, 'setup'), status: 'archived' });
    } catch (e) {
      setArchiveError(errMsg(e, 'Could not archive the setup'));
    } finally {
      setArchiveBusy(false);
    }
  };

  const impactText = impact
    ? Object.entries(impact)
        .filter(([, v]) => ['number', 'boolean'].includes(typeof v))
        .map(([k, v]) => `${pretty(k)}: ${typeof v === 'boolean' ? (v ? 'yes' : 'no') : v}`)
        .join(' · ')
    : '';

  const DangerChevron = dangerOpen ? ChevronUp : ChevronDown;

  return (
    <View style={styles.stack}>
      {setup.officialScheduleId && !readOnly ? (
        <Note icon={Lock} color={dark ? colors.ink : colors.accent} textColor={dark ? colors.body : colors.brandFg}>
          Following your CR's schedule. Changing branch, section, semester or year means leaving it.
        </Note>
      ) : null}

      <View style={[styles.card, styles.pad, surface(colors, dark)]}>
        {user?.campusMode === 'general' ? (
          <GeneralSetupForm initial={setup} ownerName={user?.fullName?.split(/\s+/)[0]} submitLabel="Save changes" loading={saving} disabled={readOnly} onSubmit={save} />
        ) : (
          <SetupForm initial={setup} submitLabel="Save changes" loading={saving} disabled={readOnly} onSubmit={save} />
        )}
        <Text style={[styles.meta, { color: colors.muted }]}>Changing the start or end date re-counts your classes.</Text>
      </View>

      {/* Results sit beside the Save button so they are seen */}
      {error ? <Alert type="error">{error}</Alert> : null}
      {saved ? (
        <Note icon={Check} color={colors.okSolid} textColor={colors.ink}>
          Changes saved
        </Note>
      ) : null}
      <Warnings data={saved} />

      {pendingLeave ? (
        <View style={[styles.card, styles.pad, tinted(colors.warnSolid, dark)]}>
          <Text style={[styles.sub, { color: colors.warnFg }]}>
            To change {Object.keys(pendingLeave).filter((k) => SCOPE.includes(k)).map(pretty).join(', ').toLowerCase()}, you must leave
            the official schedule. Your subjects and classes are kept, but CR updates stop.
          </Text>
          <View style={styles.actions}>
            <Btn variant="danger" label="Leave and save" busy={saving} onPress={() => send(pendingLeave, true)} />
            <Btn label="Cancel" disabled={saving} onPress={() => setPendingLeave(null)} />
          </View>
        </View>
      ) : null}

      {/* ---------- publish & share ---------- */}
      {!readOnly ? (
        <PublishShareCard setup={setup} colors={colors} dark={dark} />
      ) : null}

      {/* ---------- archive (when active) ---------- */}
      {!readOnly ? (
        <View style={[styles.card, styles.pad, surface(colors, dark)]}>
          <View style={styles.actions}>
            <View style={[styles.iconTile, { backgroundColor: colors.warnBg, borderColor: colors.warnLine, borderWidth: 1 }]}>
              <Archive size={15} color={colors.warnIcon} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.itemName, { color: colors.ink }]}>Archive setup</Text>
              <Text style={[styles.meta, { color: colors.muted }]}>
                When the semester is over, archive it to keep attendance read-only without deleting your history.
              </Text>
            </View>
          </View>
          <Btn
            icon={Archive}
            label="Archive setup"
            onPress={() => {
              setArchiveError('');
              setArchiveOpen(true);
            }}
          />
        </View>
      ) : null}

      {/* danger zone */}
      <View style={[styles.card, surface(colors, dark)]}>
        <View style={[styles.edge, { backgroundColor: colors.badSolid }]} />
        <Pressable
          onPress={() => setDangerOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: dangerOpen }}
          style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.7 }]}
        >
          <View style={[styles.iconTile, { backgroundColor: alpha(colors.badSolid, dark ? 0.18 : 0.1, colors.inset) }]}>
            <Trash2 size={15} color={colors.badFg} />
          </View>
          <View style={styles.flex}>
            <Text style={[styles.itemName, { color: colors.ink }]}>Delete setup</Text>
            <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>Permanent. Can't be undone.</Text>
          </View>
          <DangerChevron size={16} color={colors.muted} />
        </Pressable>

        {dangerOpen ? (
          <FadeIn>
            <View style={[styles.body, { borderTopColor: dark ? LINE : colors.line }]}>
              <Text style={[styles.sub, { color: colors.muted }]}>
                Permanently removes this setup and everything in it. To only hide it, archive it above or from Setups.
              </Text>
              {impactError ? <Alert type="error">{impactError}</Alert> : null}
              {!impact && !impactError ? <Skeleton height={18} /> : null}
              {impactText ? (
                <View style={[styles.inset, tinted(colors.badSolid, dark)]}>
                  <Text style={[styles.sub, { color: colors.body }]}>{impactText}</Text>
                </View>
              ) : null}

              <View style={styles.actions}>
                <Btn
                  variant="danger"
                  icon={Trash2}
                  label="Delete setup permanently"
                  onPress={() => setDeleteOpen(true)}
                  style={styles.flex}
                />
              </View>
            </View>
          </FadeIn>
        ) : null}
      </View>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this setup?"
        confirmLabel="Archive setup"
        tone="primary"
        busy={archiveBusy}
        onConfirm={archive}
        onClose={() => setArchiveOpen(false)}
      >
        <View style={{ gap: 8 }}>
          <Text style={[styles.sub, { color: colors.body }]}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>{setup.name}</Text> becomes read-only: you can still
            look at its attendance and classes, but changes are turned off.
          </Text>
          {archiveError ? <Alert type="error">{archiveError}</Alert> : null}
        </View>
      </ConfirmDialog>

      <DeleteSetupModal
        setup={setup}
        impact={impact}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => navigate('/setups', { replace: true })}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  stack: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: 22, overflow: 'hidden' },
  pad: { padding: 14, gap: 8 },
  edge: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 12, paddingVertical: 12 },
  body: { borderTopWidth: HAIR, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14, gap: 10 },
  iconTile: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemName: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  sub: { fontSize: 12.5, lineHeight: 18 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, padding: 11 },
  inset: { borderRadius: 14, padding: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  btn: { minHeight: 36, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  undoBar: { borderRadius: 16, overflow: 'hidden' },
  undoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingLeft: 12 },
  progress: { height: 3 },
});

export default SettingsTab;
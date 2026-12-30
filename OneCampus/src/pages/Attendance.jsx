import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from'react-native';
import {
  AlertTriangle,
  ArrowDown,
  Calculator,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  RefreshCw,
  Sparkles,
  Undo2,
} from 'lucide-react-native';
import { attendanceApi, extraApi, errMsg, getCachedSetupOverview } from '@/api/endpoints';
import { hydratePersistedValue, isSameSnapshot } from '@/lib/appCache';
import { isNetworkOfflineError, overlayQueuedMarksOnAttendance, useNetworkOffline, useOfflineQueue, useOnReconnect } from '@/lib/offlineQueue';
import { useNavigate, useOutletContext, useSearchParams } from '@/lib/router';
import { usePullToRefresh, useScroll } from '@/ScrollToTop';
import OfflineEmptyCard from '@/components/OfflineEmptyCard';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import SyncStatusPill from '@/components/SyncStatusPill';
import {
  STATUS_META,
  getTonePalette,
  overallOf,
  plural,
  readRow,
  rowsOf,
  semesterPlan,
  statusOf,
} from '@/lib/attendance';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { Alert, Button, Checkbox, Field, Modal, PageSpinner } from '@/components/Ui';
import Ring from '@/components/Ring';
import AttendancePlanner from '@/components/AttendancePlanner';
import { useThemeTokens } from '@/styles/darkTheme';
// Namespace import works with both default and named exports
import * as GlassModule from '@/components/Glass';

/* ---------- Liquid Glass tokens + helpers ---------- */

const HAIR = StyleSheet.hairlineWidth;

const DARK = {
  fill: '#0C1018',
  press: '#141A28',
  line: 'rgba(255,255,255,0.10)',
  rim: 'rgba(255,255,255,0.18)',
  tint: 'transparent',
};

const flat = ({ pressed } = {}) => ({
  backgroundColor: pressed ? DARK.press : DARK.fill,
  borderWidth: 1,
  borderColor: DARK.line,
});

const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark, pressed) =>
  dark
    ? {
        backgroundColor: alpha(color, pressed ? 0.22 : 0.12, DARK.press),
        borderWidth: 1,
        borderColor: alpha(color, 0.30, DARK.line),
      }
    : {
        backgroundColor: alpha(color, pressed ? 0.14 : 0.08, '#F1F5F9'),
        borderWidth: 1,
        borderColor: alpha(color, 0.24, 'rgba(15,23,42,0.08)'),
      };

const well = (colors, dark, pressed) =>
  dark
    ? flat({ pressed })
    : { backgroundColor: pressed ? colors.hover : colors.inset, borderWidth: 1, borderColor: colors.lineSoft };

const solidOf = (colors, tone) =>
  ({ green: colors.okSolid, amber: colors.warnSolid, red: colors.badSolid, info: colors.infoSolid, brand: colors.accent }[
    tone
  ] || colors.muted);

const GlassCard = GlassModule.default || GlassModule.GlassCard;

const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const { padding, ...rest } = StyleSheet.flatten(style) || {};
  const body = (
    <View
      style={[
        { borderRadius: 22, overflow: 'hidden' },
        !GlassCard && {
          backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
          borderWidth: 1,
          borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
          ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
        },
        rest,
        { borderRadius: 22, padding: padding ?? 0 },
      ]}
    >
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={22}>{body}</GlassCard> : body;
};

/* ---------- small building blocks ---------- */

const Pill = ({ tone = 'neutral', palette, children }) => {
  const { colors, dark } = useThemeTokens();
  const b = palette.box[tone] || palette.box.neutral;
  const text = palette.text[tone] || colors.body;
  return (
    <View style={[styles.pill, dark ? tinted(solidOf(colors, tone), true) : { backgroundColor: b.backgroundColor }]}>
      <View style={[styles.pillDot, { backgroundColor: text }]} />
      <Text style={[styles.pillText, { color: text }]}>{children}</Text>
    </View>
  );
};

// Thin status bar with a target marker
const Bar = ({ value, target, color, height = 5, square }) => {
  const { colors, dark } = useThemeTokens();
  const clamp = (n) => `${Math.min(100, Math.max(0, Number(n) || 0))}%`;
  const radius = square ? 0 : 999;
  return (
    <View style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: dark ? DARK.line : colors.track }}>
      <View style={{ height, borderRadius: radius, width: clamp(value), backgroundColor: color }} />
      {target != null ? (
        <View
          style={[
            styles.targetMark,
            { left: clamp(target), marginLeft: Number(target) >= 100 ? -2 : 0, backgroundColor: colors.ink },
          ]}
        />
      ) : null}
    </View>
  );
};

// Four coloured tiles inside an expanded subject row
const StatStrip = ({ items }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={styles.statGrid}>
      {items.map((s) => (
        <View key={s.label} style={[styles.statTile, tinted(solidOf(colors, s.tone), dark)]}>
          <Text style={[styles.stripLabel, { color: colors.muted }]} numberOfLines={1}>
            {s.label}
          </Text>
          <Text
            style={[styles.stripVal, { color: s.color || colors.ink }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {s.value}
          </Text>
        </View>
      ))}
    </View>
  );
};

const SmallBtn = ({ icon: Icon, label, onPress, color }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || colors.accent;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [styles.smallBtn, tinted(c, dark, pressed)]}
    >
      <Icon size={14} color={c} />
      <Text style={[styles.smallBtnText, { color: dark ? colors.ink : c }]}>{label}</Text>
    </Pressable>
  );
};

/* ---------- pure helpers ---------- */

const shortInfo = (r, plan) => {
  if (r.left == null || r.held === 0) return { tone: 'neutral', text: `${r.attended}/${r.held} classes` };
  if (r.left === 0) return { tone: 'neutral', text: 'No classes left' };
  if (!plan) return { tone: 'neutral', text: `${plural(r.left, 'class')} left` };
  if (!plan.canReach) return { tone: 'red', text: `Out of reach, best ${Math.round(plan.best)}%` };
  if (plan.canSkip > 0) return { tone: 'green', text: `Can skip ${plan.canSkip} of ${r.left}` };
  return { tone: 'amber', text: `Attend all ${r.left} left` };
};

const leftLine = (left, plan) => {
  if (left == null) return null;
  if (left === 0) return { tone: 'neutral', text: 'No classes left' };
  if (!plan) return { tone: 'neutral', text: `${plural(left, 'class')} left` };
  if (!plan.canReach)
    return { tone: 'red', text: `${plural(left, 'class')} left. Best finish ${Math.round(plan.best)}%, below target` };
  if (plan.canSkip > 0) return { tone: 'green', text: `${plural(left, 'class')} left. You can skip ${plan.canSkip}` };
  return { tone: 'amber', text: `${plural(left, 'class')} left. Attend all of them` };
};

const criticalLine = (c) => {
  const { r, t, plan } = c;
  if (plan && r.left > 0 && !plan.canReach) return `Out of reach: best finish is ${Math.round(plan.best)}% against ${t}%.`;
  if (plan && plan.canReach && plan.mustAttend > 0)
    return `Below ${t}%. Attend ${plan.mustAttend} of the next ${r.left} classes to recover.`;
  return `${r.pct}% against a ${t}% target.`;
};

const SubjectCard = React.memo(function SubjectCard({
  itemKey,
  r,
  t,
  status,
  plan,
  isCritical,
  isOpen,
  palette,
  colors,
  dark,
  onToggle,
  onPlanSubject,
  onOpenErp,
}) {
  const meta = STATUS_META[status];
  const info = shortInfo(r, plan);
  const line = leftLine(r.left, plan);
  const tone = r.held > 0 ? meta.tone : 'neutral';
  const solid = isCritical ? colors.badSolid : solidOf(colors, tone);
  const pctText = r.pct == null ? '-' : `${r.pct}%`;

  return (
    <View
      style={[
        styles.subjCard,
        isCritical ? tinted(colors.badSolid, dark) : dark ? flat() : tinted(solid, false),
      ]}
    >
      <Pressable
        onPress={() => onToggle(itemKey)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={`${r.name}, ${pctText}, ${meta.label}. ${info.text}`}
        style={({ pressed }) => [styles.subjTrigger, pressed && { backgroundColor: alpha(solid, 0.1, DARK.press) }]}
      >
        <View style={styles.flex1}>
          <View style={styles.rowCenter}>
            {r.color ? <View style={[styles.subjDot, { backgroundColor: r.color }]} /> : null}
            <Text style={[styles.subjName, { color: colors.ink }]} numberOfLines={1}>
              {r.name}
            </Text>
          </View>
          <Text
            style={[styles.subjSub, { color: palette.text[info.tone] || colors.muted }]}
            numberOfLines={1}
          >
            {info.text}
            {r.code ? ` · ${r.code}` : ''}
          </Text>
        </View>
        <View style={[styles.pctChip, tinted(solid, dark)]}>
          <Text style={[styles.subjPct, { color: palette.text[tone] || colors.body }]}>{pctText}</Text>
        </View>
        {isOpen ? (
          <ChevronUp size={15} color={colors.muted} />
        ) : (
          <ChevronDown size={15} color={colors.muted} />
        )}
      </Pressable>

      {!isOpen ? (
        <Bar value={r.pct} target={t} color={solid} height={3} square />
      ) : (
        <View style={[styles.expandedBody, { borderTopColor: dark ? DARK.line : colors.lineSoft }]}>
          {r.held > 0 ? (
            <Pill tone={meta.tone} palette={palette}>
              {meta.label}
            </Pill>
          ) : null}
          <Bar value={r.pct} target={t} color={solid} />
          <StatStrip
            items={[
              { label: 'Attended', tone: 'brand', value: `${r.attended}/${r.held}` },
              { label: 'Target', tone: 'info', value: `${t}%` },
              { label: 'Left', tone: 'brand', value: r.left ?? '-' },
              plan?.canReach && r.left > 0
                ? plan.canSkip > 0
                  ? { label: 'Can skip', tone: 'green', value: plan.canSkip, color: colors.okFg }
                  : { label: 'Must attend', tone: 'amber', value: plan.mustAttend, color: colors.warnFg }
                : { label: 'Best', tone: 'info', value: plan ? `${Math.round(plan.best)}%` : '-' },
            ]}
          />

          {line ? (
            <View style={styles.lineRow}>
              <CalendarClock size={14} color={palette.text[line.tone] || colors.muted} />
              <Text style={[styles.lineText, { color: palette.text[line.tone] || colors.muted }]}>
                {line.text}
              </Text>
            </View>
          ) : null}

          {r.id ? (
            <View style={styles.subjActions}>
              <SmallBtn icon={Calculator} label="Plan" onPress={() => onPlanSubject(r.id)} />
              <SmallBtn icon={RefreshCw} label="Correct attendance" onPress={() => onOpenErp(r)} color={colors.infoSolid} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
});

/* ---------- screen ---------- */

const Attendance = () => {
  const { setup, reload: reloadSetup } = useOutletContext() || {};
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);
  const { scrollToY } = useScroll();
  const plannerY = useRef(0);
  const requestRef = useRef(0);
  const undoingRef = useRef(false);
  const setupId = setup?._id;
  const target = setup?.targetPercentage ?? 75;
  const wide = useWindowDimensions().width >= 540;
  const [showArchived, setShowArchived] = useState(() => searchParams.get('archived') === '1');
  const [data, setData] = useState(() => (showArchived ? null : getCachedSetupOverview(setupId, false)));
  const [loading, setLoading] = useState(() => (showArchived ? true : !getCachedSetupOverview(setupId, false)));
  const [syncing, setSyncing] = useState(false);
  const netOffline = useNetworkOffline();
  const [offline, setOffline] = useState(false);
  const isOffline = offline || netOffline;
  const [error, setError] = useState('');
  const queue = useOfflineQueue(setupId);
  const [filter, setFilter] = useState(() => (searchParams.get('filter') === 'critical' ? 'critical' : 'all'));
  const [openIds, setOpenIds] = useState(() => new Set());
  const [showCritical, setShowCritical] = useState(false);
  const [showCalPrompt, setShowCalPrompt] = useState(false);

  const [erp, setErp] = useState(null);
  const [erpForm, setErpForm] = useState({ attended: '', held: '', note: '' });
  const [erpBusy, setErpBusy] = useState(false);
  const [erpError, setErpError] = useState('');
  const [erpResult, setErpResult] = useState(null);

  const [plannerSubject, setPlannerSubject] = useState('');

  const effectiveData = useMemo(
    () => (showArchived ? data : overlayQueuedMarksOnAttendance(setupId, data, queue.items)),
    [data, setupId, showArchived, queue.items]
  );
  const parsedRows = useMemo(() => (effectiveData ? rowsOf(effectiveData).map(readRow) : []), [effectiveData]);
  const remaining = useRemainingClasses(setup, { subjects: parsedRows, enabled: Boolean(effectiveData) });
  const remainingReady = remaining.status === 'ready';

  const erpMatchedSubjects = useMemo(
    () =>
      (effectiveData?.subjects || []).filter(
        (s) => s.extra && ((s.extra.attendedCount || 0) > 0 || (s.extra.missedCount || 0) > 0 || (s.extra.totalCount || 0) > 0)
      ),
    [effectiveData]
  );

  const load = useCallback(async () => {
    if (!setupId) return;
    // Ignore responses from older requests (e.g. toggling "Archived" quickly)
    const requestId = ++requestRef.current;
    setError('');
    let cached = showArchived ? null : getCachedSetupOverview(setupId, false);
    if (!cached && !showArchived) {
      cached = await hydratePersistedValue(`setup:${setupId}:overview:false`);
      if (requestId !== requestRef.current) return;
    }
    if (cached) {
      setData((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    }
    setSyncing(true);
    try {
      const res = await attendanceApi.overview(setupId, showArchived);
      if (requestId === requestRef.current) {
        setData((prev) => (isSameSnapshot(prev, res) ? prev : res));
        setOffline(false);
      }
    } catch (e) {
      if (requestId === requestRef.current) {
        const offlineHit = isNetworkOfflineError(e);
        setOffline(offlineHit);
        if (!cached || !offlineHit) {
          setError(errMsg(e, 'Could not load attendance'));
        }
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setSyncing(false);
      }
    }
  }, [setupId, showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const wantedFilter = searchParams.get('filter');
    if (wantedFilter === 'critical') setFilter('critical');
    else if (wantedFilter === 'all') setFilter('all');
    if (searchParams.get('archived') === '1') setShowArchived(true);
  }, [searchParams]);

  useEffect(() => {
    if (loading || searchParams.get('focus') !== 'planner') return undefined;
    const t = setTimeout(() => {
      scrollToY(Math.max(0, plannerY.current - 12), true);
    }, 120);
    if (typeof t.unref === 'function') t.unref();
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    setSearchParams(next, { replace: true });
    return () => clearTimeout(t);
  }, [loading, searchParams, setSearchParams, scrollToY]);

  usePullToRefresh(load);
  useOnReconnect(load);

  const rows = useMemo(
    () =>
      parsedRows.map((r) => ({ ...r, left: r.left ?? (remainingReady ? remaining.bySubject[String(r.id)] || 0 : null) })),
    [parsedRows, remaining.bySubject, remainingReady]
  );

  const overall = useMemo(() => {
    if (!effectiveData) return null;
    const o = overallOf(effectiveData);
    const left = remainingReady ? rows.reduce((s, r) => s + (r.left || 0), 0) : null;
    return { ...o, left };
  }, [effectiveData, rows, remainingReady]);

  const overallStatus = statusOf(overall?.pct, target);
  const overallTone = STATUS_META[overallStatus].tone;
  const cards = useMemo(
    () =>
      rows.map((r) => {
        const t = Number(r.target ?? target);
        const status = statusOf(r.pct, t);
        const plan = r.left != null && r.held > 0 ? semesterPlan(r.attended, r.held, r.left, t) : null;
        const critical = status === 'below' || (plan != null && r.left > 0 && !plan.canReach);
        return { key: String(r.id || r.name), r, t, status, plan, critical };
      }),
    [rows, target]
  );

  const critical = useMemo(
    () => cards.filter((c) => c.critical).sort((a, b) => (a.r.pct ?? 0) - (b.r.pct ?? 0)),
    [cards]
  );
  const visible = filter === 'critical' ? cards.filter((c) => c.critical) : cards;
  const allOpen = visible.length > 0 && visible.every((c) => openIds.has(c.key));

  const toggle = useCallback(
    (key) =>
      setOpenIds((s) => {
        const n = new Set(s);
        n.has(key) ? n.delete(key) : n.add(key);
        return n;
      }),
    []
  );
  const toggleAll = () => setOpenIds(allOpen ? new Set() : new Set(visible.map((c) => c.key)));

  const scrollToPlanner = useCallback(() => {
    scrollToY(Math.max(0, plannerY.current - 12), true);
  }, [scrollToY]);

  const planSubject = useCallback(
    (id) => {
      setPlannerSubject(id);
      scrollToPlanner();
    },
    [scrollToPlanner]
  );

  useEffect(() => {
    if (critical.length === 0) {
      setShowCritical(false);
      setFilter((f) => (f === 'critical' ? 'all' : f));
    }
  }, [critical.length]);

  const openErp = useCallback((r) => {
    setErp(r);
    setErpForm({ attended: '', held: '', note: '' });
    setErpError('');
  }, []);

  const matchErp = async () => {
    const attendedText = String(erpForm.attended).trim();
    const heldText = String(erpForm.held).trim();
    const attended = Number(attendedText);
    const held = Number(heldText);
    // Digits only: blocks empty (which Number() reads as 0), decimals, negatives and text
    if (!/^\d+$/.test(attendedText) || !/^\d+$/.test(heldText)) {
      setErpError('Enter both numbers as whole numbers.');
      return;
    }
    if (held === 0 || attended > held) {
      setErpError('Attended must be between 0 and the total held.');
      return;
    }
    setErpBusy(true);
    setErpError('');
    try {
      const res = await extraApi.matchCollege(setupId, erp.id, {
        collegeAttended: attended,
        collegeHeld: held,
        note: erpForm.note.trim() || undefined,
      });
      setErpResult({ subject: erp, res });
      setErp(null);
      await load();
    } catch (err) {
      setErpError(errMsg(err, 'Could not match the college record'));
    } finally {
      setErpBusy(false);
    }
  };

  const undoErp = async () => {
    if (undoingRef.current || !erpResult) return;
    undoingRef.current = true;
    const { subject, res } = erpResult;
    try {
      if (res.previous) await extraApi.set(setupId, subject.id, res.previous);
      else await extraApi.remove(setupId, subject.id);
      setErpResult(null);
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not undo'));
    } finally {
      undoingRef.current = false;
    }
  };

  if (loading && !data) {
    return <PageSpinner label="Loading attendance" sub="Calculating your subject percentages…" />;
  }

  const names = critical.slice(0, 2).map((c) => c.r.name).join(', ');
  const extra = critical.length - 2;

  return (
    <View style={styles.page}>
      
      {/* ---------- compact header ---------- */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
              Attendance
            </Text>
            <SyncStatusPill
              syncing={syncing}
              offline={isOffline}
              queuedCount={queue.count}
              flushing={queue.flushing}
              onRetry={load}
            />
          </View>
          <Checkbox compact checked={showArchived} onChange={setShowArchived} label="Archived" />
        </View>

        <View style={styles.headerRow}>
          <Text style={[styles.headerSub, { color: colors.muted }]} numberOfLines={1}>
            Target {target}% · {setup.name}
          </Text>
          <Pressable
            onPress={scrollToPlanner}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Open Attendance Planner"
            style={({ pressed }) => [
              styles.plannerBtn,
              dark
                ? tinted(colors.accent, true, pressed)
                : { backgroundColor: colors.accent, borderColor: colors.accent, opacity: pressed ? 0.88 : 1 },
            ]}
          >
            <View
              style={[styles.plannerIconBadge, { backgroundColor: dark ? alpha(colors.accent, 0.28, DARK.press) : '#FFFFFF' }]}
            >
              <Calculator size={11.5} color={dark ? colors.ink : colors.accent} />
            </View>
            <Text style={[styles.plannerBtnText, dark && { color: colors.ink }]}>
              {wide ? 'Attendance Planner' : 'Planner'}
            </Text>
            {wide ? (
              <View style={styles.plannerTag}>
                <Sparkles size={10} color="#FDE68A" />
                <Text style={[styles.plannerTagText, dark && { color: colors.ink }]}>Skip guide</Text>
              </View>
            ) : null}
            <View style={styles.plannerArrow}>
              <ArrowDown size={11.5} color={dark ? colors.ink : '#FFFFFF'} />
            </View>
          </Pressable>
        </View>
      </View>

      {error && !(!effectiveData && isOffline) ? <Alert type="error" style={styles.gapB}>{error}</Alert> : null}

      <SetupEndedPrompt
        setup={setup}
        style={styles.gapB}
        onArchived={() => reloadSetup?.()}
        onDeleted={() => reloadSetup?.()}
      />

      {erpResult ? (
        <Alert type="success" style={styles.gapB}>
          <View style={styles.erpResRow}>
            <Text style={[styles.erpResText, { color: colors.okFg }]}>
              {erpResult.res.changed === false
                ? 'Already in sync with the college record.'
                : `Matched ${erpResult.subject.name} to your college record.`}
            </Text>
            {erpResult.res.changed !== false ? (
              <SmallBtn icon={Undo2} label="Undo" onPress={undoErp} color={colors.okSolid} />
            ) : null}
          </View>
        </Alert>
      ) : null}

      {/* ---------- overall ---------- */}
      {overall?.pct != null ? (
        <View style={styles.blockWrap}>
          <Panel style={styles.overallCard}>
            <View style={styles.overallTop}>
              <Ring value={overall.pct} target={target} tone={overallTone} size={88}>
                <Text style={[styles.ringPct, { color: colors.ink }]} numberOfLines={1}>
                  {overall.pct}%
                </Text>
              </Ring>
              <View style={styles.overallInfo}>
                <Text style={[styles.overallEyebrow, { color: colors.muted }]} numberOfLines={1}>
                  OVERALL ATTENDANCE
                </Text>
                <Text style={[styles.attendedMain, { color: colors.ink }]} numberOfLines={1}>
                  {overall.attended}
                  <Text style={[styles.attendedOf, { color: colors.muted }]}> / {overall.held} classes</Text>
                </Text>
                <View style={styles.pillRow}>
                  <Pill tone={overallTone} palette={palette}>
                    {STATUS_META[overallStatus].label}
                  </Pill>
                  <Text style={[styles.targetTxt, { color: colors.muted }]} numberOfLines={1}>
                    Target {target}%
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.barWrap}>
              <Bar value={overall.pct} target={target} color={solidOf(colors, overallTone)} height={6} />
            </View>

            {remaining.status === 'error' ? (
              <View style={styles.remWarn}>
                <AlertTriangle size={14} color={colors.warnFg} style={{ marginTop: 2 }} />
                <Text style={[styles.remWarnText, { color: colors.warnFg }]}>
                  Couldn't load your upcoming classes
                  {remaining.message ? ` (${remaining.message})` : ''}, so end-of-semester numbers are hidden.
                </Text>
              </View>
            ) : null}

            {critical.length > 0 ? (
              <Pressable
                onPress={() => setShowCritical((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showCritical }}
                style={({ pressed }) => [styles.callout, tinted(colors.badSolid, dark, pressed)]}
              >
                <View style={[styles.edge, { backgroundColor: colors.badSolid }]} />
                <View style={[styles.iconTile, { backgroundColor: alpha(colors.badSolid, dark ? 0.22 : 0.16, 'transparent') }]}>
                  <AlertTriangle size={15} color={dark ? colors.badSolid : palette.text.red} />
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.critCount, { color: dark ? colors.ink : palette.text.red }]} numberOfLines={1}>
                    {plural(critical.length, 'critical subject')}
                  </Text>
                  <Text style={[styles.critNames, { color: dark ? colors.body : palette.text.red }]} numberOfLines={1}>
                    {names}
                    {extra > 0 ? ` +${extra} more` : ''}
                  </Text>
                </View>
                <Text style={[styles.reviewTxt, { color: palette.text.red }]}>{showCritical ? 'Hide' : 'Review'}</Text>
                {showCritical ? (
                  <ChevronUp size={15} color={palette.text.red} />
                ) : (
                  <ChevronDown size={15} color={palette.text.red} />
                )}
              </Pressable>
            ) : cards.length > 0 ? (
              <View style={[styles.callout, tinted(colors.okSolid, dark)]}>
                <View style={[styles.edge, { backgroundColor: colors.okSolid }]} />
                <View style={[styles.iconTile, { backgroundColor: alpha(colors.okSolid, dark ? 0.22 : 0.16, 'transparent') }]}>
                  <CheckCircle2 size={15} color={dark ? colors.okSolid : palette.text.green} />
                </View>
                <Text style={[styles.allGoodText, { color: dark ? colors.ink : palette.text.green }]}>
                  All subjects are on track
                </Text>
              </View>
            ) : null}
          </Panel>
        </View>
      ) : null}

      {/* ---------- critical list (directly under the Review button) ---------- */}
      {showCritical && critical.length > 0 ? (
        <View style={styles.blockWrap}>
          <Panel style={styles.critCard}>
            <View style={styles.critHead}>
              <Text style={[styles.overallTitle, { color: colors.ink }]}>Critical subjects</Text>
              <Text style={[styles.critSub, { color: colors.muted }]}>Lowest first</Text>
            </View>
            <View style={styles.critList}>
              {critical.map((c) => (
                <View key={c.key} style={[styles.critItem, dark ? flat() : tinted(colors.badSolid, false)]}>
                  <View style={[styles.edge, { backgroundColor: colors.badSolid }]} />
                  <View style={styles.rowCenter}>
                    {c.r.color ? <View style={[styles.dot, { backgroundColor: c.r.color }]} /> : null}
                    <Text style={[styles.critItemName, { color: colors.ink }]} numberOfLines={1}>
                      {c.r.name}
                    </Text>
                    <Text style={[styles.critItemPct, { color: palette.text.red }]}>
                      {c.r.pct == null ? '-' : `${c.r.pct}%`}
                    </Text>
                  </View>
                  <Text style={[styles.critItemDesc, { color: colors.muted }]}>{criticalLine(c)}</Text>
                  {c.r.id ? (
                    <View style={styles.critBtn}>
                      <SmallBtn icon={Calculator} label="Open in planner" onPress={() => planSubject(c.r.id)} />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </Panel>
        </View>
      ) : null}

      {/* ---------- Calendar past-class marking prompt ---------- */}
      <View style={styles.blockWrap}>
        <Panel style={styles.calPromptCard}>
          <Pressable
            onPress={() => setShowCalPrompt((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showCalPrompt }}
            accessibilityLabel="Mark previous classes on Calendar"
            style={({ pressed }) => [
              styles.calPromptTrigger,
              pressed && { backgroundColor: dark ? DARK.press : colors.hover },
            ]}
          >
            <View style={[styles.edge, { backgroundColor: colors.accent }]} />
            <View
              style={[styles.calPromptIcon, { backgroundColor: alpha(colors.accent, dark ? 0.22 : 0.12, colors.brandBg) }]}
            >
              <CalendarDays size={15} color={dark ? colors.ink : colors.accent} />
            </View>
            <View style={styles.flex1}>
              <Text numberOfLines={1} style={[styles.calPromptTitle, { color: colors.ink }]}>
                Mark previous classes on Calendar
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.calPromptHint,
                  { color: erpMatchedSubjects.length > 0 ? (dark ? colors.warnSolid : palette.text.amber) : colors.muted },
                ]}
              >
                {erpMatchedSubjects.length > 0
                  ? `${erpMatchedSubjects.length} ERP-matched · adds to count`
                  : 'Tap any date to mark & preview %'}
              </Text>
            </View>
            {showCalPrompt ? (
              <ChevronUp size={15} color={colors.muted} />
            ) : (
              <ChevronDown size={15} color={colors.muted} />
            )}
          </Pressable>

          {showCalPrompt ? (
            <View style={[styles.calPromptBody, { borderTopColor: dark ? DARK.line : colors.lineSoft }]}>
              <Text style={[styles.calPromptSub, { color: colors.body }]}>
                Tap any past date on Calendar to view classes held that day, mark Present/Absent, and preview how attendance
                changes.
              </Text>
              {erpMatchedSubjects.length > 0 ? (
                <View style={[styles.calErpWarn, tinted(colors.warnSolid, dark)]}>
                  <AlertTriangle size={14} color={dark ? colors.warnSolid : palette.text.amber} style={{ marginTop: 1 }} />
                  <Text style={[styles.calErpWarnText, { color: dark ? colors.ink : palette.text.amber }]}>
                    Previously matched with ERP ({plural(erpMatchedSubjects.length, 'subject')}). Marking unmarked past
                    classes adds onto your ERP-matched count.
                  </Text>
                </View>
              ) : null}
              <View style={styles.calPromptActions}>
                <SmallBtn icon={CalendarDays} label="Open Calendar" onPress={() => navigate('/calendar')} />
              </View>
            </View>
          ) : null}
        </Panel>
      </View>

      {/* ---------- subjects ---------- */}
      {rows.length === 0 ? (
        !effectiveData && isOffline ? (
          <OfflineEmptyCard
            title="Attendance isn't saved offline yet"
            text="Connect to the internet once to load your subject breakdown."
            onRetry={load}
          />
        ) : (
          <View style={[styles.emptyBox, well(colors, dark)]}>
            <View style={[styles.iconTile, { backgroundColor: alpha(colors.accent, dark ? 0.22 : 0.12, colors.brandBg) }]}>
              <Calculator size={16} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              {data ? 'Nothing to show yet' : "Couldn't load attendance"}
            </Text>
            <Text style={[styles.emptySub, { color: colors.muted }]}>
              {data
                ? 'Add subjects and weekly classes, then mark attendance from your dashboard.'
                : 'Check your connection and try again.'}
            </Text>
            {!data ? <SmallBtn icon={RefreshCw} label="Retry" onPress={load} /> : null}
          </View>
        )
      ) : (
        <View style={styles.listGap}>
          <View style={styles.filterRow}>
            {rows.length > 1 ? (
              <View style={[styles.segment, well(colors, dark)]}>
                {[
                  { k: 'all', l: `All ${rows.length}` },
                  ...(critical.length > 0 ? [{ k: 'critical', l: `Critical ${critical.length}` }] : []),
                ].map(({ k, l }) => {
                  const on = filter === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      onPress={() => setFilter(k)}
                      activeOpacity={0.75}
                      hitSlop={{ top: 6, bottom: 6 }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[
                        styles.segBtn,
                        on &&
                          (dark
                            ? tinted(k === 'critical' ? colors.badSolid : colors.accent, true)
                            : { backgroundColor: k === 'critical' ? colors.badSolid : colors.accent }),
                      ]}
                    >
                      <Text style={[styles.segText, { color: on ? (dark ? colors.ink : '#FFFFFF') : colors.body }]}>{l}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <View />
            )}
            {visible.length > 1 ? (
              <TouchableOpacity onPress={toggleAll} style={[styles.expandAllBtn, tinted(colors.accent, dark)]} activeOpacity={0.7}>
                {allOpen ? (
                  <ChevronsDownUp size={14} color={colors.accent} />
                ) : (
                  <ChevronsUpDown size={14} color={colors.accent} />
                )}
                <Text style={[styles.expandAllText, { color: dark ? colors.ink : colors.accent }]}>
                  {allOpen ? 'Collapse' : 'Expand'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {visible.length === 0 ? (
            <View style={[styles.emptyBox, well(colors, dark)]}>
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>Every subject is on track</Text>
              <Text style={[styles.emptySub, { color: colors.muted }]}>Nothing is below target or out of reach.</Text>
            </View>
          ) : (
            <View style={styles.subjList}>
              {visible.map(({ key, r, t, status, plan, critical: isCritical }) => (
                <SubjectCard
                  key={key}
                  itemKey={key}
                  r={r}
                  t={t}
                  status={status}
                  plan={plan}
                  isCritical={isCritical}
                  isOpen={openIds.has(key)}
                  palette={palette}
                  colors={colors}
                  dark={dark}
                  onToggle={toggle}
                  onPlanSubject={planSubject}
                  onOpenErp={openErp}
                />
              ))}
            </View>
          )}
        </View>
      )}

      <View
        style={styles.plannerSection}
        onLayout={(e) => {
          plannerY.current = e.nativeEvent.layout.y;
        }}
      >
        <AttendancePlanner
          rows={rows}
          overall={overall}
          target={target}
          selectedId={plannerSubject}
          onSelect={setPlannerSubject}
          remainingStatus={remaining.status}
          remainingMessage={remaining.message}
        />
      </View>

      <Modal open={Boolean(erp)} onClose={() => setErp(null)} title={`Correct attendance: ${erp?.name || ''}`}>
        <View style={{ gap: 12 }}>
          <Text style={[styles.erpDesc, { color: colors.muted }]}>
            Enter the numbers your college portal shows. We add the difference as extra classes so both match.
          </Text>
          {erpError ? <Alert type="error">{erpError}</Alert> : null}
          <View style={styles.erpRow}>
            <View style={styles.flex1}>
              <Field
                label="Attended (college)"
                type="number"
                value={erpForm.attended}
                onChangeText={(v) => setErpForm((f) => ({ ...f, attended: v }))}
                required
              />
            </View>
            <View style={styles.flex1}>
              <Field
                label="Held (college)"
                type="number"
                value={erpForm.held}
                onChangeText={(v) => setErpForm((f) => ({ ...f, held: v }))}
                required
              />
            </View>
          </View>
          <Field
            label="Note (optional)"
            value={erpForm.note}
            onChangeText={(v) => setErpForm((f) => ({ ...f, note: v }))}
            placeholder="Synced with ERP on 24 Oct"
          />
          <Button onPress={matchErp} loading={erpBusy} disabled={erpBusy}>
            Match records
          </Button>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 6, paddingBottom: 12 },
  header: { gap: 6, marginBottom: 8 },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 6 },
  titleRow: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  headerTitle: { fontSize: 20, lineHeight: 24, fontWeight: '800', flexShrink: 0 },
  headerSub: { flex: 1, minWidth: 140, fontSize: 12, lineHeight: 16 },

  blockWrap: { marginBottom: 10 },
  calPromptCard: { padding: 0 },
  calPromptTrigger: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 12, paddingRight: 11, paddingVertical: 8 },
  calPromptIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  calPromptTitle: { fontSize: 13, fontWeight: '700', lineHeight: 17 },
  calPromptHint: { fontSize: 11.5, fontWeight: '500', lineHeight: 15 },
  calPromptBody: { borderTopWidth: HAIR, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 11, gap: 8 },
  calPromptSub: { fontSize: 12.5, lineHeight: 17 },
  calErpWarn: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 11 },
  calErpWarnText: { flex: 1, fontSize: 12, fontWeight: '600', lineHeight: 17 },
  calPromptActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  iconTile: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  pillDot: { width: 6, height: 6, borderRadius: 999 },
  targetMark: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.55 },
  smallBtn: { minHeight: 34, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  smallBtnText: { fontSize: 12.5, fontWeight: '600' },
  emptyBox: { borderRadius: 16, padding: 18, alignItems: 'center', gap: 6 },
  subjList: { gap: 5 },
  pctChip: { minWidth: 52, height: 24, borderRadius: 999, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1, minWidth: 0 },
  gapB: { marginBottom: 10 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  listGap: { gap: 8 },

  erpResRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  erpResText: { flex: 1, fontSize: 13, fontWeight: '500' },

  overallTitle: { fontSize: 15.5, fontWeight: '700' },
  overallCard: { padding: 14 },
  overallTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringPct: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  overallInfo: { flex: 1, minWidth: 0, gap: 4 },
  overallEyebrow: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.8 },
  attendedMain: { fontSize: 22, fontWeight: '800' },
  attendedOf: { fontSize: 13, fontWeight: '500' },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  targetTxt: { flexShrink: 1, fontSize: 12.5, fontWeight: '500' },
  barWrap: { marginTop: 14 },

  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700' },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  statTile: { width: '23.5%', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 6, minWidth: 0 },
  stripLabel: { fontSize: 11, fontWeight: '500' },
  stripVal: { fontSize: 15, fontWeight: '800', marginTop: 2 },

  remWarn: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 10 },
  remWarnText: { flex: 1, fontSize: 12, lineHeight: 17 },

  callout: { marginTop: 10, borderRadius: 16, overflow: 'hidden', paddingLeft: 14, paddingRight: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  critCount: { fontSize: 13, fontWeight: '700' },
  critNames: { fontSize: 12, marginTop: 1 },
  reviewTxt: { fontSize: 12.5, fontWeight: '700' },
  allGoodText: { fontSize: 13, fontWeight: '600' },

  critCard: { padding: 16 },
  critHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  critSub: { fontSize: 11.5 },
  critList: { marginTop: 10, gap: 8 },
  critItem: { borderRadius: 16, overflow: 'hidden', paddingVertical: 11, paddingLeft: 14, paddingRight: 12 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  critItemName: { flex: 1, fontSize: 14, fontWeight: '600' },
  critItemPct: { fontSize: 14, fontWeight: '700' },
  critItemDesc: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  critBtn: { marginTop: 7, alignSelf: 'flex-start' },

  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 3, gap: 2 },
  segBtn: { height: 28, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  segText: { fontSize: 12.5, fontWeight: '600' },
  expandAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, minHeight: 32, paddingHorizontal: 11 },
  expandAllText: { fontSize: 12.5, fontWeight: '600' },

  emptyTitle: { fontSize: 14.5, fontWeight: '700' },
  emptySub: { fontSize: 12.5, textAlign: 'center' },

  subjCard: { borderRadius: 16, overflow: 'hidden' },
  subjTrigger: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, paddingVertical: 6 },
  subjDot: { width: 7, height: 7, borderRadius: 999 },
  subjName: { flex: 1, fontSize: 13.5, lineHeight: 17, fontWeight: '600' },
  subjSub: { fontSize: 11, lineHeight: 14 },
  subjPct: { fontSize: 13, fontWeight: '800' },
  expandedBody: { borderTopWidth: HAIR, paddingHorizontal: 11, paddingTop: 9, paddingBottom: 11, gap: 9 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  lineText: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  subjActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  plannerBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 28,
    borderRadius: 999,
    borderWidth: HAIR,
    paddingLeft: 4,
    paddingRight: 5,
    paddingVertical: 3,
  },
  plannerIconBadge: { width: 21, height: 21, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  plannerBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700', letterSpacing: -0.1 },
  plannerTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  plannerTagText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '600' },
  plannerArrow: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannerSection: { marginTop: 16 },
  erpDesc: { fontSize: 13, lineHeight: 18 },
  erpRow: { flexDirection: 'row', gap: 10 },
});
export default Attendance;
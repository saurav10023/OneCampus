import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Link2,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingDown,
  X,
  XCircle,
} from 'lucide-react-native';
import { Button, Modal } from '@/components/Ui';
import { Link, useNavigate } from '@/lib/router';
import { useThemeTokens } from '@/styles/darkTheme';
import { Meter, ROUTES, fmtShort, local, mins, toIso } from './Shared';

const HAIR = StyleSheet.hairlineWidth;
const DAY_MS = 86400000;
const CLOSE_MARGIN = 3;
const PREVIEW = 3; // items per section in the "All" tab
const MAX_BADGES = 4; // badges on the collapsed card

const dayDiff = (fromIso, toDateIso) => {
  const a = local(fromIso);
  const b = local(toDateIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
};

const countdownLabel = (diff) => {
  if (diff == null) return '';
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `In ${diff}d`;
};

const spanDays = (startIso, endIso) => {
  const diff = dayDiff(startIso, endIso);
  return diff != null && diff >= 1 ? diff + 1 : 1;
};

const dateRange = (e) =>
  e.endDate !== e.startDate ? `${fmtShort(e.startDate)} – ${fmtShort(e.endDate)}` : fmtShort(e.startDate);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : word.endsWith('s') ? 'es' : 's'}`;

const duration = (total) => {
  const m = Math.max(1, total);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
};

const updateText = (u) =>
  typeof u.summary === 'string'
    ? u.summary
    : u.summary?.text || `A ${u.targetKind || 'schedule'} was ${u.change || 'updated'}.`;

const subjectKey = (s) => String(s?.subjectId ?? s?.id ?? s?._id ?? s?.code ?? s?.name ?? '').toLowerCase();

const buildBrief = (vm, note) => {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayIso = vm.today?.date || toIso(now);
  const classes = vm.today?.classes || [];
  const activeToday = classes.filter((c) => c.status !== 'cancelled');

  const liveClass = activeToday.find((c) => c.start && c.end && mins(c.start) <= nowMin && nowMin < mins(c.end)) || null;
  const upcomingToday = activeToday.filter((c) => c.start && mins(c.start) > nowMin);
  // Ignore a server "nextClass" that has already started
  const served = vm.today?.nextClass;
  const servedNext = served && (!served.start || mins(served.start) > nowMin) ? served : null;
  const nextRaw = liveClass || upcomingToday[0] || servedNext;
  const nextFull = nextRaw ? classes.find((c) => c.id === nextRaw.id) || nextRaw : null;

  const unmarkedPast = activeToday.filter((c) => !c.lock && c.status === 'pending' && c.end && mins(c.end) <= nowMin);
  const pendingToday = activeToday.filter((c) => !c.lock && (!c.status || c.status === 'pending'));
  const backlogDays = Array.isArray(vm.backlog) ? vm.backlog : [];
  const backlogCount = backlogDays.reduce((s, d) => s + (d.classes?.length || 0), 0);
  const todaySubjIds = new Set(activeToday.map((c) => String(c.subjectId ?? '').toLowerCase()).filter(Boolean));
  const todaySubjCodes = new Set(activeToday.map((c) => String(c.code || c.name || '').toLowerCase()).filter(Boolean));

  const events = (vm.events || [])
    .filter((e) => e.endDate >= todayIso && e.confirmed !== false)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const todayEvents = vm.today?.events || [];
  const quizzes = events.filter((e) => e.type === 'quiz');
  const exams = events.filter((e) => e.type === 'exam');
  const assessments = events.filter((e) => e.type === 'quiz' || e.type === 'exam');
  const holidays = events.filter((e) => e.type === 'holiday' || e.type === 'break');
  const campusEvents = events.filter((e) => e.type === 'event' || e.type === 'last_working_day');

  const att = vm.att;
  const subjects = (att?.subjects || []).filter((s) => (s.held ?? 0) > 0);
  const classified = subjects.map((s) => {
    const attended = s.att ?? s.attended ?? 0;
    const held = s.held ?? 0;
    const t = Number(s.target ?? vm.target ?? 75);
    const pct = s.pct ?? (held ? (attended / held) * 100 : 100);
    const sid = String(s.id ?? s._id ?? '').toLowerCase();
    const scode = String(s.code || s.name || '').toLowerCase();
    const scheduledToday = (sid && todaySubjIds.has(sid)) || (scode && todaySubjCodes.has(scode));
    const base = { ...s, key: subjectKey(s), att: attended, t, pct, scheduledToday };

    if (pct < t) {
      const need = t >= 100 ? null : Math.ceil((t * held - 100 * attended) / (100 - t));
      return {
        ...base,
        level: 'critical',
        tip: need != null ? `Attend the next ${plural(need, 'class')} in a row` : 'Target cannot be reached',
      };
    }
    const spare = Math.floor((100 * attended) / t - held);
    if (pct - t < CLOSE_MARGIN || spare === 0) {
      return {
        ...base,
        level: 'risk',
        tip: spare === 0 ? "Don't skip the next class" : `${plural(spare, 'skip')} left before target`,
      };
    }
    return { ...base, level: 'ok', tip: `${plural(spare, 'skip')} to spare` };
  });

  const byGap = (a, b) => a.pct - a.t - (b.pct - b.t);
  const criticalSubjects = classified.filter((s) => s.level === 'critical').sort(byGap);
  const riskSubjects = classified.filter((s) => s.level === 'risk').sort(byGap);

  const off = vm.official;
  const isJoinedOfficial = Boolean(off?.joined || vm.setup?.officialScheduleId);
  const joinableSchedule = !vm.demo && !isJoinedOfficial ? off?.joinable || null : null;
  const officialUpdates =
    off?.joined && Array.isArray(off.updates)
      ? off.updates.filter((u) => !(u.readAt || u.read) || u.status === 'pending')
      : [];

  const totalActionCount =
    (note ? 1 : 0) +
    criticalSubjects.length +
    riskSubjects.length +
    assessments.length +
    holidays.length +
    officialUpdates.length +
    todayEvents.length +
    unmarkedPast.length +
    backlogCount +
    (joinableSchedule ? 1 : 0);

  return {
    nowMin,
    todayIso,
    liveClass,
    nextFull,
    classesLeftToday: upcomingToday.length + (liveClass ? 1 : 0),
    unmarkedPast,
    pendingToday,
    backlogDays,
    backlogCount,
    todayEvents,
    quizzes,
    exams,
    assessments,
    holidays,
    campusEvents,
    criticalSubjects,
    riskSubjects,
    officialUpdates,
    joinableSchedule,
    overallLow: Boolean(att && att.held > 0 && att.pct != null && att.pct < vm.target),
    totalActionCount,
  };
};

/* ---------- Visual building blocks ---------- */

const CountPill = ({ count, bg, fg }) => (
  <View style={[st.countPill, { backgroundColor: bg }]}>
    <Text style={[st.countText, { color: fg }]}>{count}</Text>
  </View>
);

const QuickLink = ({ to, label, onBeforeGo }) => {
  const { colors } = useThemeTokens();
  const fg = colors.accentInk || colors.accentSoft;
  return (
    <Link to={to} onPress={onBeforeGo} accessibilityRole="link" style={st.quickLink}>
      <Text style={[st.quickLinkText, { color: fg }]}>{label}</Text>
      <ArrowRight size={13} color={fg} />
    </Link>
  );
};

/* Titled group. In the "All" tab it previews a few items and offers "View all". */
const Section = ({ title, count, link, hidden = 0, onMore, children }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={st.section}>
      <View style={st.secHead}>
        <View style={st.secTitle}>
          <Text numberOfLines={1} style={[st.secLabel, { color: colors.muted }]}>{title}</Text>
          {count > 0 ? <CountPill count={count} bg={colors.inset} fg={colors.body} /> : null}
        </View>
        {link}
      </View>
      {children}
      {hidden > 0 ? (
        <Pressable
          onPress={onMore}
          accessibilityRole="button"
          style={({ pressed }) => [st.moreBtn, { borderColor: colors.line, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[st.moreText, { color: colors.body }]}>View {hidden} more</Text>
          <ChevronRight size={14} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
};

/** Colored chip with a numeric pill for the collapsed bar. */
const NumberBadge = ({ icon: Icon, label, count, bg, line, fg, solid, solidFg = '#FFFFFF', hint }) => (
  <View style={[st.numBadge, { backgroundColor: bg, borderColor: line }]}>
    <Icon size={13} color={fg} />
    <Text numberOfLines={1} style={[st.numBadgeLabel, { color: fg }]}>
      {label}
      {hint ? <Text style={st.numBadgeHint}> · {hint}</Text> : null}
    </Text>
    <CountPill count={count} bg={solid} fg={solidFg} />
  </View>
);

/* One list row inside the modal. Use `flat` when it already sits in a card. */
const InfoStrip = ({ tone, icon: Icon, title, sub, badge, onPressTo, onBeforeGo, flat }) => {
  const { colors } = useThemeTokens();
  const content = (
    <View style={[st.strip, flat ? st.stripFlat : { backgroundColor: colors.inset, borderColor: colors.line }]}>
      <View style={[st.stripIcon, { backgroundColor: tone.bg, borderColor: tone.line }]}>
        <Icon size={16} color={tone.iconColor} />
      </View>
      <View style={st.flex}>
        <Text numberOfLines={3} style={[st.stripTitle, { color: colors.ink }]}>{title}</Text>
        {sub ? <Text style={[st.stripSub, { color: colors.muted }]}>{sub}</Text> : null}
        {badge ? (
          <View style={[st.miniPill, { backgroundColor: tone.bg, borderColor: tone.line }]}>
            <Text style={[st.miniPillText, { color: tone.fg }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {onPressTo ? <ChevronRight size={15} color={colors.muted} style={st.chevron} /> : null}
    </View>
  );

  if (!onPressTo) return content;
  return (
    <Link to={onPressTo} onPress={onBeforeGo} accessibilityRole="link">
      {content}
    </Link>
  );
};

const BulkButton = ({ tone, icon: Icon, label, busy, disabled, onPress, a11y }) => (
  <Pressable
    disabled={disabled}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={a11y}
    style={({ pressed }) => [
      st.bulkBtn,
      { backgroundColor: tone.bg, borderColor: tone.line, opacity: disabled ? 0.6 : pressed ? 0.85 : 1 },
    ]}
  >
    <Icon size={14} color={tone.iconColor} />
    <Text style={[st.bulkBtnText, { color: tone.fg }]}>{busy ? 'Marking…' : label}</Text>
  </Pressable>
);

/* ---------- Main component ---------- */

export default function StudentBriefBar({ vm, note, onBulkMark, onReadAll }) {
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('all');
  const [bulkBusy, setBulkBusy] = useState(null);
  const [tick, setTick] = useState(0);

  // Refresh "Now / Up next" countdowns every minute
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const brief = useMemo(() => {
    void tick;
    return buildBrief(vm, note);
  }, [vm, note, tick]);
  const {
    nowMin,
    todayIso,
    liveClass,
    nextFull,
    classesLeftToday,
    unmarkedPast,
    pendingToday,
    backlogDays,
    backlogCount,
    todayEvents,
    quizzes,
    exams,
    assessments,
    holidays,
    campusEvents,
    criticalSubjects,
    riskSubjects,
    officialUpdates,
    joinableSchedule,
    overallLow,
    totalActionCount,
  } = brief;

  const handleBulkMark = async (status) => {
    if (!onBulkMark || bulkBusy) return;
    setBulkBusy(status);
    try {
      await onBulkMark(status);
    } finally {
      setBulkBusy(null);
    }
  };

  // Hide only if there are literally no classes, no attendance data, and no alerts/events.
  if (!nextFull && !vm.att?.held && !totalActionCount && !classesLeftToday && !pendingToday.length && !campusEvents.length) {
    return null;
  }

  const palettes = {
    bad: { bg: colors.badBg, line: colors.badLine, fg: colors.badFg, iconColor: colors.badIcon, solid: colors.badSolid, solidFg: '#FFFFFF' },
    warn: { bg: colors.warnBg, line: colors.warnLine, fg: colors.warnInk, iconColor: colors.warnIcon, solid: colors.warnSolid, solidFg: '#111113' },
    quiz: { bg: colors.violetBg, line: colors.violetLine, fg: colors.violetFg, iconColor: colors.violetIcon, solid: '#7C3AED', solidFg: '#FFFFFF' },
    exam: {
      bg: dark ? 'rgba(59, 130, 246, 0.16)' : colors.brandBg,
      line: dark ? 'rgba(96, 165, 250, 0.34)' : colors.brandLine,
      fg: dark ? '#93C5FD' : colors.brandFg,
      iconColor: dark ? '#60A5FA' : colors.accent,
      solid: colors.accent,
      solidFg: '#FFFFFF',
    },
    holiday: { bg: colors.okBg, line: colors.okLine, fg: colors.okFg, iconColor: colors.okIcon, solid: colors.okSolid, solidFg: '#111113' },
    info: { bg: colors.infoBg, line: colors.infoLine, fg: colors.infoFg, iconColor: colors.infoIcon, solid: colors.infoBtn || colors.infoSolid, solidFg: '#FFFFFF' },
  };

  /* ---------- collapsed badges ---------- */
  const hintFor = (list) => (list[0] ? countdownLabel(dayDiff(todayIso, list[0].startDate)) : '');
  const totalUnmarkedCount = unmarkedPast.length + backlogCount;

  const collapsedBadges = [
    criticalSubjects.length > 0
      ? { key: 'crit', ...palettes.bad, icon: XCircle, label: 'Critical', count: criticalSubjects.length }
      : riskSubjects.length > 0
        ? { key: 'risk', ...palettes.warn, icon: AlertTriangle, label: 'At risk', count: riskSubjects.length }
        : null,
    quizzes.length ? { key: 'quiz', ...palettes.quiz, icon: ClipboardCheck, label: 'Quiz', hint: hintFor(quizzes), count: quizzes.length } : null,
    exams.length ? { key: 'exam', ...palettes.exam, icon: GraduationCap, label: 'Exam', hint: hintFor(exams), count: exams.length } : null,
    totalUnmarkedCount > 0
      ? { key: 'unmarked', ...palettes.info, icon: Clock, label: 'Unmarked', hint: backlogCount > 0 ? '7d' : 'Today', count: totalUnmarkedCount }
      : null,
    officialUpdates.length ? { key: 'cr', ...palettes.warn, icon: Megaphone, label: 'CR', count: officialUpdates.length } : null,
    holidays.length ? { key: 'holiday', ...palettes.holiday, icon: Sun, label: 'Holiday', hint: hintFor(holidays), count: holidays.length } : null,
    joinableSchedule ? { key: 'connect', ...palettes.info, icon: Link2, label: 'Connect CR', count: 1 } : null,
  ].filter(Boolean);

  const joinableMeta = joinableSchedule
    ? [
        [joinableSchedule.semesterLabel, joinableSchedule.academicYear].filter(Boolean).join(', '),
        [joinableSchedule.branch, joinableSchedule.section && `Sec ${joinableSchedule.section}`].filter(Boolean).join(' '),
        joinableSchedule.subjectCount != null ? `${joinableSchedule.subjectCount} subj` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  /* ---------- hero ---------- */
  const heroClass = liveClass || nextFull;
  const startsLater = heroClass?.start && mins(heroClass.start) > nowMin;
  const heroCountdown = liveClass?.end
    ? `${duration(mins(liveClass.end) - nowMin)} left`
    : startsLater
      ? `In ${duration(mins(heroClass.start) - nowMin)}`
      : '';
  const heroTitle = liveClass
    ? `Now: ${liveClass.name || liveClass.code}`
    : nextFull
      ? `Up next: ${nextFull.name || nextFull.code}`
      : classesLeftToday > 0
        ? `${plural(classesLeftToday, 'class')} left today`
        : 'All classes done today';
  const heroMeta = heroClass
    ? [liveClass ? heroCountdown : [heroClass.start, heroCountdown].filter(Boolean).join(' · '), heroClass.room]
        .filter(Boolean)
        .join(' · ')
    : totalActionCount > 0
      ? 'Tap to view quizzes, exams & alerts'
      : 'Everything looks clear';

  const att = vm.att;
  const attOk = att && (att.pct ?? 0) >= vm.target;

  /* ---------- modal sections ---------- */
  const subjectAlerts = [...criticalSubjects, ...riskSubjects];
  const todoCount = pendingToday.length + backlogCount + (joinableSchedule ? 1 : 0);
  const attendanceCount = subjectAlerts.length;
  const updates = [
    ...(note ? [{ key: 'note', tone: palettes.bad, icon: BellRing, title: note }] : []),
    ...todayEvents.map((e) => ({
      key: `tev-${e.id}`,
      tone: palettes.warn,
      icon: CalendarDays,
      title: e.title,
      badge: 'Today',
      sub: e.affectsClasses ? 'Affected classes are cancelled today.' : e.type,
    })),
    ...officialUpdates.map((u, i) => ({
      key: `off-${u.id || u._id || i}`,
      tone: u.status === 'pending' ? palettes.warn : palettes.info,
      icon: Megaphone,
      title: updateText(u),
      badge: u.status === 'pending' ? 'Needs action' : 'CR',
      sub: u.status === 'pending' ? 'Open Official Schedule to confirm or dismiss.' : 'New official update from your CR.',
      to: ROUTES.official,
    })),
    ...campusEvents.map((ev) => ({
      key: `cev-${ev.id}`,
      tone: palettes.info,
      icon: CalendarDays,
      title: ev.title,
      badge: countdownLabel(dayDiff(todayIso, ev.startDate)),
      sub: dateRange(ev),
      to: ROUTES.calendar,
    })),
  ];

  const has = {
    todo: todoCount > 0,
    attendance: attendanceCount > 0 || overallLow,
    exams: assessments.length > 0,
    holidays: holidays.length > 0,
    updates: updates.length > 0,
  };

  const modalTabs = [
    ['all', 'All', 0],
    has.todo ? ['todo', 'To do', todoCount] : null,
    has.attendance ? ['attendance', 'Attendance', attendanceCount] : null,
    has.exams ? ['exams', 'Exams', assessments.length] : null,
    has.holidays ? ['holidays', 'Holidays', holidays.length] : null,
    has.updates ? ['updates', 'Updates', updates.length] : null,
  ].filter(Boolean);

  const activeTab = modalTabs.some(([k]) => k === tab) ? tab : 'all';
  const show = (key) => has[key] && (activeTab === 'all' || activeTab === key);
  const preview = (list) => (activeTab === 'all' ? list.slice(0, PREVIEW) : list);
  const hiddenCount = (list) => list.length - preview(list).length;

  const closeModal = () => {
    setOpen(false);
    setTab('all');
  };
  const goTo = (route, options) => {
    closeModal();
    navigate(route, options);
  };
  const linkTo = (route) => (vm.demo ? null : route);
  const headerLink = (route, label) =>
    vm.demo ? null : <QuickLink to={route} label={label} onBeforeGo={closeModal} />;

  const solidBg = dark ? '#F4F4F5' : colors.accent;
  const solidInk = dark ? '#111113' : '#FFFFFF';
  const card = { backgroundColor: colors.inset, borderColor: colors.line };

  return (
    <>
      <View
        style={[
          st.barCard,
          {
            borderColor: criticalSubjects.length > 0 ? colors.badLine : joinableSchedule ? palettes.info.line : colors.brandLine,
            backgroundColor: dark ? 'rgba(255,255,255,0.065)' : colors.surface,
          },
        ]}
      >
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Student brief. ${heroTitle}. ${collapsedBadges.map((b) => `${b.label} ${b.count}`).join(', ')}`}
          style={({ pressed }) => [st.barPress, pressed && { backgroundColor: dark ? 'rgba(255,255,255,0.06)' : colors.hover }]}
        >
          <View style={st.barTop}>
            <View
              style={[
                st.barIcon,
                { backgroundColor: liveClass ? palettes.holiday.bg : criticalSubjects.length > 0 ? palettes.bad.bg : colors.brandBg },
              ]}
            >
              {liveClass ? (
                <Sparkles size={17} color={palettes.holiday.iconColor} />
              ) : criticalSubjects.length > 0 ? (
                <AlertTriangle size={17} color={palettes.bad.iconColor} />
              ) : (
                <BellRing size={17} color={colors.brandFg} />
              )}
            </View>

            <View style={st.flex}>
              <Text numberOfLines={2} style={[st.barTitle, { color: colors.ink }]}>{heroTitle}</Text>
              <Text numberOfLines={1} style={[st.barMeta, { color: colors.muted }]}>{heroMeta}</Text>
            </View>

            <View style={[st.openPill, { backgroundColor: colors.inset, borderColor: colors.line }]}>
              <Text style={[st.openText, { color: colors.ink }]}>Brief</Text>
              <ChevronRight size={14} color={colors.muted} />
            </View>
          </View>

          <View style={st.badgeRow}>
            {collapsedBadges.length > 0 ? (
              <>
                {collapsedBadges.slice(0, MAX_BADGES).map(({ key, ...badge }) => (
                  <NumberBadge key={key} {...badge} />
                ))}
                {collapsedBadges.length > MAX_BADGES ? (
                  <View style={[st.numBadge, st.moreBadge, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                    <Text style={[st.numBadgeLabel, { color: colors.body }]}>+{collapsedBadges.length - MAX_BADGES} more</Text>
                  </View>
                ) : null}
              </>
            ) : (
              <View style={[st.numBadge, st.moreBadge, { backgroundColor: palettes.holiday.bg, borderColor: palettes.holiday.line }]}>
                <ShieldCheck size={13} color={palettes.holiday.iconColor} />
                <Text style={[st.numBadgeLabel, { color: palettes.holiday.fg }]}>All caught up · No urgent alerts</Text>
              </View>
            )}
          </View>
        </Pressable>

        {joinableSchedule ? (
          <View style={[st.connectBanner, { borderTopColor: palettes.info.line, backgroundColor: palettes.info.bg }]}>
            <View style={[st.connectIcon, { backgroundColor: dark ? 'rgba(56, 189, 248, 0.18)' : colors.surface }]}>
              <Link2 size={15} color={palettes.info.iconColor} />
            </View>
            <View style={st.connectText}>
              <Text style={[st.connectTitle, { color: palettes.info.fg }]}>Official schedule ready to connect</Text>
              <Text style={[st.connectSub, { color: colors.body }]}>
                {joinableMeta || 'Matches your year, semester, branch & section'}
              </Text>
            </View>
            <Pressable
              onPress={() => goTo(ROUTES.official)}
              accessibilityRole="button"
              accessibilityLabel="Connect official schedule"
              style={({ pressed }) => [st.connectBtn, { backgroundColor: solidBg, opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={[st.connectBtnText, { color: solidInk }]}>Connect</Text>
              <ArrowRight size={13} color={solidInk} />
            </Pressable>
          </View>
        ) : null}
      </View>

      <Modal open={open} onClose={closeModal} title="Student Brief">
        <View style={st.modalBody}>
          {/* Tabs: one swipeable row */}
          {modalTabs.length > 2 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabRow}>
              {modalTabs.map(([k, label, cnt]) => {
                const on = activeTab === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setTab(k)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[
                      st.tabChip,
                      { backgroundColor: on ? solidBg : colors.inset, borderColor: on ? 'transparent' : colors.line },
                    ]}
                  >
                    <Text style={[st.tabText, { color: on ? solidInk : colors.body }]}>{label}</Text>
                    {cnt > 0 ? <Text style={[st.tabCount, { color: on ? solidInk : colors.muted }]}>{cnt}</Text> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Class + attendance summary (side by side when there is room) */}
          {activeTab === 'all' && (heroClass || att) ? (
            <View style={st.pulseGrid}>
              {heroClass ? (
                <View style={[st.pulseBox, card]}>
                  <View style={st.rowBetween}>
                    <Text style={[st.pulseLabel, { color: liveClass ? palettes.holiday.fg : colors.accentInk || colors.accentSoft }]}>
                      {liveClass ? 'HAPPENING NOW' : 'UP NEXT'}
                    </Text>
                    <Text style={[st.pulseTag, { color: colors.muted }]}>{heroCountdown}</Text>
                  </View>
                  <Text style={[st.pulseTitle, { color: colors.ink }]}>{heroClass.name || heroClass.code}</Text>
                  <Text style={[st.stripSub, st.capitalize, { color: colors.muted }]}>
                    {[heroClass.start && heroClass.end ? `${heroClass.start}–${heroClass.end}` : heroClass.start, heroClass.type, heroClass.room]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              ) : null}

              {att ? (
                <View style={[st.pulseBox, card]}>
                  <View style={st.rowBetween}>
                    <Text style={[st.pulseLabel, { color: colors.muted }]}>ATTENDANCE</Text>
                    <Text style={[st.pulseTag, { color: colors.muted }]}>
                      {classesLeftToday > 0 ? `${plural(classesLeftToday, 'class')} left` : 'Day complete'}
                    </Text>
                  </View>
                  <View style={st.attHeadline}>
                    <Text style={[st.attPct, { color: !att.held ? colors.muted : attOk ? colors.okFg : colors.badFg }]}>
                      {att.pct == null ? '–' : `${Math.round(att.pct)}%`}
                    </Text>
                    <Text style={[st.stripSub, { color: colors.muted }]}>
                      {att.att}/{att.held} · Target {vm.target}%
                    </Text>
                  </View>
                  <Meter value={att.pct ?? 0} marker={vm.target} color={attOk ? colors.okSolid : colors.badSolid} />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* 1. Things to act on */}
          {show('todo') ? (
            <Section title="To do" count={todoCount}>
              {pendingToday.length > 0 ? (
                <View style={[st.actionCard, card]}>
                  <InfoStrip
                    flat
                    tone={palettes.info}
                    icon={Clock}
                    title={`${plural(pendingToday.length, 'class')} to mark today`}
                    sub={[
                      unmarkedPast.length > 0 ? `${unmarkedPast.length} already over` : null,
                      pendingToday.map((c) => c.code || c.name).slice(0, 4).join(', '),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                  {onBulkMark ? (
                    <View style={st.actionRow}>
                      <BulkButton
                        tone={palettes.holiday}
                        icon={Check}
                        label="All present"
                        busy={bulkBusy === 'present'}
                        disabled={Boolean(bulkBusy)}
                        onPress={() => handleBulkMark('present')}
                        a11y={`Mark all ${pendingToday.length} pending classes today as present`}
                      />
                      <BulkButton
                        tone={palettes.bad}
                        icon={X}
                        label="All absent"
                        busy={bulkBusy === 'absent'}
                        disabled={Boolean(bulkBusy)}
                        onPress={() => handleBulkMark('absent')}
                        a11y={`Mark all ${pendingToday.length} pending classes today as absent`}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}

              {backlogCount > 0 ? (
                <View style={[st.actionCard, card]}>
                  <InfoStrip
                    flat
                    tone={palettes.warn}
                    icon={CalendarDays}
                    title={`${plural(backlogCount, 'class')} unmarked in the last 7 days`}
                    sub={
                      backlogDays
                        .slice(0, 4)
                        .map((d) => `${fmtShort(d.date)} (${d.classes?.length || 0})`)
                        .join(' · ') + (backlogDays.length > 4 ? ` · +${backlogDays.length - 4} more` : '')
                    }
                  />
                  {!vm.demo ? (
                    <Button
                      icon={CalendarDays}
                      onPress={() => goTo(ROUTES.calendar, { state: { focusDate: backlogDays[backlogDays.length - 1]?.date } })}
                    >
                      Review & mark on Calendar
                    </Button>
                  ) : null}
                </View>
              ) : null}

              {joinableSchedule ? (
                <View style={[st.actionCard, card]}>
                  <InfoStrip
                    flat
                    tone={palettes.info}
                    icon={Link2}
                    title="Official schedule available for your class"
                    sub={
                      joinableMeta
                        ? `${joinableMeta}. Connect to auto-sync classes, quizzes, exams & holidays.`
                        : 'Matches your year, semester, branch & section. Connect to auto-sync updates.'
                    }
                  />
                  <Button icon={Link2} onPress={() => goTo(ROUTES.official)}>
                    Connect official schedule
                  </Button>
                </View>
              ) : null}
            </Section>
          ) : null}

          {/* 2. Attendance alerts */}
          {show('attendance') ? (
            <Section
              title="Attendance alerts"
              count={attendanceCount}
              link={headerLink(ROUTES.attendance, 'Open')}
              hidden={hiddenCount(subjectAlerts)}
              onMore={() => setTab('attendance')}
            >
              {overallLow ? (
                <InfoStrip
                  tone={palettes.bad}
                  icon={TrendingDown}
                  title={`Overall attendance is ${Math.round(att.pct)}%`}
                  badge="Below target"
                  sub={`Target is ${vm.target}%. Focus on critical subjects first.`}
                />
              ) : null}
              {preview(subjectAlerts).map((s) => {
                const bad = s.level === 'critical';
                return (
                  <InfoStrip
                    key={s.key}
                    tone={bad ? palettes.bad : palettes.warn}
                    icon={bad ? XCircle : AlertTriangle}
                    title={`${s.name || s.code} · ${Math.round(s.pct)}%`}
                    badge={s.scheduledToday ? 'Class today' : null}
                    sub={`${s.tip} (${s.att}/${s.held}, target ${s.t}%)`}
                    onPressTo={linkTo(ROUTES.attendance)}
                    onBeforeGo={closeModal}
                  />
                );
              })}
            </Section>
          ) : null}

          {/* 3. Quizzes & exams, soonest first */}
          {show('exams') ? (
            <Section
              title="Quizzes & exams"
              count={assessments.length}
              link={headerLink(ROUTES.calendar, 'Calendar')}
              hidden={hiddenCount(assessments)}
              onMore={() => setTab('exams')}
            >
              {preview(assessments).map((e) => {
                const quiz = e.type === 'quiz';
                return (
                  <InfoStrip
                    key={e.id}
                    tone={quiz ? palettes.quiz : palettes.exam}
                    icon={quiz ? ClipboardCheck : GraduationCap}
                    title={e.title}
                    badge={countdownLabel(dayDiff(todayIso, e.startDate))}
                    sub={`${quiz ? 'Quiz' : 'Exam'} · ${dateRange(e)}${e.affectsClasses ? ' · Classes off' : ''}`}
                    onPressTo={linkTo(ROUTES.calendar)}
                    onBeforeGo={closeModal}
                  />
                );
              })}
            </Section>
          ) : null}

          {/* 4. Holidays */}
          {show('holidays') ? (
            <Section
              title="Holidays & breaks"
              count={holidays.length}
              link={headerLink(ROUTES.calendar, 'Calendar')}
              hidden={hiddenCount(holidays)}
              onMore={() => setTab('holidays')}
            >
              {preview(holidays).map((h) => (
                <InfoStrip
                  key={h.id}
                  tone={palettes.holiday}
                  icon={Sun}
                  title={h.title}
                  badge={countdownLabel(dayDiff(todayIso, h.startDate))}
                  sub={`${dateRange(h)} · ${plural(spanDays(h.startDate, h.endDate), 'day')} off`}
                  onPressTo={linkTo(ROUTES.calendar)}
                  onBeforeGo={closeModal}
                />
              ))}
            </Section>
          ) : null}

          {/* 5. Notices and CR updates */}
          {show('updates') ? (
            <Section
              title="Updates"
              count={updates.length}
              link={officialUpdates.length ? headerLink(ROUTES.official, 'Official') : null}
              hidden={hiddenCount(updates)}
              onMore={() => setTab('updates')}
            >
              {preview(updates).map(({ key, to, ...u }) => (
                <InfoStrip key={key} {...u} onPressTo={to ? linkTo(to) : null} onBeforeGo={closeModal} />
              ))}
              {officialUpdates.length > 0 && onReadAll && !vm.demo ? (
                <Button
                  variant="glass"
                  onPress={() => {
                    onReadAll();
                    closeModal();
                  }}
                >
                  Mark CR updates as read
                </Button>
              ) : null}
            </Section>
          ) : null}

          {!Object.values(has).some(Boolean) ? (
            <View style={[st.clearBox, card]}>
              <CheckCircle2 size={28} color={colors.okIcon} />
              <Text style={[st.pulseTitle, { color: colors.okFg }]}>All caught up</Text>
              <Text style={[st.stripSub, { color: colors.muted, textAlign: 'center' }]}>
                Nothing needs your attention right now.
              </Text>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  capitalize: { textTransform: 'capitalize' },

  /* collapsed card */
  barCard: { borderRadius: 16, borderWidth: HAIR, overflow: 'hidden' },
  barPress: { paddingHorizontal: 12, paddingVertical: 10, gap: 9 },
  barTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  barMeta: { fontSize: 12, lineHeight: 16, marginTop: 1 },
  openPill: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 30, paddingLeft: 10, paddingRight: 7, borderRadius: 999, borderWidth: HAIR },
  openText: { fontSize: 12, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  numBadge: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28, paddingLeft: 8, paddingRight: 4, paddingVertical: 3, borderRadius: 999, borderWidth: HAIR },
  moreBadge: { paddingRight: 8 },
  numBadgeLabel: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  numBadgeHint: { fontSize: 11.5, fontWeight: '600', opacity: 0.9 },
  countPill: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 11.5, fontWeight: '800' },

  connectBanner: { borderTopWidth: HAIR, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  connectIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  connectText: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0 },
  connectTitle: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  connectSub: { fontSize: 11.5, lineHeight: 16 },
  connectBtn: { marginLeft: 'auto', minHeight: 36, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4 },
  connectBtnText: { fontSize: 12.5, fontWeight: '700' },

  /* modal */
  modalBody: { gap: 18 },
  tabRow: { flexDirection: 'row', gap: 6, paddingRight: 4 },
  tabChip: { minHeight: 36, paddingHorizontal: 13, borderRadius: 999, borderWidth: HAIR, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabText: { fontSize: 13, fontWeight: '700' },
  tabCount: { fontSize: 11.5, fontWeight: '800' },

  pulseGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pulseBox: { flexGrow: 1, flexShrink: 1, flexBasis: 240, borderRadius: 14, borderWidth: HAIR, padding: 12, gap: 6 },
  pulseLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  pulseTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  pulseTag: { fontSize: 12, fontWeight: '600' },
  attHeadline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  attPct: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },

  section: { gap: 8 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28 },
  secTitle: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  secLabel: { flexShrink: 1, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  quickLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 4 },
  quickLinkText: { fontSize: 12.5, fontWeight: '700' },
  moreBtn: { minHeight: 36, borderRadius: 12, borderWidth: HAIR, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  moreText: { fontSize: 12.5, fontWeight: '700' },

  strip: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, borderRadius: 14, borderWidth: HAIR },
  stripFlat: { padding: 0, borderWidth: 0 },
  stripIcon: { width: 32, height: 32, borderRadius: 10, borderWidth: HAIR, alignItems: 'center', justifyContent: 'center' },
  stripTitle: { fontSize: 13.5, fontWeight: '700', lineHeight: 19 },
  stripSub: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  miniPill: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: HAIR },
  miniPillText: { fontSize: 11, fontWeight: '800' },
  chevron: { alignSelf: 'center' },

  actionCard: { borderRadius: 16, borderWidth: HAIR, padding: 10, gap: 10 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bulkBtn: { flex: 1, minWidth: 120, minHeight: 40, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: HAIR, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  bulkBtnText: { fontSize: 13, fontWeight: '700' },

  clearBox: { padding: 18, alignItems: 'center', gap: 6, borderRadius: 16, borderWidth: HAIR },
});
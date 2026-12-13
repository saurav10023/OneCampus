import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { Card, Meter, ROUTES, fmtShort, local, mins, toIso } from './Shared';

const HAIR = StyleSheet.hairlineWidth;
const DAY_MS = 86400000;
const CLOSE_MARGIN = 3;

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

const classCountdown = (targetMin, nowMin, isLive) => {
  if (isLive) {
    const left = Math.max(1, targetMin - nowMin);
    return left < 60 ? `${left}m left` : `${Math.floor(left / 60)}h ${left % 60 ? `${left % 60}m ` : ''}left`;
  }
  const wait = Math.max(1, targetMin - nowMin);
  return wait < 60 ? `In ${wait}m` : `In ${Math.floor(wait / 60)}h ${wait % 60 ? `${wait % 60}m` : ''}`.trim();
};

const subjectKey = (s) => String(s?.subjectId ?? s?.id ?? s?._id ?? s?.code ?? s?.name ?? '').toLowerCase();

const buildBrief = (vm, note) => {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayIso = vm.today?.date || toIso(now);
  const classes = vm.today?.classes || [];
  const activeToday = classes.filter((c) => c.status !== 'cancelled');

  const liveClass = activeToday.find((c) => c.start && c.end && mins(c.start) <= nowMin && nowMin < mins(c.end)) || null;
  const upcomingToday = activeToday.filter((c) => c.start && mins(c.start) > nowMin);
  const nextRaw = liveClass || vm.today?.nextClass || upcomingToday[0] || null;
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

    if (pct < t) {
      const need = t >= 100 ? null : Math.ceil((t * held - 100 * attended) / (100 - t));
      return {
        ...s,
        key: subjectKey(s),
        att: attended,
        t,
        pct,
        level: 'critical',
        scheduledToday,
        tip: need != null ? `Attend the next ${need} class${need === 1 ? '' : 'es'} in a row` : 'Target cannot be reached',
      };
    }
    const spare = Math.floor((100 * attended) / t - held);
    if (pct - t < CLOSE_MARGIN || spare === 0) {
      return {
        ...s,
        key: subjectKey(s),
        att: attended,
        t,
        pct,
        level: 'risk',
        scheduledToday,
        tip: spare === 0 ? "Don't skip the next class" : `${spare} skip${spare === 1 ? '' : 's'} left before target`,
      };
    }
    return { ...s, key: subjectKey(s), att: attended, t, pct, level: 'ok', scheduledToday, tip: `${spare} skips to spare` };
  });

  const criticalSubjects = classified
    .filter((s) => s.level === 'critical')
    .sort((a, b) => a.pct - a.t - (b.pct - b.t));
  const riskSubjects = classified
    .filter((s) => s.level === 'risk')
    .sort((a, b) => a.pct - a.t - (b.pct - b.t));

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
    quizzes.length +
    exams.length +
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
    holidays,
    campusEvents,
    criticalSubjects,
    riskSubjects,
    officialUpdates,
    joinableSchedule,
    overallLow: att && att.held > 0 && att.pct != null && att.pct < vm.target,
    totalActionCount,
  };
};

/* ---------- Visual building blocks ---------- */

const SectionLabel = ({ children, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={st.secHead}>
      <Text style={[st.secLabel, { color: colors.muted }]}>{children}</Text>
      {right}
    </View>
  );
};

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

/** Colored identification chip with crisp solid numeric pill for the collapsed bar. */
const NumberBadge = ({ icon: Icon, label, count, bg, line, fg, solid, solidFg = '#FFFFFF', hint }) => (
  <View style={[st.numBadge, { backgroundColor: bg, borderColor: line }]}>
    <Icon size={13} color={fg} />
    <Text style={[st.numBadgeLabel, { color: fg }]}>
      {label}
      {hint ? <Text style={st.numBadgeHint}> · {hint}</Text> : null}
    </Text>
    <View style={[st.numPill, { backgroundColor: solid }]}>
      <Text style={[st.numPillText, { color: solidFg }]}>{count}</Text>
    </View>
  </View>
);

const InfoStrip = ({ tone, icon: Icon, title, sub, badge, badgeTone, onPressTo, onBeforeGo }) => {
  const { colors } = useThemeTokens();
  const content = (
    <View style={[st.strip, { backgroundColor: tone.bg, borderColor: tone.line }]}>
      <View style={[st.stripBar, { backgroundColor: tone.solid }]} />
      <View style={[st.stripIcon, { backgroundColor: tone.iconBg || tone.bg }]}>
        <Icon size={16} color={tone.iconColor} />
      </View>
      <View style={st.flex}>
        <View style={st.stripTop}>
          <Text style={[st.stripTitle, { color: tone.fg }]}>{title}</Text>
          {badge ? (
            <View style={[st.miniPill, { backgroundColor: badgeTone?.bg || tone.solid }]}>
              <Text style={[st.miniPillText, { color: badgeTone?.fg || '#FFFFFF' }]}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {sub ? <Text style={[st.stripSub, { color: colors.body }]}>{sub}</Text> : null}
      </View>
      {onPressTo ? <ChevronRight size={15} color={tone.iconColor} /> : null}
    </View>
  );

  if (onPressTo) {
    return (
      <Link to={onPressTo} onPress={onBeforeGo} accessibilityRole="link">
        {content}
      </Link>
    );
  }
  return content;
};

/* ---------- Main component ---------- */

export default function StudentBriefBar({ vm, note, onBulkMark, onReadAll }) {
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('all');
  const [bulkBusy, setBulkBusy] = useState(null);

  const brief = useMemo(() => buildBrief(vm, note), [vm, note]);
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
    holidays,
    campusEvents,
    criticalSubjects,
    riskSubjects,
    officialUpdates,
    joinableSchedule,
    overallLow,
    totalActionCount,
  } = brief;

  const hasAcademicUrgent = criticalSubjects.length > 0 || riskSubjects.length > 0;
  const hasAssessments = quizzes.length > 0 || exams.length > 0;
  const hasHolidays = holidays.length > 0;
  const hasNotices =
    Boolean(note) ||
    todayEvents.length > 0 ||
    pendingToday.length > 0 ||
    backlogCount > 0 ||
    officialUpdates.length > 0 ||
    Boolean(joinableSchedule);

  const handleBulkMark = async (status) => {
    if (!onBulkMark || bulkBusy) return;
    setBulkBusy(status);
    try {
      await onBulkMark(status);
    } finally {
      setBulkBusy(null);
    }
  };

  // Hide only if there are literally no classes today, no attendance data, and no alerts/events.
  if (!nextFull && !vm.att?.held && !totalActionCount && !classesLeftToday) return null;

  const palettes = {
    bad: {
      bg: colors.badBg,
      line: colors.badLine,
      fg: colors.badFg,
      iconColor: colors.badIcon,
      solid: colors.badSolid,
      solidFg: '#FFFFFF',
    },
    warn: {
      bg: colors.warnBg,
      line: colors.warnLine,
      fg: colors.warnInk,
      iconColor: colors.warnIcon,
      solid: colors.warnSolid,
      solidFg: '#111113',
    },
    quiz: {
      bg: colors.violetBg,
      line: colors.violetLine,
      fg: colors.violetFg,
      iconColor: colors.violetIcon,
      solid: '#7C3AED',
      solidFg: '#FFFFFF',
    },
    exam: {
      bg: dark ? 'rgba(59, 130, 246, 0.16)' : colors.brandBg,
      line: dark ? 'rgba(96, 165, 250, 0.34)' : colors.brandLine,
      fg: dark ? '#93C5FD' : colors.brandFg,
      iconColor: dark ? '#60A5FA' : colors.accent,
      solid: colors.accent,
      solidFg: '#FFFFFF',
    },
    holiday: {
      bg: colors.okBg,
      line: colors.okLine,
      fg: colors.okFg,
      iconColor: colors.okIcon,
      solid: colors.okSolid,
      solidFg: '#111113',
    },
    info: {
      bg: colors.infoBg,
      line: colors.infoLine,
      fg: colors.infoFg,
      iconColor: colors.infoIcon,
      solid: colors.infoBtn || colors.infoSolid,
      solidFg: '#FFFFFF',
    },
  };

  const nextQuizDiff = quizzes[0] ? dayDiff(todayIso, quizzes[0].startDate) : null;
  const nextExamDiff = exams[0] ? dayDiff(todayIso, exams[0].startDate) : null;
  const nextHolidayDiff = holidays[0] ? dayDiff(todayIso, holidays[0].startDate) : null;

  const collapsedBadges = [];
  if (criticalSubjects.length > 0) {
    collapsedBadges.push({
      key: 'crit',
      ...palettes.bad,
      icon: XCircle,
      label: 'Critical',
      count: criticalSubjects.length,
    });
  } else if (riskSubjects.length > 0) {
    collapsedBadges.push({
      key: 'risk',
      ...palettes.warn,
      icon: AlertTriangle,
      label: 'At risk',
      count: riskSubjects.length,
    });
  }
  if (quizzes.length > 0) {
    collapsedBadges.push({
      key: 'quiz',
      ...palettes.quiz,
      icon: ClipboardCheck,
      label: 'Quiz',
      hint: countdownLabel(nextQuizDiff),
      count: quizzes.length,
    });
  }
  if (exams.length > 0) {
    collapsedBadges.push({
      key: 'exam',
      ...palettes.exam,
      icon: GraduationCap,
      label: 'Exam',
      hint: countdownLabel(nextExamDiff),
      count: exams.length,
    });
  }
  if (holidays.length > 0) {
    collapsedBadges.push({
      key: 'holiday',
      ...palettes.holiday,
      icon: Sun,
      label: 'Holiday',
      hint: countdownLabel(nextHolidayDiff),
      count: holidays.length,
    });
  }
  if (joinableSchedule) {
    collapsedBadges.push({
      key: 'connect',
      ...palettes.info,
      icon: Link2,
      label: 'Connect CR',
      count: 1,
    });
  }
  if (officialUpdates.length > 0) {
    collapsedBadges.push({
      key: 'cr',
      ...palettes.warn,
      icon: Megaphone,
      label: 'CR',
      count: officialUpdates.length,
    });
  }
  const totalUnmarkedCount = unmarkedPast.length + backlogCount;
  if (totalUnmarkedCount > 0) {
    collapsedBadges.push({
      key: 'unmarked',
      ...palettes.info,
      icon: Clock,
      label: 'Unmarked',
      hint: backlogCount > 0 ? '7d' : 'Today',
      count: totalUnmarkedCount,
    });
  }

  const joinableMeta = joinableSchedule
    ? [
        [joinableSchedule.semesterLabel, joinableSchedule.academicYear].filter(Boolean).join(', '),
        [joinableSchedule.branch, joinableSchedule.section && `Sec ${joinableSchedule.section}`].filter(Boolean).join(' '),
        joinableSchedule.subjectCount != null ? `${joinableSchedule.subjectCount} subj` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const heroClass = liveClass || nextFull;
  const heroTitle = liveClass
    ? `Now: ${liveClass.name || liveClass.code}`
    : nextFull
      ? `Up next: ${nextFull.name || nextFull.code}`
      : classesLeftToday > 0
        ? `${classesLeftToday} class${classesLeftToday === 1 ? '' : 'es'} left today`
        : 'All classes done today';
  const heroMeta = heroClass
    ? [
        liveClass && liveClass.end
          ? classCountdown(mins(liveClass.end), nowMin, true)
          : heroClass.start
            ? `${heroClass.start}${mins(heroClass.start) > nowMin ? ` · ${classCountdown(mins(heroClass.start), nowMin, false)}` : ''}`
            : null,
        heroClass.room,
      ]
        .filter(Boolean)
        .join(' · ')
    : totalActionCount > 0
      ? 'Tap to view quizzes, exams & alerts'
      : 'Everything looks clear';

  const att = vm.att;
  const attOk = att && (att.pct ?? 0) >= vm.target;

  const modalTabs = [
    ['all', 'All', totalActionCount],
    hasAssessments ? ['assessments', 'Quiz & Exam', quizzes.length + exams.length] : null,
    hasAcademicUrgent ? ['critical', 'Attendance', criticalSubjects.length + riskSubjects.length] : null,
    hasHolidays ? ['holidays', 'Holidays', holidays.length] : null,
    hasNotices
      ? [
          'notices',
          'Updates',
          officialUpdates.length +
            unmarkedPast.length +
            backlogCount +
            todayEvents.length +
            (note ? 1 : 0) +
            (joinableSchedule ? 1 : 0),
        ]
      : null,
  ].filter(Boolean);

  const activeTab = modalTabs.some(([k]) => k === tab) ? tab : 'all';
  const showSection = (key) => activeTab === 'all' || activeTab === key;
  const closeModal = () => setOpen(false);
  const goToOfficialConnect = () => {
    closeModal();
    navigate(ROUTES.official);
  };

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
          style={({ pressed }) => [
            st.barPress,
            pressed && { backgroundColor: dark ? 'rgba(255,255,255,0.06)' : colors.hover },
          ]}
        >
          <View style={st.barTop}>
            <View
              style={[
                st.barIcon,
                {
                  backgroundColor:
                    criticalSubjects.length > 0
                      ? palettes.bad.bg
                      : liveClass
                        ? palettes.holiday.bg
                        : colors.brandBg,
                },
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
              <Text numberOfLines={1} style={[st.barTitle, { color: colors.ink }]}>
                {heroTitle}
              </Text>
              <Text numberOfLines={1} style={[st.barMeta, { color: colors.muted }]}>
                {heroMeta}
              </Text>
            </View>

            <View style={[st.openPill, { backgroundColor: colors.inset, borderColor: colors.line }]}>
              <Text style={[st.openText, { color: colors.ink }]}>Brief</Text>
              <ChevronRight size={14} color={colors.muted} />
            </View>
          </View>

          <View style={st.badgeRow}>
            {collapsedBadges.length > 0 ? (
              collapsedBadges.map(({ key, ...badge }) => <NumberBadge key={key} {...badge} />)
            ) : (
              <View style={[st.numBadge, { backgroundColor: palettes.holiday.bg, borderColor: palettes.holiday.line }]}>
                <ShieldCheck size={13} color={palettes.holiday.iconColor} />
                <Text style={[st.numBadgeLabel, { color: palettes.holiday.fg }]}>All caught up · No urgent alerts</Text>
              </View>
            )}
          </View>
        </Pressable>

        {joinableSchedule ? (
          <View
            style={[
              st.connectBanner,
              {
                borderTopColor: palettes.info.line,
                backgroundColor: palettes.info.bg,
              },
            ]}
          >
            <View style={[st.connectIcon, { backgroundColor: dark ? 'rgba(56, 189, 248, 0.18)' : colors.surface }]}>
              <Link2 size={15} color={palettes.info.iconColor} />
            </View>
            <View style={st.flex}>
              <Text style={[st.connectTitle, { color: palettes.info.fg }]}>Official schedule ready to connect</Text>
              <Text style={[st.connectSub, { color: colors.body }]}>
                {joinableMeta || 'Matches your year, semester, branch & section'}
              </Text>
            </View>
            <Pressable
              onPress={goToOfficialConnect}
              accessibilityRole="button"
              accessibilityLabel="Connect official schedule"
              style={({ pressed }) => [
                st.connectBtn,
                { backgroundColor: dark ? '#F4F4F5' : colors.accent, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[st.connectBtnText, { color: dark ? '#111113' : '#FFFFFF' }]}>Connect</Text>
              <ArrowRight size={13} color={dark ? '#111113' : '#FFFFFF'} />
            </Pressable>
          </View>
        ) : null}
      </View>

      <Modal open={open} onClose={closeModal} title="Student Brief">
        <View style={st.modalBody}>
          {/* Filter tabs when there are multiple categories */}
          {modalTabs.length > 2 && (
            <View style={st.tabRow}>
              {modalTabs.map(([k, label, cnt]) => {
                const on = activeTab === k;
                const fg = on ? (dark ? '#111113' : '#FFFFFF') : colors.body;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setTab(k)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[
                      st.tabChip,
                      {
                        backgroundColor: on ? (dark ? '#F4F4F5' : colors.accent) : colors.inset,
                        borderColor: on ? 'transparent' : colors.line,
                      },
                    ]}
                  >
                    <Text style={[st.tabText, { color: fg }]}>
                      {label}
                      {cnt > 0 ? ` (${cnt})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Live / Up Next Class + Quick Attendance Meter */}
          {activeTab === 'all' && (heroClass || att) ? (
            <View style={st.pulseGrid}>
              {heroClass ? (
                <View style={[st.pulseBox, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                  <View style={st.stripTop}>
                    <Text style={[st.pulseLabel, { color: liveClass ? palettes.holiday.fg : colors.accentInk || colors.accentSoft }]}>
                      {liveClass ? 'HAPPENING NOW' : 'UP NEXT TODAY'}
                    </Text>
                    <Text style={[st.pulseTag, { color: colors.muted }]}>
                      {liveClass && liveClass.end
                        ? classCountdown(mins(liveClass.end), nowMin, true)
                        : heroClass.start
                          ? classCountdown(mins(heroClass.start), nowMin, false)
                          : ''}
                    </Text>
                  </View>
                  <Text style={[st.pulseTitle, { color: colors.ink }]}>{heroClass.name || heroClass.code}</Text>
                  <Text style={[st.stripSub, { color: colors.muted, textTransform: 'capitalize' }]}>
                    {[heroClass.start && heroClass.end ? `${heroClass.start}–${heroClass.end}` : heroClass.start, heroClass.type, heroClass.room]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              ) : null}

              {att ? (
                <View style={[st.pulseBox, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                  <View style={st.stripTop}>
                    <Text style={[st.pulseLabel, { color: colors.muted }]}>OVERALL ATTENDANCE</Text>
                    <Text style={[st.pulseTag, { color: colors.muted }]}>
                      {classesLeftToday > 0 ? `${classesLeftToday} class${classesLeftToday === 1 ? '' : 'es'} left` : 'Day complete'}
                    </Text>
                  </View>
                  <View style={st.attHeadline}>
                    <Text style={[st.attPct, { color: att.held === 0 ? colors.muted : attOk ? colors.okFg : colors.badFg }]}>
                      {att.pct == null ? '–' : `${Math.round(att.pct)}%`}
                    </Text>
                    <Text style={[st.stripSub, { color: colors.muted }]}>
                      {att.att}/{att.held} held · Target {vm.target}%
                    </Text>
                  </View>
                  <Meter value={att.pct ?? 0} marker={vm.target} color={attOk ? colors.okSolid : colors.badSolid} />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Quizzes & Exams (High Priority) */}
          {showSection('assessments') && (hasAssessments || activeTab === 'assessments') ? (
            <View style={st.section}>
              <SectionLabel right={!vm.demo ? <QuickLink to={ROUTES.calendar} label="Calendar" onBeforeGo={closeModal} /> : null}>
                Quizzes & exams ({quizzes.length + exams.length})
              </SectionLabel>
              {quizzes.map((q) => {
                const diff = dayDiff(todayIso, q.startDate);
                return (
                  <InfoStrip
                    key={q.id}
                    tone={palettes.quiz}
                    icon={ClipboardCheck}
                    title={q.title}
                    badge={countdownLabel(diff)}
                    sub={`Quiz · ${fmtShort(q.startDate)}${q.affectsClasses ? ' · Cancels classes' : ''}`}
                    onPressTo={vm.demo ? null : ROUTES.calendar}
                    onBeforeGo={closeModal}
                  />
                );
              })}
              {exams.map((ex) => {
                const diff = dayDiff(todayIso, ex.startDate);
                const range = ex.endDate !== ex.startDate ? `${fmtShort(ex.startDate)} – ${fmtShort(ex.endDate)}` : fmtShort(ex.startDate);
                return (
                  <InfoStrip
                    key={ex.id}
                    tone={palettes.exam}
                    icon={GraduationCap}
                    title={ex.title}
                    badge={countdownLabel(diff)}
                    sub={`Exam · ${range}${ex.affectsClasses ? ' · Regular classes off' : ''}`}
                    onPressTo={vm.demo ? null : ROUTES.calendar}
                    onBeforeGo={closeModal}
                  />
                );
              })}
            </View>
          ) : null}

          {/* Critical & At-Risk Classes */}
          {showSection('critical') && (hasAcademicUrgent || overallLow) ? (
            <View style={st.section}>
              <SectionLabel right={!vm.demo ? <QuickLink to={ROUTES.attendance} label="Attendance" onBeforeGo={closeModal} /> : null}>
                Critical & at-risk classes ({criticalSubjects.length + riskSubjects.length})
              </SectionLabel>
              {overallLow ? (
                <InfoStrip
                  tone={palettes.bad}
                  icon={TrendingDown}
                  title={`Overall attendance is ${Math.round(att.pct)}%`}
                  badge="Below target"
                  sub={`Target is ${vm.target}%. Focus on attending critical subjects first.`}
                />
              ) : null}
              {criticalSubjects.map((s) => (
                <InfoStrip
                  key={s.key}
                  tone={palettes.bad}
                  icon={XCircle}
                  title={`${s.name || s.code} · ${Math.round(s.pct)}%`}
                  badge={s.scheduledToday ? 'Today' : `${s.att}/${s.held}`}
                  sub={`${s.tip} (target ${s.t}%)`}
                  onPressTo={vm.demo ? null : ROUTES.attendance}
                  onBeforeGo={closeModal}
                />
              ))}
              {riskSubjects.map((s) => (
                <InfoStrip
                  key={s.key}
                  tone={palettes.warn}
                  icon={AlertTriangle}
                  title={`${s.name || s.code} · ${Math.round(s.pct)}%`}
                  badge={s.scheduledToday ? 'Today' : 'Close'}
                  sub={`${s.tip} (${s.att}/${s.held}, target ${s.t}%)`}
                  onPressTo={vm.demo ? null : ROUTES.attendance}
                  onBeforeGo={closeModal}
                />
              ))}
            </View>
          ) : null}

          {/* Next Holidays & Breaks */}
          {showSection('holidays') && hasHolidays ? (
            <View style={st.section}>
              <SectionLabel right={!vm.demo ? <QuickLink to={ROUTES.calendar} label="Calendar" onBeforeGo={closeModal} /> : null}>
                Next holidays & breaks ({holidays.length})
              </SectionLabel>
              {holidays.slice(0, 4).map((h) => {
                const diff = dayDiff(todayIso, h.startDate);
                const days = spanDays(h.startDate, h.endDate);
                const range = h.endDate !== h.startDate ? `${fmtShort(h.startDate)} – ${fmtShort(h.endDate)}` : fmtShort(h.startDate);
                return (
                  <InfoStrip
                    key={h.id}
                    tone={palettes.holiday}
                    icon={Sun}
                    title={h.title}
                    badge={countdownLabel(diff)}
                    sub={`${range} · ${days} day${days === 1 ? '' : 's'} off`}
                    onPressTo={vm.demo ? null : ROUTES.calendar}
                    onBeforeGo={closeModal}
                  />
                );
              })}
            </View>
          ) : null}

          {/* Action queue: Today's notices, unmarked classes, campus events, CR updates */}
          {showSection('notices') && (hasNotices || campusEvents.length > 0) ? (
            <View style={st.section}>
              <SectionLabel right={!vm.demo && officialUpdates.length ? <QuickLink to={ROUTES.official} label="Official" onBeforeGo={closeModal} /> : null}>
                Student notices & tasks
              </SectionLabel>
              {note ? <InfoStrip tone={palettes.bad} icon={BellRing} title={note} /> : null}
              {pendingToday.length > 0 ? (
                <View style={[st.actionCard, { backgroundColor: palettes.info.bg, borderColor: palettes.info.line }]}>
                  <InfoStrip
                    tone={palettes.info}
                    icon={Clock}
                    title={
                      unmarkedPast.length > 0
                        ? `${unmarkedPast.length} earlier · ${pendingToday.length} pending today`
                        : `${pendingToday.length} class${pendingToday.length === 1 ? '' : 'es'} pending today`
                    }
                    badge="Today"
                    sub={pendingToday.map((c) => c.code || c.name).slice(0, 4).join(', ')}
                  />
                  {onBulkMark ? (
                    <View style={st.actionRow}>
                      <Pressable
                        disabled={Boolean(bulkBusy)}
                        onPress={() => handleBulkMark('present')}
                        accessibilityRole="button"
                        accessibilityLabel={`Mark all ${pendingToday.length} pending classes today as present`}
                        style={({ pressed }) => [
                          st.bulkBtn,
                          {
                            backgroundColor: palettes.holiday.bg,
                            borderColor: palettes.holiday.line,
                            opacity: bulkBusy ? 0.6 : pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Check size={14} color={palettes.holiday.iconColor} />
                        <Text style={[st.bulkBtnText, { color: palettes.holiday.fg }]}>
                          {bulkBusy === 'present' ? 'Marking…' : 'All Present'}
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={Boolean(bulkBusy)}
                        onPress={() => handleBulkMark('absent')}
                        accessibilityRole="button"
                        accessibilityLabel={`Mark all ${pendingToday.length} pending classes today as absent`}
                        style={({ pressed }) => [
                          st.bulkBtn,
                          {
                            backgroundColor: palettes.bad.bg,
                            borderColor: palettes.bad.line,
                            opacity: bulkBusy ? 0.6 : pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <X size={14} color={palettes.bad.iconColor} />
                        <Text style={[st.bulkBtnText, { color: palettes.bad.fg }]}>
                          {bulkBusy === 'absent' ? 'Marking…' : 'All Absent'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {backlogCount > 0 ? (
                <View style={[st.actionCard, { backgroundColor: palettes.warn.bg, borderColor: palettes.warn.line }]}>
                  <InfoStrip
                    tone={palettes.warn}
                    icon={CalendarDays}
                    title={`${backlogCount} unmarked class${backlogCount === 1 ? '' : 'es'} in the last 7 days`}
                    badge="Backlog"
                    sub={
                      backlogDays
                        .slice(0, 4)
                        .map((d) => `${fmtShort(d.date)} (${d.classes.length})`)
                        .join(' · ') + (backlogDays.length > 4 ? ` · +${backlogDays.length - 4} more` : '')
                    }
                  />
                  {!vm.demo ? (
                    <Button
                      icon={CalendarDays}
                      onPress={() => {
                        closeModal();
                        navigate(ROUTES.calendar, { state: { focusDate: backlogDays[backlogDays.length - 1].date } });
                      }}
                    >
                      Review & mark on Calendar
                    </Button>
                  ) : null}
                </View>
              ) : null}
              {todayEvents.map((e) => (
                <InfoStrip
                  key={`tev-${e.id}`}
                  tone={palettes.warn}
                  icon={CalendarDays}
                  title={e.title}
                  badge="Today"
                  sub={e.affectsClasses ? 'Affected classes are cancelled today.' : e.type}
                />
              ))}
              {joinableSchedule ? (
                <View style={[st.connectModalCard, { backgroundColor: palettes.info.bg, borderColor: palettes.info.line }]}>
                  <InfoStrip
                    tone={palettes.info}
                    icon={Link2}
                    title="Official schedule available for your class"
                    badge="Ready"
                    sub={
                      joinableMeta
                        ? `${joinableMeta} — connect to auto-sync classes, quizzes, exams & holidays.`
                        : 'Matches your year, semester, branch & section. Connect to auto-sync updates.'
                    }
                  />
                  <Button icon={Link2} onPress={goToOfficialConnect}>
                    Connect official schedule
                  </Button>
                </View>
              ) : null}
              {officialUpdates.slice(0, 5).map((u, i) => (
                <InfoStrip
                  key={`off-${u.id || u._id || i}`}
                  tone={u.status === 'pending' ? palettes.warn : palettes.info}
                  icon={Megaphone}
                  title={typeof u.summary === 'string' ? u.summary : u.summary?.text || `A ${u.targetKind || 'schedule'} was ${u.change || 'updated'}.`}
                  badge={u.status === 'pending' ? 'Needs action' : 'CR'}
                  sub={u.status === 'pending' ? 'Open Official Schedule to confirm or dismiss.' : 'New official update from your CR.'}
                  onPressTo={vm.demo ? null : ROUTES.official}
                  onBeforeGo={closeModal}
                />
              ))}
              {campusEvents.slice(0, 2).map((ev) => (
                <InfoStrip
                  key={`cev-${ev.id}`}
                  tone={palettes.info}
                  icon={CalendarDays}
                  title={ev.title}
                  badge={countdownLabel(dayDiff(todayIso, ev.startDate))}
                  sub={fmtShort(ev.startDate)}
                  onPressTo={vm.demo ? null : ROUTES.calendar}
                  onBeforeGo={closeModal}
                />
              ))}
            </View>
          ) : null}

          {!totalActionCount && !hasAcademicUrgent && !hasAssessments && !hasHolidays && !hasNotices ? (
            <Card style={[st.clearBox, { backgroundColor: colors.inset }]}>
              <CheckCircle2 size={28} color={colors.okIcon} />
              <Text style={[st.pulseTitle, { color: colors.okFg }]}>All caught up</Text>
              <Text style={[st.stripSub, { color: colors.muted, textAlign: 'center' }]}>
                No quizzes, exams, critical subjects, or unread CR updates right now.
              </Text>
            </Card>
          ) : null}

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
        </View>
      </Modal>
    </>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  barCard: {
    borderRadius: 16,
    borderWidth: HAIR,
    overflow: 'hidden',
  },
  barPress: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 9,
  },
  connectBanner: {
    borderTopWidth: HAIR,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  connectIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectTitle: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  connectSub: { fontSize: 11.5, lineHeight: 16 },
  connectBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  connectBtnText: { fontSize: 12.5, fontWeight: '700' },
  connectModalCard: {
    borderRadius: 16,
    borderWidth: HAIR,
    padding: 8,
    gap: 8,
  },
  actionCard: {
    borderRadius: 16,
    borderWidth: HAIR,
    padding: 8,
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bulkBtn: {
    flex: 1,
    minWidth: 120,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: HAIR,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bulkBtnText: { fontSize: 13, fontWeight: '700' },
  barTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  barMeta: { fontSize: 12, lineHeight: 16, marginTop: 1 },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 30,
    paddingLeft: 10,
    paddingRight: 7,
    borderRadius: 999,
    borderWidth: HAIR,
  },
  openText: { fontSize: 12, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  numBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 28,
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: HAIR,
  },
  numBadgeLabel: { fontSize: 12, fontWeight: '700' },
  numBadgeHint: { fontSize: 11.5, fontWeight: '600', opacity: 0.9 },
  numPill: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numPillText: { fontSize: 11.5, fontWeight: '800' },

  modalBody: { gap: 16 },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tabChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: HAIR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontSize: 12.5, fontWeight: '700' },

  pulseGrid: { gap: 8 },
  pulseBox: { borderRadius: 14, borderWidth: HAIR, padding: 12, gap: 6 },
  pulseLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  pulseTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  pulseTag: { fontSize: 12, fontWeight: '600' },
  attHeadline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  attPct: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },

  section: { gap: 8 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  secLabel: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  quickLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, paddingHorizontal: 4 },
  quickLinkText: { fontSize: 12.5, fontWeight: '700' },

  strip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 13,
    paddingRight: 10,
    borderRadius: 14,
    borderWidth: HAIR,
    overflow: 'hidden',
  },
  stripBar: { position: 'absolute', left: 0, top: 8, bottom: 8, width: 3.5, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  stripIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stripTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  stripTitle: { flexShrink: 1, fontSize: 13.5, fontWeight: '700', lineHeight: 19 },
  stripSub: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  miniPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  miniPillText: { fontSize: 11, fontWeight: '800' },
  clearBox: { padding: 18, alignItems: 'center', gap: 6, borderRadius: 16 },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Layers, LayoutDashboard, Moon, RefreshCw, Sun, Sunrise, Sunset } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useNavigate } from '@/lib/router';
import { usePullToRefresh, useScroll } from '@/ScrollToTop';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { useThemeTokens } from '@/styles/darkTheme';
import { GlassCard } from '@/components/Glass';
import { ROUTES, fmtLong, greeting, toIso } from '@/components/home/Shared';
import { useLive } from '@/components/home/useHomeData';
import DashboardView from '@/components/home/DashboardView';
import HomeLoader from '@/components/home/HomeLoader';
import Landing from '@/components/home/Landing';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';

/* Smoked obsidian card in dark mode, clean clay card in light mode */
const cardSurface = (colors, dark) => ({
  borderWidth: 1,
  backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

/* Inset control surface (matches Frontend --inset + --line) */
const surface = (colors, dark, pressed, soft = false) => ({
  borderWidth: 1,
  backgroundColor: pressed ? colors.hover : colors.inset,
  borderColor: soft ? colors.lineSoft : colors.line,
});

const DayIcon = ({ size = 14 }) => {
  const h = new Date().getHours();
  const [Icon, color] =
    h < 5 ? [Moon, '#A1A1AA'] : h < 12 ? [Sunrise, '#F59E0B'] : h < 17 ? [Sun, '#F59E0B'] : h < 20 ? [Sunset, '#F97316'] : [Moon, '#A1A1AA'];
  return <Icon size={size} color={color} />;
};

const LiveDashboard = ({ vm, ...rest }) => {
  const remaining = useRemainingClasses(vm.setup, {
    subjects: vm.att?.subjects,
    enabled: Boolean(vm.setup?._id && !vm.demo),
  });
  return <DashboardView vm={vm} remaining={remaining} {...rest} />;
};

const ActionLink = ({ to, icon: Icon, label, color }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Link to={to} accessibilityRole="link" style={StyleSheet.flatten([s.action, surface(colors, dark)])}>
      <View style={[s.actionIcon, { backgroundColor: dark ? 'rgba(255,255,255,0.06)' : colors.surface }]}>
        <Icon size={16} color={color} strokeWidth={2.2} />
      </View>
      <Text style={[s.actionText, { color: colors.ink }]} numberOfLines={1}>{label}</Text>
    </Link>
  );
};

const LiveHome = ({ user }) => {
  const { colors, dark } = useThemeTokens();
  const { width } = useWindowDimensions();
  const ultraNarrow = width < 330;
  const navigate = useNavigate();
  const { scrollToRef } = useScroll();

  const live = useLive(true);
  const vm = live.vm;
  const first = (user.fullName || user.username || 'there').split(' ')[0];
  const brand = colors.accent || '#3B82F6';

  const scheduleSectionRef = useRef(null);
  const liveDashYRef = useRef(0);
  const scheduleYRef = useRef(0);
  const highlightTimerRef = useRef(null);
  const [markFocusSignal, setMarkFocusSignal] = useState(0);
  const [markHighlighted, setMarkHighlighted] = useState(false);

  const { reload } = live;
  const forceReload = useCallback(() => reload({ force: true }), [reload]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  usePullToRefresh(forceReload);

  useEffect(
    () => () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    },
    [],
  );

  const todayStats = useMemo(() => {
    const classes = Array.isArray(vm?.today?.classes) ? vm.today.classes : [];
    const active = classes.filter(
      (c) => c && c.lock !== 'official_cancellation' && c.lock !== 'outside_range',
    );
    const pending = active.filter((c) => !c.status || c.status === 'pending').length;
    return { total: active.length, pending };
  }, [vm?.today?.classes]);

  const handleMarkClass = useCallback(() => {
    if (vm?.today) {
      setMarkFocusSignal((n) => n + 1);
      setMarkHighlighted(true);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setMarkHighlighted(false), 1600);
      if (typeof highlightTimerRef.current.unref === 'function') highlightTimerRef.current.unref();

      const fallbackY = 12 + liveDashYRef.current + scheduleYRef.current;
      scrollToRef(scheduleSectionRef, -10, fallbackY);
    } else {
      navigate('/dashboard?focus=mark');
    }
  }, [vm?.today, scrollToRef, navigate]);

  if (live.noSetup) {
    return <Navigate to={live.redirectTo || (live.hasSetups ? '/setups' : '/onboarding/setup')} replace />;
  }

  const markBg = dark ? '#F4F4F5' : colors.accent || '#4F46E5';
  const markFg = dark ? '#111113' : '#FFFFFF';
  const badgeBg = dark ? 'rgba(17,17,19,0.10)' : 'rgba(255,255,255,0.22)';

  return (
    <View style={s.root}>
      <View style={[s.header, cardSurface(colors, dark)]}>
        <View style={s.identity}>
          <View style={[s.avatar, { backgroundColor: dark ? '#F4F4F5' : brand }]}>
            <Text style={[s.avatarText, { color: dark ? '#111113' : '#FFFFFF' }]}>{first.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={s.flex}>
            <View style={s.dateRow}>
              <DayIcon />
              <Text style={[s.date, { color: colors.muted }]} numberOfLines={1}>
                {fmtLong(vm?.today?.date || toIso(new Date()))}
              </Text>
            </View>
            <Text style={[s.greet, { color: colors.ink }]} numberOfLines={1}>{greeting()}, {first}</Text>
          </View>
          <Pressable onPress={forceReload} hitSlop={4} accessibilityRole="button" accessibilityLabel="Refresh"
            style={({ pressed }) => [s.iconBtn, surface(colors, dark, pressed)]}>
            <RefreshCw size={17} color={colors.ink} />
          </Pressable>
        </View>

        {vm ? (
          <View style={[s.setup, surface(colors, dark, false, true)]}>
            <View style={[s.dot, { backgroundColor: colors.okSolid }]} />
            <Text style={[s.setupText, s.flex, { color: colors.body }]} numberOfLines={1}>{vm.setup.name}</Text>
            <Text style={[s.target, { color: colors.accentSoft }]}>Target {vm.target}%</Text>
          </View>
        ) : null}

        <View style={[s.actions, ultraNarrow && s.actionsStack]}>
          <ActionLink
            to={vm ? ROUTES.dashboard : '/setups'}
            icon={vm ? LayoutDashboard : Layers}
            label={vm ? 'Dashboard' : 'Open setups'}
            color={colors.accentSoft}
          />
          {vm ? (
            <Pressable
              onPress={handleMarkClass}
              accessibilityRole="button"
              accessibilityLabel={
                todayStats.pending > 0
                  ? `Mark class, ${todayStats.pending} left today`
                  : 'Mark class'
              }
              style={({ pressed }) => [
                s.action,
                s.markAction,
                {
                  backgroundColor: markBg,
                  opacity: pressed ? 0.88 : 1,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <View style={[s.actionIcon, { backgroundColor: badgeBg }]}>
                <ClipboardCheck size={16} color={markFg} strokeWidth={2.3} />
              </View>
              <Text style={[s.actionText, s.markActionText, { color: markFg }]} numberOfLines={1}>
                Mark class
              </Text>
              {todayStats.pending > 0 ? (
                <View style={[s.markPill, { backgroundColor: badgeBg }]}>
                  <Text style={[s.markPillText, { color: markFg }]}>
                    {todayStats.pending} left
                  </Text>
                </View>
              ) : todayStats.total > 0 ? (
                <View style={[s.markPill, { backgroundColor: badgeBg }]}>
                  <CheckCircle2 size={11} color={markFg} />
                  <Text style={[s.markPillText, { color: markFg }]}>Done</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
        </View>
      </View>

      {vm?.setup ? (
        <SetupEndedPrompt setup={vm.setup} onArchived={forceReload} onDeleted={forceReload} />
      ) : null}

      {live.loading && !vm ? <HomeLoader /> : null}

      {live.error ? (
        <GlassCard radius={22}>
          <View style={[s.errorBox, !dark && { backgroundColor: colors.badBg }]}>
            <View style={[s.errorEdge, { backgroundColor: colors.badSolid || colors.badIcon }]} />
            <View style={s.errorRow}>
              <AlertTriangle size={18} color={colors.badIcon || colors.badFg} />
              <View style={s.flex}>
                <Text style={[s.errorTitle, { color: colors.ink }]}>Couldn't load your home page</Text>
                <Text style={[s.errorText, { color: colors.muted }]}>
                  {String(live.error).replace(/[.\s]+$/, '')}. If the server was asleep, it can take up to a minute to wake up.
                </Text>
              </View>
            </View>
            <Pressable onPress={forceReload} accessibilityRole="button" accessibilityLabel="Try again"
              style={({ pressed }) => [s.retry, surface(colors, dark, pressed)]}>
              <RefreshCw size={14} color={colors.ink} />
              <Text style={[s.setupText, { color: colors.ink }]}>Try again</Text>
            </Pressable>
          </View>
        </GlassCard>
      ) : null}

      {vm ? (
        <View onLayout={(e) => { liveDashYRef.current = e.nativeEvent.layout.y; }}>
          <LiveDashboard
            vm={vm}
            note={live.note}
            onMark={live.mark}
            onBulkMark={live.bulkMarkToday}
            onReadAll={live.readAll}
            onLoadDay={live.loadDay}
            scheduleSectionRef={scheduleSectionRef}
            onScheduleLayout={(y) => { scheduleYRef.current = y; }}
            markFocusSignal={markFocusSignal}
            markHighlighted={markHighlighted}
          />
        </View>
      ) : null}
    </View>
  );
};

export default function Home() {
  const { user, loading } = useAuth();
  const { colors } = useThemeTokens();

  return (
    <View style={[s.page, { backgroundColor: colors.page }]}>
      {user ? <LiveHome key={user._id} user={user} /> : loading ? <HomeLoader mode="session" /> : <Landing />}
    </View>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 32 },
  root: { gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  header: { borderRadius: 22, padding: 16, gap: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '800' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  date: { fontSize: 12, fontWeight: '500' },
  greet: { fontSize: 21, fontWeight: '800', letterSpacing: -0.4, marginTop: 1 },
  iconBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38, paddingHorizontal: 12, borderRadius: 12 },
  setupText: { fontSize: 13, fontWeight: '600' },
  target: { fontSize: 12.5, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  actions: { flexDirection: 'row', gap: 8 },
  actionsStack: { flexDirection: 'column' },
  action: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 12, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  actionText: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  markAction: { borderWidth: 0 },
  markActionText: { fontWeight: '700' },
  markPill: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  markPillText: { fontSize: 10.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  errorBox: { padding: 16, gap: 10, borderRadius: 22, overflow: 'hidden' },
  errorEdge: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3 },
  errorRow: { flexDirection: 'row', gap: 9 },
  errorTitle: { fontSize: 13.5, fontWeight: '700' },
  errorText: { fontSize: 12, lineHeight: 17, marginTop: 3 },
  retry: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 12 },
});
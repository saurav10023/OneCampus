import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AlertTriangle, Check, ClipboardCheck, Layers, LayoutDashboard, Moon, RefreshCw, Sun, Sunrise, Sunset } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate } from '@/lib/router';
import { usePullToRefresh, useScroll } from '@/ScrollToTop';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { useThemeTokens } from '@/styles/darkTheme';
import { GlassCard } from '@/components/Glass';
import { ROUTES, fmtLong, greeting, toIso } from '@/components/home/Shared';
import { useLive } from '@/components/home/useHomeData';
import DashboardView from '@/components/home/DashboardView';
import HomeLoader from '@/components/home/HomeLoader';
import Landing from '@/components/home/Landing';
import NoSetupNavigator from '@/components/NoSetupNavigator';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import SyncStatusPill from '@/components/SyncStatusPill';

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

const DayIcon = ({ size = 13 }) => {
  const h = new Date().getHours();
  const [Icon, color] =
    h < 5 ? [Moon, '#A1A1AA'] : h < 12 ? [Sunrise, '#F59E0B'] : h < 17 ? [Sun, '#F59E0B'] : h < 20 ? [Sunset, '#F97316'] : [Moon, '#A1A1AA'];
  return <Icon size={size} color={color} />;
};

const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      ?.then((v) => {
        if (alive) setReduce(Boolean(v));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => {
      if (alive) setReduce(Boolean(v));
    });
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduce;
};

/* Glides to the end and back, only when the text does not fit */
const Marquee = ({ text, style }) => {
  const reduce = useReduceMotion();
  const x = useRef(new Animated.Value(0)).current;
  const [boxWidth, setBoxWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const overflow = boxWidth ? Math.ceil(textWidth - boxWidth) : 0;

  useEffect(() => {
    x.setValue(0);
    if (reduce || overflow <= 1) return undefined;
    const slide = (toValue) =>
      Animated.timing(x, {
        toValue,
        duration: Math.max(1400, overflow * 32),
        delay: 1600,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([slide(-(overflow + 2)), slide(0)]));
    loop.start();
    return () => loop.stop();
  }, [overflow, reduce, text, x]);

  // With reduced motion, wrap instead of moving
  if (reduce) return <Text style={style}>{text}</Text>;

  return (
    <View accessible accessibilityRole="header" accessibilityLabel={text}
      onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}>
      {/* A horizontal ScrollView lets the text take its full natural width */}
      <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false}>
        <Animated.View style={{ transform: [{ translateX: x }] }}>
          <Text style={style} numberOfLines={1} onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}>
            {text}
          </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
};

const LiveDashboard = ({ vm, ...rest }) => {
  const remaining = useRemainingClasses(vm.setup, {
    subjects: vm.att?.subjects,
    enabled: Boolean(vm.setup?._id && !vm.demo),
  });
  return <DashboardView vm={vm} remaining={remaining} {...rest} />;
};

const ActionLink = ({ to, icon: Icon, label }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Link to={to} accessibilityRole="link" style={StyleSheet.flatten([s.action, s.flex, surface(colors, dark)])}>
      <Icon size={16} color={colors.accent} strokeWidth={2.2} />
      <Text style={[s.actionText, { color: colors.ink }]} numberOfLines={1}>{label}</Text>
    </Link>
  );
};

/* Solid button with a small red count, or a green tick when all are marked */
const MarkButton = ({ pending, total, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const pop = useRef(new Animated.Value(0)).current;
  const done = !pending && total > 0;
  const fg = dark ? '#111113' : '#FFFFFF';

  useEffect(() => {
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [pending, done, pop]);

  return (
    <View style={s.flex}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={pending ? `Mark class, ${pending} left today` : done ? 'Mark class, all marked' : 'Mark class'}
        style={({ pressed }) => [
          s.action,
          {
            backgroundColor: dark ? '#F4F4F5' : colors.accent || '#4F46E5',
            opacity: pressed ? 0.88 : 1,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}
      >
        <ClipboardCheck size={16} color={fg} strokeWidth={2.3} />
        <Text style={[s.actionText, { color: fg }]} numberOfLines={1}>Mark class</Text>
      </Pressable>

      {pending > 0 || done ? (
        <Animated.View
          pointerEvents="none"
          style={[
            s.badge,
            {
              backgroundColor: done ? '#16A34A' : '#DC2626',
              borderColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
              transform: [{ scale: pop }],
            },
          ]}
        >
          {done ? (
            <Check size={10} color="#FFFFFF" strokeWidth={3.5} />
          ) : (
            <Text style={s.badgeText}>{pending > 99 ? '99+' : pending}</Text>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
};

const LiveHome = ({ user }) => {
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const { scrollToRef } = useScroll();

  const live = useLive(true);
  const vm = live.vm;
  const first = (user.fullName || user.username || 'there').trim().split(/\s+/)[0];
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
              <Text style={[s.date, { color: colors.muted, flexShrink: 1 }]} numberOfLines={1}>
                {fmtLong(vm?.today?.date || toIso(new Date()))}
              </Text>
              <SyncStatusPill
                syncing={live.syncing}
                offline={live.offline}
                queuedCount={live.queuedCount}
                flushing={live.flushing}
                onRetry={forceReload}
              />
            </View>
            <Marquee text={`${greeting()}, ${first}`} style={[s.greet, { color: colors.ink }]} />
          </View>
          <Pressable onPress={forceReload} hitSlop={6} accessibilityRole="button" accessibilityLabel="Refresh"
            style={({ pressed }) => [s.iconBtn, surface(colors, dark, pressed)]}>
            <RefreshCw size={16} color={colors.ink} />
          </Pressable>
        </View>

        {vm ? (
          <>
            <View style={[s.setup, surface(colors, dark, false, true)]}>
              <View style={[s.dot, { backgroundColor: colors.okSolid }]} />
              <Text style={[s.setupText, s.flex, { color: colors.body }]} numberOfLines={1}>{vm.setup.name}</Text>
              <Text style={[s.target, { color: colors.accentInk || colors.accent }]}>Target {vm.target}%</Text>
            </View>

            <View style={s.actions}>
              <ActionLink to={ROUTES.dashboard} icon={LayoutDashboard} label="Dashboard" />
              <MarkButton pending={todayStats.pending} total={todayStats.total} onPress={handleMarkClass} />
            </View>
          </>
        ) : !live.noSetup ? (
          <View style={s.actions}>
            <ActionLink to="/setups" icon={Layers} label="Open setups" />
          </View>
        ) : null}
      </View>

      {vm?.setup ? (
        <SetupEndedPrompt setup={vm.setup} onArchived={forceReload} onDeleted={forceReload} />
      ) : null}

      {live.loading && !vm ? <HomeLoader /> : null}

      {!live.loading && !vm && !live.error ? (
        <NoSetupNavigator
          hasSetups={live.hasSetups}
          setupsCount={live.setupsCount}
          archivedCount={live.archivedCount}
          activatableCount={live.activatableCount}
          onRefresh={forceReload}
          refreshing={live.loading}
          user={user}
        />
      ) : null}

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
  root: { gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  header: { borderRadius: 20, padding: 14, gap: 10 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800' },
  dateRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  date: { fontSize: 11.5, fontWeight: '500' },
  greet: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, marginTop: 1 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingHorizontal: 11, borderRadius: 11 },
  setupText: { fontSize: 12.5, fontWeight: '600' },
  target: { fontSize: 12, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  actions: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 440, alignSelf: 'flex-end' },
  action: { height: 42, paddingHorizontal: 10, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionText: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  badge: {
    position: 'absolute', top: -6, right: -4, minWidth: 19, height: 19, borderRadius: 10,
    borderWidth: 2, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  errorBox: { padding: 16, gap: 10, borderRadius: 22, overflow: 'hidden' },
  errorEdge: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3 },
  errorRow: { flexDirection: 'row', gap: 9 },
  errorTitle: { fontSize: 13.5, fontWeight: '700' },
  errorText: { fontSize: 12, lineHeight: 17, marginTop: 3 },
  retry: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 12 },
});
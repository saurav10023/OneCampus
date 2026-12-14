import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AlertTriangle, Layers, LayoutDashboard, Megaphone, Moon, RefreshCw, Sun, Sunrise, Sunset } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { useThemeTokens } from '@/styles/darkTheme';
import { GlassCard } from '@/components/Glass';
import { ROUTES, fmtLong, greeting, toIso } from '@/components/home/Shared';
import { useLive } from '@/components/home/useHomeData';
import DashboardView from '@/components/home/DashboardView';
import HomeLoader from '@/components/home/HomeLoader';
import Landing from '@/components/home/Landing';

const HAIR = StyleSheet.hairlineWidth;

/* Same neutral glass as the onboarding header and forms */
const surface = (colors, dark, pressed) => ({
  borderWidth: HAIR,
  backgroundColor: dark ? `rgba(255,255,255,${pressed ? 0.1 : 0.065})` : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.20)' } : {}),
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
      <View style={[s.actionIcon, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : colors.inset }]}>
        <Icon size={16} color={dark ? colors.ink : color} strokeWidth={2.2} />
      </View>
      <Text style={[s.actionText, { color: colors.ink }]} numberOfLines={1}>{label}</Text>
    </Link>
  );
};

const LiveHome = ({ user }) => {
  const { colors, dark } = useThemeTokens();
  const live = useLive(true);
  const vm = live.vm;
  const first = (user.fullName || user.username || 'there').split(' ')[0];
  const brand = colors.accent || '#3B82F6';

  const { reload } = live;
  const forceReload = useCallback(() => reload({ force: true }), [reload]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  usePullToRefresh(forceReload);

  if (live.noSetup) {
    return <Navigate to={live.redirectTo || (live.hasSetups ? '/setups' : '/onboarding/setup')} replace />;
  }

  return (
    <View style={s.root}>
      <View style={[s.header, surface(colors, dark)]}>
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
          <View style={[s.setup, surface(colors, dark)]}>
            <View style={[s.dot, { backgroundColor: colors.okSolid }]} />
            <Text style={[s.setupText, s.flex, { color: colors.body }]} numberOfLines={1}>{vm.setup.name}</Text>
            <Text style={[s.target, { color: dark ? colors.ink : brand }]}>Target {vm.target}%</Text>
          </View>
        ) : null}

        <View style={s.actions}>
          <ActionLink
            to={vm ? ROUTES.dashboard : '/setups'}
            icon={vm ? LayoutDashboard : Layers}
            label={vm ? 'Dashboard' : 'Open setups'}
            color={brand}
          />
          {vm && (vm.cr || user.role === 'admin') ? (
            <ActionLink to={ROUTES.crStudio} icon={Megaphone} label="CR Studio" color={colors.violetIcon} />
          ) : null}
        </View>
      </View>

      {live.loading && !vm ? <HomeLoader /> : null}

      {live.error ? (
        <GlassCard radius={14}>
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
        <LiveDashboard
          vm={vm}
          note={live.note}
          onMark={live.mark}
          onBulkMark={live.bulkMarkToday}
          onReadAll={live.readAll}
          onLoadDay={live.loadDay}
        />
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
  page: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 32 },
  root: { gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  header: { borderRadius: 14, padding: 12, gap: 10 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  date: { fontSize: 11.5, fontWeight: '500' },
  greet: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, marginTop: 1 },
  iconBtn: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingHorizontal: 11, borderRadius: 10 },
  setupText: { fontSize: 12.5, fontWeight: '700' },
  target: { fontSize: 12, fontWeight: '800' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  actionText: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  errorBox: { padding: 12, gap: 10, borderRadius: 14, overflow: 'hidden' },
  errorEdge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3 },
  errorRow: { flexDirection: 'row', gap: 9 },
  errorTitle: { fontSize: 13, fontWeight: '700' },
  errorText: { fontSize: 11.5, lineHeight: 16, marginTop: 3 },
  retry: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 10 },
});
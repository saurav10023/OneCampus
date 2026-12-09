import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Layers, LayoutDashboard, Megaphone, Moon, RefreshCw, Sun, Sunrise, Sunset } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate } from '@/lib/router';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { useThemeTokens } from '@/styles/darkTheme';
import { Card, ROUTES, fmtLong, greeting, toIso } from '@/components/home/Shared';
import { useLive } from '@/components/home/useHomeData';
import DashboardView from '@/components/home/DashboardView';
import Landing from '@/components/home/Landing';

const HAIR = StyleSheet.hairlineWidth;

const Skeleton = ({ colors }) => (
  <View style={{ gap: 12 }}>
    {[48, 120, 220, 120].map((h, i) => (
      <View
        key={i}
        style={{
          height: h,
          width: i === 0 ? 220 : undefined,
          borderRadius: i === 0 ? 14 : 18,
          backgroundColor: colors.surface,
          borderWidth: HAIR,
          borderColor: colors.line,
          opacity: 1 - i * 0.18,
        }}
      />
    ))}
  </View>
);

const DayIcon = ({ color }) => {
  const h = new Date().getHours();
  const Icon = h < 5 ? Moon : h < 12 ? Sunrise : h < 17 ? Sun : h < 20 ? Sunset : Moon;
  return <Icon size={14} color={color} />;
};

const LiveDashboard = ({ vm, ...rest }) => {
  const remaining = useRemainingClasses(vm.setup);
  return <DashboardView vm={vm} remaining={remaining} {...rest} />;
};

const ActionLink = ({ to, icon: Icon, label, primary }) => {
  const { colors } = useThemeTokens();
  const fg = primary ? '#FFFFFF' : colors.ink;
  return (
    <Link
      to={to}
      accessibilityRole="link"
      style={[
        s.action,
        primary
          ? { backgroundColor: colors.accent }
          : { backgroundColor: colors.surface, borderWidth: HAIR, borderColor: colors.line },
      ]}
    >
      <Icon size={16} color={primary ? '#FFFFFF' : colors.accent} />
      <Text style={[s.actionText, { color: fg }]} numberOfLines={1}>{label}</Text>
    </Link>
  );
};

const LiveHome = ({ user }) => {
  const { colors } = useThemeTokens();
  const live = useLive(true);
  const vm = live.vm;
  const first = (user.fullName || user.username || 'there').split(' ')[0];

  const { reload } = live;
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  if (live.noSetup) {
    return <Navigate to={live.redirectTo || (live.hasSetups ? '/setups' : '/onboarding/setup')} replace />;
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 14 }}>
        <View style={s.identity}>
          <View style={[s.avatar, { backgroundColor: colors.brandBg }]}>
            <Text style={[s.avatarText, { color: colors.brandFg }]}>{first.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={s.dateRow}>
              <DayIcon color={colors.muted} />
              <Text style={[s.date, { color: colors.muted }]} numberOfLines={1}>
                {fmtLong(vm?.today?.date || toIso(new Date()))}
              </Text>
            </View>
            <Text style={[s.greet, { color: colors.ink }]} numberOfLines={1}>
              {greeting()}
            </Text>
          </View>
          <Pressable
            onPress={reload}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
            style={({ pressed }) => [s.iconBtn, { backgroundColor: pressed ? colors.line : colors.inset }]}
          >
            <RefreshCw size={17} color={colors.ink} />
          </Pressable>
        </View>

        {vm ? (
          <View style={[s.chip, { backgroundColor: colors.inset, borderColor: colors.line }]}>
            <View style={[s.dot, { backgroundColor: colors.okSolid }]} />
            <Text style={[s.chipText, { color: colors.body, flexShrink: 1 }]} numberOfLines={1}>{vm.setup.name}</Text>
            <Text style={{ color: colors.faint }}>/</Text>
            <Text style={[s.chipText, { color: colors.body, fontWeight: '600' }]}>Target {vm.target}%</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <ActionLink
            to={vm ? ROUTES.dashboard : '/setups'}
            icon={vm ? LayoutDashboard : Layers}
            label={vm ? 'Dashboard' : 'Open setups'}
          />
          {vm ? (
            <ActionLink
              primary
              to={vm.cr ? ROUTES.crStudio : ROUTES.crRequest}
              icon={Megaphone}
              label={vm.cr ? 'CR Studio' : 'Become a CR'}
            />
          ) : null}
        </View>
      </View>

      {live.loading && !vm ? <Skeleton colors={colors} /> : null}

      {live.error ? (
        <Card style={{ padding: 16, gap: 10, borderColor: colors.badLine, backgroundColor: colors.badBg }}>
          <View>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>Couldn't load your home page</Text>
            <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: 4 }}>
              {live.error}. If the server was asleep, it can take up to a minute to wake up.
            </Text>
          </View>
          <Pressable
            onPress={live.reload}
            accessibilityRole="button"
            style={({ pressed }) => [s.retry, { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line }]}
          >
            <RefreshCw size={14} color={colors.ink} />
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>Try again</Text>
          </Pressable>
        </Card>
      ) : null}

      {vm ? (
        <LiveDashboard vm={vm} note={live.note} onMark={live.mark} onReadAll={live.readAll} onLoadDay={live.loadDay} />
      ) : null}
    </View>
  );
};

export default function Home() {
  const { user, loading } = useAuth();
  const { colors } = useThemeTokens();

  return (
    <View style={s.page}>
      {user ? <LiveHome key={user._id} user={user} /> : loading ? <Skeleton colors={colors} /> : <Landing />}
    </View>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '700' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  date: { fontSize: 12, fontWeight: '500' },
  greet: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 1 },
  iconBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    maxWidth: '100%',
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: HAIR,
  },
  chipText: { fontSize: 12.5, fontWeight: '500' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  action: { flex: 1, height: 46, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionText: { fontSize: 14.5, fontWeight: '600' },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: HAIR,
  },
});
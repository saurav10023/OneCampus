import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ArrowRight,
  CalendarDays,
  LayoutDashboard,
  Megaphone,
  Moon,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link } from '@/lib/router';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { useThemeTokens } from '@/styles/darkTheme';
import { Card, ROUTES, fmtLong, greeting, toIso } from '@/components/home/Shared';
import { useLive } from '@/components/home/useHomeData';
import DashboardView from '@/components/home/DashboardView';
import Landing from '@/components/home/Landing';

const Skeleton = ({ colors }) => (
  <View style={styles.skelWrap}>
    <View style={[styles.skelBar, { backgroundColor: colors.surface, borderColor: colors.line, width: 220, height: 48 }]} />
    <View style={[styles.skelBar, { backgroundColor: colors.surface, borderColor: colors.line, height: 140 }]} />
    <View style={[styles.skelBar, { backgroundColor: colors.surface, borderColor: colors.line, height: 220 }]} />
    <View style={[styles.skelBar, { backgroundColor: colors.surface, borderColor: colors.line, height: 140 }]} />
  </View>
);

const DayIcon = ({ color }) => {
  const h = new Date().getHours();
  const Icon = h < 5 ? Moon : h < 12 ? Sunrise : h < 17 ? Sun : h < 20 ? Sunset : Moon;
  return <Icon size={15} color={color} />;
};

const LiveDashboard = ({ vm, note, onMark, onReadAll, onLoadDay }) => {
  const remaining = useRemainingClasses(vm.setup);
  return (
    <DashboardView
      vm={vm}
      remaining={remaining}
      note={note}
      onMark={onMark}
      onReadAll={onReadAll}
      onLoadDay={onLoadDay}
    />
  );
};

const LiveHome = ({ user }) => {
  const { colors } = useThemeTokens();
  const live = useLive(true);
  const name = user.fullName || user.username || 'there';
  const first = name.split(' ')[0];
  const vm = live.vm;

  return (
    <View style={styles.liveWrap}>
      <View style={styles.header}>
        <View style={styles.identityRow}>
          <View style={[styles.avatarBox, { backgroundColor: colors.accent }]}>
            <Text style={styles.avatarLetter}>{first.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.identityMeta}>
            <View style={styles.dateRow}>
              <DayIcon color={colors.muted} />
              <Text style={[styles.dateText, { color: colors.muted }]}>
                {fmtLong(vm?.today?.date || toIso(new Date()))}
              </Text>
            </View>
            <Text style={[styles.greetText, { color: colors.ink }]} numberOfLines={2}>
              {greeting()}, {first}
            </Text>
            {vm ? (
              <View style={[styles.setupChip, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                <View style={[styles.dot, { backgroundColor: colors.okSolid }]} />
                <Text style={[styles.setupChipText, { color: colors.body }]} numberOfLines={1}>
                  {vm.setup.name}
                </Text>
                <Text style={{ color: colors.faint }}>/</Text>
                <Text style={[styles.setupTarget, { color: colors.body }]}>
                  Target {vm.target}%
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={live.reload}
            activeOpacity={0.75}
            accessibilityLabel="Refresh"
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
          >
            <RefreshCw size={16} color={colors.ink} />
          </TouchableOpacity>
          <Link
            to={ROUTES.dashboard}
            style={[styles.hdrBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
          >
            <LayoutDashboard size={15} color={colors.accent} />
            <Text style={[styles.hdrBtnText, { color: colors.ink }]}>Dashboard</Text>
          </Link>
          {vm ? (
            <Link
              to={vm.cr ? ROUTES.crStudio : ROUTES.crRequest}
              style={[styles.hdrBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
            >
              <Megaphone size={15} color="#FFFFFF" />
              <Text style={[styles.hdrBtnText, { color: '#FFFFFF' }]}>
                {vm.cr ? 'CR Studio' : 'Become a CR'}
              </Text>
            </Link>
          ) : null}
        </View>
      </View>

      {live.loading && !vm ? <Skeleton colors={colors} /> : null}

      {live.error ? (
        <Card style={[styles.errCard, { borderColor: colors.badLine, backgroundColor: colors.badBg }]}>
          <Text style={[styles.errTitle, { color: colors.ink }]}>We couldn't load your home page</Text>
          <Text style={[styles.errMsg, { color: colors.muted }]}>
            {live.error}. If the server was asleep, it can take up to a minute to wake up.
          </Text>
          <TouchableOpacity
            onPress={live.reload}
            activeOpacity={0.75}
            style={[styles.retryBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
          >
            <RefreshCw size={14} color={colors.ink} />
            <Text style={[styles.retryText, { color: colors.ink }]}>Try again</Text>
          </TouchableOpacity>
        </Card>
      ) : null}

      {live.noSetup ? (
        <Card style={styles.emptyCard}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.accent }]}>
            <CalendarDays size={24} color="#FFFFFF" />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>Set up your semester</Text>
          <Text style={[styles.emptyBody, { color: colors.muted }]}>
            Add your semester dates, then your subjects and weekly classes. You can also join your CR's official timetable once it's published.
          </Text>
          <Link to={ROUTES.setup} style={[styles.createBtn, { backgroundColor: colors.accent }]}>
            <Text style={styles.createBtnText}>Create your first setup</Text>
            <ArrowRight size={15} color="#FFFFFF" />
          </Link>
        </Card>
      ) : null}

      {vm ? (
        <LiveDashboard
          vm={vm}
          note={live.note}
          onMark={live.mark}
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
    <View style={styles.page}>
      {user ? (
        <LiveHome key={user._id} user={user} />
      ) : loading ? (
        <Skeleton colors={colors} />
      ) : (
        <Landing />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 32,
  },
  liveWrap: {
    gap: 14,
  },
  header: {
    gap: 14,
    marginBottom: 4,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 21,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  identityMeta: {
    flex: 1,
    minWidth: 0,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  greetText: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 2,
  },
  setupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  setupChipText: {
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  setupTarget: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hdrBtn: {
    flex: 1,
    minWidth: 125,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  hdrBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  skelWrap: {
    gap: 12,
  },
  skelBar: {
    borderRadius: 16,
    borderWidth: 1,
  },
  errCard: {
    padding: 16,
  },
  errTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  errMsg: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 19,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
    marginTop: 14,
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  createBtn: {
    marginTop: 18,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});

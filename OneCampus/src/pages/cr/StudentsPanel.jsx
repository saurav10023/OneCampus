import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, EmptyState, fmtDate } from '@/components/Ui';
import { FadeIn, SkeletonCards } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const initials = (name = '', username = '') => {
  const src = String(name || username || '').trim();
  if (!src) return '?';
  const parts = src.split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : src.slice(0, 2).toUpperCase();
};

const SORT_OPTIONS = [
  { key: 'roll', label: 'Roll no.' },
  { key: 'name', label: 'Name' },
  { key: 'recent', label: 'Joined' },
];

const SYNC_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'synced', label: 'Up to date' },
  { key: 'behind', label: 'Needs sync' },
];

const StatTile = ({ label, value, tone = 'neutral', onPress, active }) => {
  const { colors, dark } = useThemeTokens();
  const palette = {
    neutral: {
      bg: dark ? colors.cardSurface : colors.surface,
      border: active ? colors.accent : (dark ? 'rgba(255,255,255,0.12)' : colors.line),
      val: colors.ink,
    },
    ok: {
      bg: dark ? 'rgba(16,185,129,0.12)' : colors.okBg,
      border: active ? colors.okSolid : colors.okLine,
      val: colors.okFg,
    },
    warn: {
      bg: dark ? 'rgba(245,158,11,0.12)' : colors.warnBg,
      border: active ? colors.warnSolid : colors.warnLine,
      val: colors.warnFg,
    },
  }[tone] || {};

  const Inner = (
    <View
      style={[
        styles.statTile,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: active ? 1.5 : 1,
        },
      ]}
    >
      <Text style={[styles.statLabel, { color: colors.muted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.statVal, { color: palette.val }]}>{value}</Text>
    </View>
  );

  if (!onPress) return Inner;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flex: 1, opacity: pressed ? 0.88 : 1 }]}>
      {Inner}
    </Pressable>
  );
};

export default function StudentsPanel({ scheduleId, scheduleGroups = [], onCountLoaded }) {
  const { colors, dark } = useThemeTokens();
  const { width } = useWindowDimensions();
  const twoCol = width >= 768;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [syncFilter, setSyncFilter] = useState('all');
  const [sort, setSort] = useState('roll');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await officialSchedulesApi.students(scheduleId);
      setData(res);
      if (typeof onCountLoaded === 'function') onCountLoaded(res?.count ?? 0);
    } catch (e) {
      setErr(errMsg(e, 'Could not load joined students'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId, onCountLoaded]);

  useEffect(() => {
    load();
  }, [load]);

  const students = useMemo(() => data?.students || [], [data]);
  const summary = data?.summary || { total: 0, upToDate: 0, behind: 0, byGroup: [] };

  const groupChips = useMemo(() => {
    if (Array.isArray(summary.byGroup) && summary.byGroup.length > 0) return summary.byGroup;
    return (scheduleGroups || []).map((g) => ({ key: g.key, label: g.label || g.key, count: 0 }));
  }, [summary.byGroup, scheduleGroups]);

  const hasUngrouped = useMemo(
    () => students.some((row) => !Array.isArray(row.groups) || row.groups.length === 0),
    [students],
  );

  const visible = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = students.filter((row) => {
      const s = row.student || {};
      if (syncFilter === 'synced' && !row.inSync) return false;
      if (syncFilter === 'behind' && row.inSync) return false;
      if (groupFilter === 'none') {
        if ((row.groups || []).length > 0) return false;
      } else if (groupFilter !== 'all') {
        if (!(row.groups || []).some((g) => g.key === groupFilter)) return false;
      }
      if (!query) return true;
      const hay = [
        s.fullName,
        s.username,
        s.rollNo,
        s.branch,
        s.section,
        row.setupName,
        ...(row.groups || []).map((g) => g.label || g.key),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });

    const sorted = [...list];
    if (sort === 'name') {
      sorted.sort((a, b) =>
        String(a.student?.fullName || a.student?.username || '').localeCompare(
          String(b.student?.fullName || b.student?.username || ''),
        ),
      );
    } else if (sort === 'recent') {
      sorted.sort((a, b) => new Date(b.joinedAt || 0) - new Date(a.joinedAt || 0));
    } else {
      sorted.sort((a, b) => {
        const ar = String(a.student?.rollNo || '');
        const br = String(b.student?.rollNo || '');
        if (ar && br) return ar.localeCompare(br, undefined, { numeric: true });
        if (ar) return -1;
        if (br) return 1;
        return String(a.student?.fullName || '').localeCompare(String(b.student?.fullName || ''));
      });
    }
    return sorted;
  }, [students, q, groupFilter, syncFilter, sort]);

  if (loading && !data) {
    return <SkeletonCards count={4} />;
  }

  const cardBg = dark ? colors.cardSurface : colors.surface;
  const cardBorder = dark ? 'rgba(255,255,255,0.10)' : colors.line;

  return (
    <View style={styles.wrap}>
      {err ? <Alert tone="bad" message={err} /> : null}

      {/* Summary strip + Refresh */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryTiles}>
          <StatTile
            label="Joined"
            value={summary.total}
            active={syncFilter === 'all'}
            onPress={() => setSyncFilter('all')}
          />
          <StatTile
            label="Up to date"
            value={summary.upToDate}
            tone="ok"
            active={syncFilter === 'synced'}
            onPress={() => setSyncFilter(syncFilter === 'synced' ? 'all' : 'synced')}
          />
          <StatTile
            label="Needs sync"
            value={summary.behind}
            tone={summary.behind > 0 ? 'warn' : 'neutral'}
            active={syncFilter === 'behind'}
            onPress={() => setSyncFilter(syncFilter === 'behind' ? 'all' : 'behind')}
          />
        </View>
        <Pressable
          onPress={load}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel="Refresh joined students"
          style={({ pressed }) => [
            styles.refreshBtn,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder,
              opacity: loading ? 0.55 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <RefreshCw size={15} color={colors.ink} />
        </Pressable>
      </View>

      {/* Group filter pills */}
      {(groupChips.length > 0 || hasUngrouped) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          <Pressable
            onPress={() => setGroupFilter('all')}
            accessibilityRole="button"
            style={[
              styles.chip,
              {
                backgroundColor: groupFilter === 'all' ? (dark ? '#F4F4F5' : colors.accent) : cardBg,
                borderColor: groupFilter === 'all' ? 'transparent' : cardBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: groupFilter === 'all' ? (dark ? '#111113' : '#FFFFFF') : colors.body },
              ]}
            >
              All ({summary.total})
            </Text>
          </Pressable>
          {groupChips.map((g) => {
            const active = groupFilter === g.key;
            return (
              <Pressable
                key={g.key}
                onPress={() => setGroupFilter(active ? 'all' : g.key)}
                accessibilityRole="button"
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? (dark ? '#F4F4F5' : colors.accent) : cardBg,
                    borderColor: active ? 'transparent' : cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? (dark ? '#111113' : '#FFFFFF') : colors.body },
                  ]}
                >
                  {g.label} ({g.count})
                </Text>
              </Pressable>
            );
          })}
          {hasUngrouped && (
            <Pressable
              onPress={() => setGroupFilter(groupFilter === 'none' ? 'all' : 'none')}
              accessibilityRole="button"
              style={[
                styles.chip,
                {
                  backgroundColor: groupFilter === 'none' ? (dark ? '#F4F4F5' : colors.accent) : cardBg,
                  borderColor: groupFilter === 'none' ? 'transparent' : cardBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: groupFilter === 'none' ? (dark ? '#111113' : '#FFFFFF') : colors.body },
                ]}
              >
                No group
              </Text>
            </Pressable>
          )}
        </ScrollView>
      )}

      {/* Search + Sort + Sync filter bar */}
      <View style={[styles.filterBar, { backgroundColor: cardBg, borderColor: cardBorder }]}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: dark ? 'rgba(255,255,255,0.05)' : colors.inset,
              borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.lineSoft,
            },
          ]}
        >
          <Search size={15} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search name, username, roll no., setup..."
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { color: colors.ink }]}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {!!q && (
            <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={15} color={colors.muted} />
            </Pressable>
          )}
        </View>

        <View style={styles.controlsRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.inlinePills}>
            {SYNC_OPTIONS.map((opt) => {
              const active = syncFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setSyncFilter(opt.key)}
                  accessibilityRole="button"
                  style={[
                    styles.miniChip,
                    {
                      backgroundColor: active ? colors.accentSoft : 'transparent',
                      borderColor: active ? colors.accent : cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.miniChipText, { color: active ? colors.accentInk : colors.muted }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.inlinePills}>
            {SORT_OPTIONS.map((opt) => {
              const active = sort === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setSort(opt.key)}
                  accessibilityRole="button"
                  style={[
                    styles.miniChip,
                    {
                      backgroundColor: active ? (dark ? 'rgba(255,255,255,0.12)' : colors.inset) : 'transparent',
                      borderColor: active ? (dark ? 'rgba(255,255,255,0.22)' : colors.lineStrong) : cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.miniChipText, { color: active ? colors.ink : colors.muted }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Roster */}
      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students joined yet"
          message={
            data?.schedule?.status === 'published'
              ? 'Students in matching groups will appear here as soon as they join your official schedule.'
              : 'Publish this schedule so students can find and join it.'
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching students"
          message="Try clearing your search query, sync filter, or selected group."
        />
      ) : (
        <FadeIn>
          <View style={[styles.grid, twoCol && styles.gridTwo]}>
            {visible.map((row) => {
              const s = row.student || {};
              const displayName = s.fullName || s.username || 'Student';
              const metaParts = [
                s.username ? `@${s.username}` : null,
                s.rollNo || null,
                s.branch || s.section ? [s.branch, s.section].filter(Boolean).join(' · ') : null,
              ].filter(Boolean);

              return (
                <View
                  key={row.setupId}
                  style={[
                    styles.studentCard,
                    twoCol && styles.studentCardHalf,
                    {
                      backgroundColor: cardBg,
                      borderColor: cardBorder,
                    },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.identityRow}>
                      {s.avatar ? (
                        <Image source={{ uri: s.avatar }} style={styles.avatarImg} />
                      ) : (
                        <View
                          style={[
                            styles.avatarFallback,
                            {
                              backgroundColor: colors.accentSoft,
                              borderColor: dark ? 'rgba(99,102,241,0.35)' : colors.brandLine,
                            },
                          ]}
                        >
                          <Text style={[styles.avatarText, { color: colors.accentInk }]}>
                            {initials(s.fullName, s.username)}
                          </Text>
                        </View>
                      )}
                      <View style={styles.identityText}>
                        <Text style={[styles.studentName, { color: colors.ink }]} numberOfLines={1}>
                          {displayName}
                        </Text>
                        {metaParts.length > 0 && (
                          <Text style={[styles.studentMeta, { color: colors.muted }]} numberOfLines={1}>
                            {metaParts.join(' · ')}
                          </Text>
                        )}
                      </View>
                    </View>

                    {row.inSync ? (
                      <Badge tone="green">
                        <View style={styles.badgeInner}>
                          <CheckCircle2 size={11} color={colors.okFg} />
                          <Text style={[styles.badgeText, { color: colors.okFg }]}>Synced</Text>
                        </View>
                      </Badge>
                    ) : (
                      <Badge tone="amber">
                        <View style={styles.badgeInner}>
                          <Clock size={11} color={colors.warnFg} />
                          <Text style={[styles.badgeText, { color: colors.warnFg }]}>
                            {row.pendingUpdates} pending
                            {row.lastSyncedContentRevision != null ? ` · rev ${row.lastSyncedContentRevision}` : ''}
                          </Text>
                        </View>
                      </Badge>
                    )}
                  </View>

                  <View style={styles.groupsWrap}>
                    {(row.groups || []).length > 0 ? (
                      row.groups.map((g) => (
                        <View
                          key={g.key}
                          style={[
                            styles.groupTag,
                            {
                              backgroundColor: dark ? 'rgba(255,255,255,0.06)' : colors.inset,
                              borderColor: dark ? 'rgba(255,255,255,0.12)' : colors.lineSoft,
                            },
                          ]}
                        >
                          <Text style={[styles.groupTagText, { color: colors.body }]}>
                            {g.label || g.key}
                          </Text>
                        </View>
                      ))
                    ) : (
                      <Text style={[styles.noGroupsText, { color: colors.faint }]}>No groups selected</Text>
                    )}
                  </View>

                  <View style={[styles.cardFooter, { borderTopColor: dark ? 'rgba(255,255,255,0.08)' : colors.lineSoft }]}>
                    <Text style={[styles.footerText, { color: colors.muted }]} numberOfLines={1}>
                      Joined {row.joinedAt ? fmtDate(row.joinedAt) : '—'}
                    </Text>
                    <Text style={[styles.footerText, { color: colors.faint, flex: 1, textAlign: 'right' }]} numberOfLines={1}>
                      Setup: {row.setupName || '—'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </FadeIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  summaryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  summaryTiles: { flex: 1, flexDirection: 'row', gap: 8 },
  statTile: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 62,
    justifyContent: 'space-between',
  },
  statLabel: { fontSize: 11, fontWeight: '600' },
  statVal: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  refreshBtn: {
    width: 46,
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsScroll: { gap: 8, paddingVertical: 2 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipText: { fontSize: 12.5, fontWeight: '700' },
  filterBar: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlinePills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 32,
    justifyContent: 'center',
  },
  miniChipText: { fontSize: 11.5, fontWeight: '600' },
  grid: { gap: 10 },
  gridTwo: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  studentCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  studentCardHalf: { width: '48.8%' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  identityRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '800' },
  identityText: { flex: 1, minWidth: 0 },
  studentName: { fontSize: 14.5, fontWeight: '700' },
  studentMeta: { fontSize: 11.5, marginTop: 2 },
  badgeInner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  groupsWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  groupTag: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  groupTagText: { fontSize: 11.5, fontWeight: '600' },
  noGroupsText: { fontSize: 12, fontStyle: 'italic' },
  cardFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  footerText: { fontSize: 11.5 },
});

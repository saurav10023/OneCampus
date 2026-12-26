import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  ArrowUpDown,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { Alert, EmptyState, fmtDate } from '@/components/Ui';
import { FadeIn, SkeletonCards } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const GAP = 10;

const SORTS = [
  { key: 'roll', label: 'Roll no.' },
  { key: 'name', label: 'Name' },
  { key: 'recent', label: 'Newest' },
];

const nameOf = (s = {}) => String(s.fullName || s.username || '');

const initials = (s = {}) => {
  const parts = nameOf(s).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
};

const compareRows = {
  name: (a, b) => nameOf(a.student).localeCompare(nameOf(b.student)),
  recent: (a, b) => new Date(b.joinedAt || 0) - new Date(a.joinedAt || 0),
  roll: (a, b) => {
    const ar = String(a.student?.rollNo || '');
    const br = String(b.student?.rollNo || '');
    if (ar && br) return ar.localeCompare(br, undefined, { numeric: true });
    if (ar || br) return ar ? -1 : 1;
    return nameOf(a.student).localeCompare(nameOf(b.student));
  },
};

/* One place for every light/dark decision */
const usePalette = () => {
  const { colors, dark } = useThemeTokens();
  return useMemo(
    () => ({
      colors,
      card: dark ? colors.cardSurface : colors.surface,
      line: dark ? 'rgba(255,255,255,0.10)' : colors.line,
      soft: dark ? 'rgba(255,255,255,0.06)' : colors.inset,
      raised: dark ? 'rgba(255,255,255,0.12)' : colors.surface,
      activeBg: dark ? '#F4F4F5' : colors.accent,
      activeFg: dark ? '#111113' : '#FFFFFF',
      warnBg: dark ? 'rgba(245,158,11,0.14)' : colors.warnBg,
    }),
    [colors, dark],
  );
};

const Chip = ({ label, count, active, onPress, p }) => (
  <Pressable
    onPress={onPress}
    hitSlop={{ top: 6, bottom: 6 }}
    accessibilityRole="button"
    accessibilityState={{ selected: active }}
    style={({ pressed }) => [
      styles.chip,
      {
        backgroundColor: active ? p.activeBg : p.card,
        borderColor: active ? p.activeBg : p.line,
        opacity: pressed ? 0.8 : 1,
      },
    ]}
  >
    <Text style={[styles.chipText, { color: active ? p.activeFg : p.colors.body }]}>{label}</Text>
    {count != null && (
      <Text style={[styles.chipCount, { color: active ? p.activeFg : p.colors.muted }]}>{count}</Text>
    )}
  </Pressable>
);

const StudentRow = ({ row, p }) => {
  const s = row.student || {};
  const { colors } = p;
  const meta = [s.rollNo, s.username && `@${s.username}`, s.branch, s.section]
    .filter(Boolean)
    .join(' · ');
  const groups = row.groups || [];

  return (
    <View style={styles.row}>
      {s.avatar ? (
        <Image source={{ uri: s.avatar }} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: colors.brandBg }]}>
          <Text style={[styles.avatarText, { color: colors.brandFg }]}>{initials(s)}</Text>
        </View>
      )}

      <View style={styles.rowBody}>
        <View style={styles.line}>
          <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>
            {nameOf(s) || 'Student'}
          </Text>
          {row.inSync ? (
            <View accessible accessibilityLabel="Up to date">
              <CheckCircle2 size={15} color={colors.okFg} />
            </View>
          ) : (
            <View style={[styles.pending, { backgroundColor: p.warnBg }]}>
              <Clock size={10} color={colors.warnFg} />
              <Text style={[styles.pendingText, { color: colors.warnFg }]}>
                {row.pendingUpdates} pending
                {row.lastSyncedContentRevision != null ? ` · rev ${row.lastSyncedContentRevision}` : ''}
              </Text>
            </View>
          )}
        </View>

        {!!meta && (
          <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
            {meta}
          </Text>
        )}

        <View style={styles.tags}>
          {groups.length ? (
            groups.map((g) => (
              <View key={g.key} style={[styles.tag, { backgroundColor: p.soft }]}>
                <Text style={[styles.tagText, { color: colors.body }]}>{g.label || g.key}</Text>
              </View>
            ))
          ) : (
            <Text style={[styles.small, { color: colors.faint }]}>No groups</Text>
          )}
        </View>

        <Text style={[styles.small, { color: colors.faint }]} numberOfLines={1}>
          Joined {row.joinedAt ? fmtDate(row.joinedAt) : '—'}
          {row.setupName ? ` · ${row.setupName}` : ''}
        </Text>
      </View>
    </View>
  );
};

export default function StudentsPanel({ scheduleId, scheduleGroups = [], onCountLoaded }) {
  const p = usePalette();
  const { colors } = p;
  const window = useWindowDimensions();

  const [width, setWidth] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [syncFilter, setSyncFilter] = useState('all');
  const [sort, setSort] = useState('roll');

  // A ref keeps an inline parent callback from re-triggering the fetch on every render
  const countRef = useRef(onCountLoaded);
  countRef.current = onCountLoaded;
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestRef.current;
    setLoading(true);
    setErr('');
    try {
      const res = await officialSchedulesApi.students(scheduleId);
      if (id !== requestRef.current) return;
      setData(res);
      countRef.current?.(res?.count ?? 0);
    } catch (e) {
      if (id === requestRef.current) setErr(errMsg(e, 'Could not load joined students'));
    } finally {
      if (id === requestRef.current) setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    setData(null);
    setQ('');
    setGroupFilter('all');
    setSyncFilter('all');
    load();
  }, [load]);

  const students = useMemo(() => data?.students || [], [data]);
  const summary = data?.summary || { total: 0, upToDate: 0, behind: 0, byGroup: [] };

  const groupChips = summary.byGroup?.length
    ? summary.byGroup
    : scheduleGroups.map((g) => ({ key: g.key, label: g.label || g.key, count: 0 }));
  const ungrouped = useMemo(() => students.filter((r) => !r.groups?.length).length, [students]);

  const visible = useMemo(() => {
    const query = q.trim().toLowerCase();
    return students
      .filter((row) => {
        const s = row.student || {};
        const groups = row.groups || [];
        if (syncFilter === 'synced' && !row.inSync) return false;
        if (syncFilter === 'behind' && row.inSync) return false;
        if (groupFilter === 'none' && groups.length) return false;
        if (!['all', 'none'].includes(groupFilter) && !groups.some((g) => g.key === groupFilter)) {
          return false;
        }
        if (!query) return true;
        return [s.fullName, s.username, s.rollNo, s.branch, s.section, row.setupName,
          ...groups.map((g) => g.label || g.key)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort(compareRows[sort]);
  }, [students, q, groupFilter, syncFilter, sort]);

  // Size from the panel's real width, so sidebars and split screens work
  const panelWidth = width || Math.max(280, window.width - 28);
  const columns = panelWidth >= 1080 ? 3 : panelWidth >= 680 ? 2 : 1;
  const wide = panelWidth >= 680;
  const cardWidth = Math.floor((panelWidth - GAP * (columns - 1)) / columns);
  const surface = { backgroundColor: p.card, borderColor: p.line };

  const sortIndex = SORTS.findIndex((o) => o.key === sort);
  const nextSort = SORTS[(sortIndex + 1) % SORTS.length];

  const stats = [
    { key: 'all', label: 'Joined', value: summary.total, color: colors.ink },
    { key: 'synced', label: 'Up to date', value: summary.upToDate, color: colors.okFg },
    {
      key: 'behind',
      label: 'Needs sync',
      value: summary.behind,
      color: summary.behind > 0 ? colors.warnFg : colors.muted,
    },
  ];

  if (loading && !data) return <SkeletonCards count={4} />;

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {err ? <Alert type="error">{err}</Alert> : null}

      <View style={[styles.toolbar, wide && styles.toolbarWide]}>
        {/* Counts double as the sync filter */}
        <View style={[styles.segment, surface, wide && styles.flex]}>
          {stats.map((stat) => {
            const active = syncFilter === stat.key;
            return (
              <Pressable
                key={stat.key}
                onPress={() => setSyncFilter(active ? 'all' : stat.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.segmentItem, active && { backgroundColor: p.soft }]}
              >
                <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
                <Text
                  style={[styles.statLabel, { color: active ? colors.ink : colors.muted }]}
                  numberOfLines={1}
                >
                  {stat.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.tools, wide && styles.flex]}>
          <View style={[styles.search, surface]}>
            <Search size={15} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search students"
              placeholderTextColor={colors.faint}
              accessibilityLabel="Search by name, username, roll number or setup"
              style={[styles.input, { color: colors.ink }]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {!!q && (
              <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
                <X size={15} color={colors.muted} />
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={() => setSort(nextSort.key)}
            accessibilityRole="button"
            accessibilityLabel={`Sorted by ${SORTS[sortIndex].label}. Change to ${nextSort.label}`}
            style={[styles.button, surface]}
          >
            <ArrowUpDown size={14} color={colors.muted} />
            <Text style={[styles.buttonText, { color: colors.ink }]}>{SORTS[sortIndex].label}</Text>
          </Pressable>

          <Pressable
            onPress={load}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Refresh joined students"
            style={[styles.button, styles.iconButton, surface]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.ink} />
            ) : (
              <RefreshCw size={15} color={colors.ink} />
            )}
          </Pressable>
        </View>
      </View>

      {students.length > 0 && (groupChips.length > 0 || groupFilter === 'none') && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="All groups" active={groupFilter === 'all'} onPress={() => setGroupFilter('all')} p={p} />
          {groupChips.map((g) => (
            <Chip
              key={g.key}
              label={g.label || g.key}
              count={g.count}
              active={groupFilter === g.key}
              onPress={() => setGroupFilter(groupFilter === g.key ? 'all' : g.key)}
              p={p}
            />
          ))}
          {ungrouped > 0 && (
            <Chip
              label="No group"
              count={ungrouped}
              active={groupFilter === 'none'}
              onPress={() => setGroupFilter(groupFilter === 'none' ? 'all' : 'none')}
              p={p}
            />
          )}
        </ScrollView>
      )}

      {err && !data ? null : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students joined yet"
          message={
            data?.schedule?.status === 'published'
              ? 'Students in matching groups will appear here once they join your official schedule.'
              : 'Publish this schedule so students can find and join it.'
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching students"
          message="Clear the search, sync filter or group to see more."
        />
      ) : (
        <FadeIn>
          {columns === 1 ? (
            // Phones: one surface with dividers is the most compact
            <View style={[styles.list, surface]}>
              {visible.map((row, i) => (
                <View key={row.setupId} style={i > 0 && [styles.divider, { borderTopColor: p.line }]}>
                  <StudentRow row={row} p={p} />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.grid}>
              {visible.map((row) => (
                <View key={row.setupId} style={[styles.card, surface, { width: cardWidth }]}>
                  <StudentRow row={row} p={p} />
                </View>
              ))}
            </View>
          )}
        </FadeIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: GAP },
  flex: { flex: 1 },
  toolbar: { gap: 8 },
  toolbarWide: { flexDirection: 'row', alignItems: 'center' },

  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 3, gap: 3 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 34,
    borderRadius: 11,
    paddingHorizontal: 4,
  },
  statValue: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11.5, fontWeight: '600', flexShrink: 1 },

  tools: { flexDirection: 'row', gap: 8 },
  search: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 42,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  input: { flex: 1, minWidth: 0, fontSize: 13.5, paddingVertical: 0 },
  button: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  iconButton: { width: 42, paddingHorizontal: 0 },
  buttonText: { fontSize: 12, fontWeight: '700' },

  chips: { gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 30,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  chipCount: { fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },

  list: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: { borderWidth: 1, borderRadius: 16 },

  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 11 },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12, fontWeight: '800' },
  rowBody: { flex: 1, minWidth: 0, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 11.5 },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  pendingText: { fontSize: 10.5, fontWeight: '700' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  tag: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tagText: { fontSize: 10.5, fontWeight: '600' },
  small: { fontSize: 11 },
});
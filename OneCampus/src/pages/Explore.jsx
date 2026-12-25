import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Check, ChevronDown, ChevronRight, ChevronUp, LayoutGrid, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate, useSearchParams } from '@/lib/router';
import {
  FEATURE_CATEGORIES,
  getAvailableFeatures,
  resolveFeatureTarget,
  searchFeatures,
} from '@/lib/featureCatalog';
import { Button, Card } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

const toneColors = (colors) => ({
  brand: { bg: colors.brandBg, border: colors.brandLine, fg: colors.accentSoft },
  violet: { bg: colors.violetBg, border: colors.violetLine, fg: colors.violetIcon },
  info: { bg: colors.infoBg, border: colors.infoLine, fg: colors.infoIcon },
  green: { bg: colors.okBg, border: colors.okLine, fg: colors.okIcon },
  amber: { bg: colors.warnBg, border: colors.warnLine, fg: colors.warnIcon },
  neutral: { bg: colors.inset, border: colors.line, fg: colors.body },
});

export default function Explore() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const { width } = useWindowDimensions();

  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [catOpen, setCatOpen] = useState(false);

  const available = useMemo(() => getAvailableFeatures(user), [user]);
  const activeCat = searchParams.get('cat') || 'all';

  // Pinned shortcut: reuses the catalog entry, so it opens the same way as its tile.
  const groupsItem = useMemo(
    () =>
      available.find((f) => /(group|elective)/i.test(f.title) && /(change|switch|batch|elective)/i.test(f.title)) ||
      searchFeatures(available, 'change group')[0],
    [available]
  );

  const categories = useMemo(
    () =>
      FEATURE_CATEGORIES.map((cat) => ({
        ...cat,
        items: available.filter((f) => f.category === cat.id),
      })).filter((c) => c.items.length > 0),
    [available]
  );

  const filteredCategories = useMemo(() => {
    const matched = query.trim() ? searchFeatures(available, query) : available;
    const matchedIds = new Set(matched.map((m) => m.id));

    return categories
      .filter((cat) => activeCat === 'all' || cat.id === activeCat)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => matchedIds.has(item.id)),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, available, activeCat, query]);

  const totalVisible = useMemo(
    () => filteredCategories.reduce((sum, c) => sum + c.items.length, 0),
    [filteredCategories]
  );

  const setCategory = (id) => {
    const next = new URLSearchParams(searchParams);
    if (!id || id === 'all') next.delete('cat');
    else next.set('cat', id);
    setSearchParams(next, { replace: true });
  };

  const openItem = async (item) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const target = await resolveFeatureTarget(item, user);
      navigate(target);
    } finally {
      setBusyId('');
    }
  };

  const cols = width >= 960 ? 3 : width >= 620 ? 2 : 1;
  const tones = toneColors(colors);
  const wide = width >= 620;
  const cardBg = dark ? colors.cardSurface || '#0D1017' : colors.surface;

  const options = [
    { id: 'all', label: 'All', icon: LayoutGrid, items: available },
    ...categories,
  ];
  const selectedCat = options.find((o) => o.id === activeCat) || options[0];
  const SelectedIcon = selectedCat.icon;
  const ToggleIcon = catOpen ? ChevronUp : ChevronDown;

  const pickCategory = (id) => {
    setCategory(id);
    setCatOpen(false);
  };

  return (
    <View style={[s.root, wide && s.rootWide]}>
      <View style={s.header}>
        <View style={s.titleRow}>
          <Text accessibilityRole="header" style={[s.title, s.flex, { color: colors.ink }]}>
            All features
          </Text>
          <Text style={[s.total, { color: colors.muted }]}>{available.length} shortcuts</Text>
        </View>
        <Text style={[s.subtitle, { color: colors.muted }]}>Find and open any screen or shortcut.</Text>
      </View>

      {/* Search + category selector */}
      <View style={s.controls}>
        <View
          style={[
            s.searchWrap,
            {
              backgroundColor: dark ? colors.inset : colors.surface,
              borderColor: searchFocused ? colors.accent : colors.line,
            },
          ]}
        >
          <Search size={17} color={searchFocused ? colors.accent : colors.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Filter features (e.g. planner, quiz, change group, ERP...)"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Filter features"
            style={[s.searchInput, { color: colors.ink }]}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Clear filter"
              style={s.clearBtn}
            >
              <X size={16} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        {groupsItem ? (
          <Pressable
            disabled={Boolean(busyId)}
            onPress={() => openItem(groupsItem)}
            accessibilityRole="button"
            accessibilityLabel={`Change electives or groups, ${groupsItem.location}`}
            style={({ pressed }) => [
              s.quick,
              { backgroundColor: colors.brandBg, borderColor: colors.brandLine },
              pressed && s.pressed,
            ]}
          >
            <View style={[s.pickerIcon, { backgroundColor: colors.accent }]}>
              <SlidersHorizontal size={16} color="#FFFFFF" />
            </View>
            <View style={s.flex}>
              <Text style={[s.pickerValue, { color: colors.ink }]}>Change electives / groups</Text>
              <Text numberOfLines={1} style={[s.quickSub, { color: colors.muted }]}>
                {groupsItem.location}
              </Text>
            </View>
            {busyId === groupsItem.id ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <ChevronRight size={18} color={colors.accentSoft} />
            )}
          </Pressable>
        ) : null}

        <View style={[s.picker, { backgroundColor: cardBg, borderColor: catOpen ? colors.accent : colors.line }]}>
          <Pressable
            onPress={() => setCatOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={`Category: ${selectedCat.label}`}
            accessibilityState={{ expanded: catOpen }}
            style={({ pressed }) => [s.pickerHead, pressed && { backgroundColor: colors.inset }]}
          >
            <View style={[s.pickerIcon, { backgroundColor: colors.brandBg }]}>
              <SelectedIcon size={16} color={colors.accentSoft} />
            </View>
            <View style={s.flex}>
              <Text style={[s.pickerCaption, { color: colors.muted }]}>Category</Text>
              <Text numberOfLines={1} style={[s.pickerValue, { color: colors.ink }]}>
                {selectedCat.label} ({selectedCat.items.length})
              </Text>
            </View>
            <ToggleIcon size={18} color={colors.muted} />
          </Pressable>

          {catOpen ? (
            <View style={[s.options, { borderTopColor: colors.line }]}>
              {options.map((opt) => {
                const Icon = opt.icon;
                const on = selectedCat.id === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => pickCategory(opt.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => [
                      s.option,
                      cols === 2 && s.option2,
                      cols === 3 && s.option3,
                      (on || pressed) && { backgroundColor: on ? colors.brandBg : colors.inset },
                    ]}
                  >
                    <Icon size={16} color={on ? colors.accentSoft : colors.body} />
                    <Text numberOfLines={1} style={[s.optionText, { color: on ? colors.brandFg : colors.ink }]}>
                      {opt.label}
                    </Text>
                    <Text style={[s.optionCount, { color: colors.muted }]}>{opt.items.length}</Text>
                    <View style={s.optionCheck}>
                      {on ? <Check size={16} color={colors.accentSoft} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </View>

      {/* Grid */}
      {totalVisible === 0 ? (
        <Card style={s.emptyCard}>
          <Text style={[s.emptyTitle, { color: colors.ink }]}>No features match your filter</Text>
          <Text style={[s.emptySub, { color: colors.muted }]}>
            Reset your search or pick another category.
          </Text>
          <Button
            variant="glass"
            size="sm"
            onPress={() => {
              setQuery('');
              setCategory('all');
            }}
          >
            Show all features
          </Button>
        </Card>
      ) : (
        <View style={s.sections}>
          {filteredCategories.map((cat) => {
            const CatIcon = cat.icon;
            const box = tones[cat.tone] || tones.neutral;
            return (
              <View key={cat.id} style={s.section}>
                <View style={s.sectionHead}>
                  <View style={[s.catIconBox, { backgroundColor: box.bg }]}>
                    <CatIcon size={16} color={box.fg} />
                  </View>
                  <View style={s.flex}>
                    <Text style={[s.sectionTitle, { color: colors.ink }]}>{cat.label}</Text>
                    <Text numberOfLines={2} style={[s.sectionSub, { color: colors.muted }]}>
                      {cat.subtitle}
                    </Text>
                  </View>
                  <Text style={[s.sectionCount, { color: colors.muted }]}>
                    {cat.items.length} item{cat.items.length === 1 ? '' : 's'}
                  </Text>
                </View>

                {/* Phones: one grouped list per category. Wider screens: a card grid. */}
                <View
                  style={
                    cols > 1
                      ? s.gridWrap
                      : [s.group, { backgroundColor: cardBg, borderColor: colors.line }]
                  }
                >
                  {cat.items.map((item, index) => {
                    const ItemIcon = item.icon;
                    const busy = busyId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        disabled={Boolean(busyId)}
                        onPress={() => openItem(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`${item.title}, ${item.location}`}
                        accessibilityState={{ busy, disabled: Boolean(busyId) }}
                        style={({ pressed }) => [
                          s.tile,
                          cols === 1
                            ? [
                                index > 0 && { borderTopWidth: HAIR, borderTopColor: colors.line },
                                pressed && { backgroundColor: colors.inset },
                              ]
                            : [
                                s.tileCard,
                                cols === 2 ? s.tile2 : s.tile3,
                                {
                                  backgroundColor: pressed ? colors.inset : cardBg,
                                  borderColor: pressed ? colors.lineStrong : colors.line,
                                },
                              ],
                        ]}
                      >
                        <View style={[s.tileIconBox, { backgroundColor: box.bg }]}>
                          <ItemIcon size={18} color={box.fg} />
                        </View>
                        <View style={s.flex}>
                          <Text style={[s.tileTitle, { color: colors.ink }]}>{item.title}</Text>
                          <Text numberOfLines={2} style={[s.tileDesc, { color: colors.muted }]}>
                            {item.description}
                          </Text>
                          <Text numberOfLines={1} style={[s.tileLoc, { color: colors.faint }]}>
                            {item.location}
                          </Text>
                        </View>
                        {busy ? (
                          <ActivityIndicator size="small" color={colors.accent} />
                        ) : (
                          <ChevronRight size={18} color={colors.faint} />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 16,
  },
  rootWide: { paddingHorizontal: 24, paddingTop: 16 },
  flex: { flex: 1, minWidth: 0 },
  header: { gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  total: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  subtitle: { fontSize: 13, lineHeight: 18 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  quickSub: { fontSize: 11.5, marginTop: 1 },
  pressed: { opacity: 0.85 },
  controls: { gap: 12 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14.5, paddingVertical: 8 },
  clearBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  picker: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  pickerHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12 },
  pickerIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pickerCaption: { fontSize: 11, fontWeight: '600' },
  pickerValue: { fontSize: 14.5, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 6, borderTopWidth: HAIR },
  option: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 10, borderRadius: 10 },
  option2: { width: '49%' },
  option3: { width: '32.5%' },
  optionText: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '600' },
  optionCount: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  optionCheck: { width: 16 },
  emptyCard: { padding: 26, alignItems: 'center', gap: 10 },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 13, textAlign: 'center' },
  sections: { gap: 28 },
  section: { gap: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  sectionSub: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  sectionCount: { fontSize: 12, fontWeight: '600' },
  group: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  tileCard: { borderRadius: 18, borderWidth: 1 },
  tile2: { width: '48.8%' },
  tile3: { width: '32%' },
  tileIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  tileDesc: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  tileLoc: { fontSize: 11.5, marginTop: 4 },
});
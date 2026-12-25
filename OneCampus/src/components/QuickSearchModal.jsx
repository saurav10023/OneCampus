import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Clock, Compass, Search, X } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import {
  FEATURE_CATEGORIES,
  getAvailableFeatures,
  resolveFeatureTarget,
  searchFeatures,
} from '@/lib/featureCatalog';
import { Badge } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const RECENT_KEY = 'ba_quick_search_recent';
const MAX_RECENT = 4;
const HAIR = StyleSheet.hairlineWidth;

const catMap = Object.fromEntries(FEATURE_CATEGORIES.map((c) => [c.id, c]));

const readRecent = async () => {
  try {
    const raw = await AsyncStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const pushRecent = async (id) => {
  try {
    const cur = await readRecent();
    const next = [id, ...cur.filter((x) => x !== id)].slice(0, MAX_RECENT);
    await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
};

export default function QuickSearchModal({ open, onClose }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState([]);
  const [navBusy, setNavBusy] = useState('');
  const inputRef = useRef(null);

  const available = useMemo(() => getAvailableFeatures(user), [user]);

  const recentItems = useMemo(
    () => recentIds.map((id) => available.find((f) => f.id === id)).filter(Boolean),
    [recentIds, available]
  );

  const popularItems = useMemo(
    () => available.filter((f) => f.popular && !recentIds.includes(f.id)).slice(0, 6),
    [available, recentIds]
  );

  const trimmed = query.trim();
  const suggestions = useMemo(() => {
    if (!trimmed) return [...recentItems, ...popularItems];
    return searchFeatures(available, trimmed).slice(0, 12);
  }, [trimmed, available, recentItems, popularItems]);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setQuery('');
    setNavBusy('');
    readRecent().then((ids) => alive && setRecentIds(ids));
    const t = setTimeout(() => inputRef.current?.focus?.(), 90);
    if (typeof t.unref === 'function') t.unref();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [open]);

  const openFeature = useCallback(
    async (item) => {
      if (!item || navBusy) return;
      setNavBusy(item.id);
      try {
        const target = await resolveFeatureTarget(item, user);
        await pushRecent(item.id);
        onClose();
        navigate(target);
      } finally {
        setNavBusy('');
      }
    },
    [navBusy, user, onClose, navigate]
  );

  const openExplore = useCallback(
    (categoryId = '') => {
      onClose();
      navigate(categoryId ? `/explore?cat=${encodeURIComponent(categoryId)}` : '/explore');
    },
    [onClose, navigate]
  );

  const visibleCategories = useMemo(
    () => FEATURE_CATEGORIES.filter((c) => available.some((f) => f.category === c.id)),
    [available]
  );

  return (
    <RNModal visible={Boolean(open)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[
          s.backdropWrap,
          {
            paddingTop: Math.max(insets.top + 10, 20),
            paddingBottom: Math.max(insets.bottom + 10, 16),
          },
        ]}
      >
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close search"
          style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay }]}
        />

        <View
          style={[
            s.sheet,
            {
              backgroundColor: dark ? colors.cardSurface || '#0D1017' : colors.surface,
              borderColor: dark ? 'rgba(255,255,255,0.16)' : colors.line,
            },
          ]}
        >
          {/* Search input header */}
          <View style={[s.searchBar, { borderBottomColor: colors.lineSoft }]}>
            <Search size={18} color={colors.accentSoft} />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              placeholder="Search pages, add quiz, planner, change group..."
              placeholderTextColor={colors.faint}
              returnKeyType="search"
              onSubmitEditing={() => {
                if (suggestions[0]) openFeature(suggestions[0]);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search features"
              style={[s.input, { color: colors.ink }]}
            />
            {query ? (
              <Pressable
                onPress={() => {
                  setQuery('');
                  inputRef.current?.focus?.();
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={({ pressed }) => [
                  s.clearBtn,
                  { backgroundColor: pressed ? colors.inset : 'transparent' },
                ]}
              >
                <X size={16} color={colors.muted} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={onClose}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Close search"
              style={({ pressed }) => [
                s.closePill,
                {
                  backgroundColor: pressed ? colors.hover : colors.inset,
                  borderColor: colors.line,
                },
              ]}
            >
              <Text style={[s.closeText, { color: colors.muted }]}>Close</Text>
            </Pressable>
          </View>

          {/* Results */}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.scrollBody}
            showsVerticalScrollIndicator={false}
          >
            {!trimmed ? (
              <View style={s.catSection}>
                <Text style={[s.sectionCap, { color: colors.muted }]}>Browse by category</Text>
                <View style={s.catChips}>
                  {visibleCategories.map((c) => {
                    const Icon = c.icon;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => openExplore(c.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          s.catChip,
                          {
                            backgroundColor: pressed ? colors.hover : colors.inset,
                            borderColor: colors.line,
                          },
                        ]}
                      >
                        <Icon size={13} color={colors.accentSoft} />
                        <Text style={[s.catChipText, { color: colors.ink }]}>{c.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {suggestions.length === 0 ? (
              <View
                style={[
                  s.emptyBox,
                  { backgroundColor: colors.inset, borderColor: colors.lineSoft },
                ]}
              >
                <Text style={[s.emptyTitle, { color: colors.ink }]}>
                  No matching feature for &ldquo;{trimmed}&rdquo;
                </Text>
                <Text style={[s.emptySub, { color: colors.muted }]}>
                  Try searching for attendance, planner, quiz, subject, groups, or browse the full directory.
                </Text>
                <Pressable
                  onPress={() => openExplore()}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.emptyBtn,
                    { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <Compass size={15} color="#FFFFFF" />
                  <Text style={s.emptyBtnText}>Open all features</Text>
                </Pressable>
              </View>
            ) : (
              <View style={s.listWrap}>
                <Text style={[s.sectionCap, { color: colors.muted, paddingHorizontal: 4 }]}>
                  {trimmed
                    ? `Matches (${suggestions.length})`
                    : recentItems.length
                      ? 'Recent & popular'
                      : 'Popular shortcuts'}
                </Text>
                {suggestions.map((item, idx) => {
                  const Icon = item.icon;
                  const cat = catMap[item.category];
                  const isRecent = !trimmed && recentIds.includes(item.id);
                  const busy = navBusy === item.id;
                  const highlighted = idx === 0 && Boolean(trimmed);

                  return (
                    <Pressable
                      key={item.id}
                      disabled={Boolean(navBusy)}
                      onPress={() => openFeature(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.title}, ${item.location}`}
                      style={({ pressed }) => [
                        s.itemRow,
                        {
                          backgroundColor: highlighted
                            ? colors.brandBg
                            : pressed
                              ? colors.inset
                              : 'transparent',
                          borderColor: highlighted ? colors.brandLine : 'transparent',
                        },
                      ]}
                    >
                      <View
                        style={[
                          s.itemIcon,
                          {
                            backgroundColor: highlighted ? colors.surface : colors.inset,
                            borderColor: highlighted ? colors.brandLine : colors.lineSoft,
                          },
                        ]}
                      >
                        <Icon size={17} color={highlighted ? colors.accentSoft : colors.body} />
                      </View>

                      <View style={s.itemMain}>
                        <View style={s.itemTitleRow}>
                          <Text numberOfLines={1} style={[s.itemTitle, { color: colors.ink }]}>
                            {item.title}
                          </Text>
                          {isRecent ? (
                            <View style={s.recentTag}>
                              <Clock size={11} color={colors.muted} />
                              <Text style={[s.recentText, { color: colors.muted }]}>Recent</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text numberOfLines={2} style={[s.itemDesc, { color: colors.muted }]}>
                          {item.description}
                        </Text>
                        <View style={s.itemMeta}>
                          {cat ? <Badge tone={cat.tone}>{cat.label}</Badge> : null}
                          <Text numberOfLines={1} style={[s.itemLoc, { color: colors.muted }]}>
                            {item.location}
                          </Text>
                        </View>
                      </View>

                      <View style={s.itemEnd}>
                        {busy ? (
                          <ActivityIndicator size="small" color={colors.accentSoft} />
                        ) : (
                          <ArrowRight size={16} color={colors.accentSoft} />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={[s.footer, { borderTopColor: colors.lineSoft, backgroundColor: colors.inset }]}>
            <Pressable
              onPress={() => openExplore()}
              accessibilityRole="button"
              style={({ pressed }) => [
                s.exploreBtn,
                {
                  backgroundColor: pressed ? colors.hover : colors.surface,
                  borderColor: colors.line,
                },
              ]}
            >
              <Compass size={16} color={colors.accentSoft} />
              <Text style={[s.exploreBtnText, { color: colors.accentSoft }]}>
                Browse all features in category grid
              </Text>
              <ArrowRight size={14} color={colors.accentSoft} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

const s = StyleSheet.create({
  backdropWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 12,
  },
  sheet: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 14,
    borderBottomWidth: HAIR,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    paddingVertical: 10,
  },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePill: {
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 12, fontWeight: '600' },
  scrollBody: { padding: 12, gap: 14 },
  catSection: { gap: 8, paddingHorizontal: 2 },
  sectionCap: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  catChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
  },
  catChipText: { fontSize: 12, fontWeight: '600' },
  emptyBox: {
    borderRadius: 18,
    borderWidth: HAIR,
    paddingVertical: 26,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 12.5, lineHeight: 18, textAlign: 'center' },
  emptyBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  emptyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  listWrap: { gap: 6 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  itemIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemMain: { flex: 1, minWidth: 0, gap: 3 },
  itemTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  recentTag: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  recentText: { fontSize: 10.5, fontWeight: '600' },
  itemDesc: { fontSize: 12, lineHeight: 17 },
  itemMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  itemLoc: { fontSize: 11, fontWeight: '500', flexShrink: 1 },
  itemEnd: { width: 22, alignItems: 'center', justifyContent: 'center' },
  footer: {
    borderTopWidth: HAIR,
    padding: 12,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  exploreBtnText: { fontSize: 12.5, fontWeight: '700' },
});

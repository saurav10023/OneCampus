import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Check, RefreshCw, WifiOff } from 'lucide-react-native';
import { openConflictReview, useNetworkOffline, useSyncConflicts } from '@/lib/offlineQueue';
import { formatSyncedAgo, getLastSyncedAt } from '@/lib/syncActivity';
import { useThemeTokens } from '@/styles/darkTheme';

export default function SyncStatusPill({
  syncing = false,
  offline = false,
  queuedCount = 0,
  flushing = false,
  conflictCount: conflictProp = null,
  onRetry,
  onPressConflicts,
  style,
}) {
  const { colors } = useThemeTokens();
  const netOffline = useNetworkOffline();
  const { count: storeConflicts } = useSyncConflicts();
  const isOffline = offline || netOffline;
  const conflictCount = conflictProp ?? storeConflicts;
  const [showSyncing, setShowSyncing] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const wasSyncingRef = useRef(false);

  // Show "Updating..." after a brief 120ms debounce and flash "Updated" briefly when fresh data arrives.
  useEffect(() => {
    if (syncing && !isOffline && !flushing) {
      wasSyncingRef.current = true;
      setJustUpdated(false);
      const id = setTimeout(() => setShowSyncing(true), 120);
      return () => clearTimeout(id);
    }
    setShowSyncing(false);
    if (!syncing && !isOffline && !flushing && wasSyncingRef.current) {
      wasSyncingRef.current = false;
      setJustUpdated(true);
      const id = setTimeout(() => setJustUpdated(false), 1400);
      return () => clearTimeout(id);
    }
    if (isOffline) {
      wasSyncingRef.current = false;
      setJustUpdated(false);
    }
    return undefined;
  }, [syncing, isOffline, flushing]);

  const visibleSyncing = showSyncing && syncing && !isOffline && !flushing;

  if (conflictCount > 0) {
    return (
      <Pressable
        onPress={onPressConflicts || openConflictReview}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${conflictCount} sync conflict`}
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: colors.warnBg, borderColor: colors.warnLine, opacity: pressed ? 0.8 : 1 },
          style,
        ]}
      >
        <View style={styles.iconWrap}>
          <AlertTriangle size={12} color={colors.warnFg} />
        </View>
        <Text style={[styles.text, { color: colors.warnFg }]} numberOfLines={1}>
          {conflictCount === 1 ? '1 conflict · Review' : `${conflictCount} conflicts · Review`}
        </Text>
      </Pressable>
    );
  }

  if (isOffline) {
    const OfflineWrap = onRetry ? Pressable : View;
    const hasQueued = queuedCount > 0;
    const ago = !hasQueued ? formatSyncedAgo(getLastSyncedAt()) : '';
    const offlineLabel = hasQueued ? `Offline · ${queuedCount}` : ago ? `Offline · ${ago}` : 'Offline';
    return (
      <OfflineWrap
        onPress={onRetry}
        hitSlop={6}
        accessibilityRole={onRetry ? 'button' : 'text'}
        accessibilityLabel={
          hasQueued
            ? `Offline, ${queuedCount} changes queued${onRetry ? ', tap to retry' : ''}`
            : `Offline${ago ? `, last synced ${ago}` : ''}${onRetry ? ', tap to retry' : ''}`
        }
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [
          styles.pill,
          {
            backgroundColor: hasQueued ? colors.warnBg : colors.surface,
            borderColor: hasQueued ? colors.warnLine : colors.line,
            opacity: onRetry && pressed ? 0.78 : 1,
          },
          style,
        ]}
      >
        <View style={styles.iconWrap}>
          <WifiOff size={11.5} color={hasQueued ? colors.warnFg : colors.muted} />
        </View>
        <Text style={[styles.text, { color: hasQueued ? colors.warnFg : colors.muted }]} numberOfLines={1}>
          {offlineLabel}
        </Text>
        {onRetry ? (
          <View style={styles.iconWrap}>
            <RefreshCw size={10.5} color={colors.accentSoft} />
          </View>
        ) : null}
      </OfflineWrap>
    );
  }

  if (flushing) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[
          styles.pill,
          { backgroundColor: colors.brandBg, borderColor: colors.brandLine },
          style,
        ]}
      >
        <View style={styles.iconWrap}>
          <ActivityIndicator size="small" color={colors.brandFg} style={styles.spinner} />
        </View>
        <Text style={[styles.text, { color: colors.brandFg }]} numberOfLines={1}>
          {queuedCount > 0 ? `Syncing ${queuedCount}...` : 'Syncing...'}
        </Text>
      </View>
    );
  }

  if (visibleSyncing) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[
          styles.pill,
          { backgroundColor: colors.inset, borderColor: colors.line },
          style,
        ]}
      >
        <View style={styles.iconWrap}>
          <ActivityIndicator size="small" color={colors.muted} style={styles.spinner} />
        </View>
        <Text style={[styles.text, { color: colors.muted }]} numberOfLines={1}>
          Updating...
        </Text>
      </View>
    );
  }

  if (justUpdated) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[
          styles.pill,
          { backgroundColor: colors.okBg, borderColor: colors.okLine },
          style,
        ]}
      >
        <View style={styles.iconWrap}>
          <Check size={12} color={colors.okFg} />
        </View>
        <Text style={[styles.text, { color: colors.okFg }]} numberOfLines={1}>
          Updated
        </Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    maxWidth: '100%',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    minHeight: 24,
    alignSelf: 'flex-start',
  },
  iconWrap: {
    width: 14,
    height: 14,
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  spinner: {
    width: 12,
    height: 12,
    transform: [{ scale: 0.65 }],
  },
  text: { fontSize: 11, fontWeight: '600', flexShrink: 1, includeFontPadding: false },
});

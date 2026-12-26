import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react-native';
import { openConflictReview, useNetworkOffline, useSyncConflicts } from '@/lib/offlineQueue';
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

  // Only show "Updating..." if background sync takes >600ms so fast responses never flicker.
  useEffect(() => {
    const delay = !syncing || isOffline || flushing ? 0 : 600;
    const next = Boolean(syncing && !isOffline && !flushing);
    const id = setTimeout(() => setShowSyncing(next), delay);
    return () => clearTimeout(id);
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
    return (
      <OfflineWrap
        onPress={onRetry}
        hitSlop={6}
        accessibilityRole={onRetry ? 'button' : 'text'}
        accessibilityLabel={
          queuedCount > 0
            ? `Offline, ${queuedCount} changes queued${onRetry ? ', tap to retry' : ''}`
            : `Offline${onRetry ? ', tap to retry' : ''}`
        }
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [
          styles.pill,
          {
            backgroundColor: colors.inset,
            borderColor: colors.line,
            opacity: onRetry && pressed ? 0.78 : 1,
          },
          style,
        ]}
      >
        <View style={styles.iconWrap}>
          <WifiOff size={12} color={colors.muted} />
        </View>
        <Text style={[styles.text, { color: colors.muted }]} numberOfLines={1}>
          {queuedCount > 0 ? `Offline · ${queuedCount}` : 'Offline'}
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

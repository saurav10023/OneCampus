import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ShieldAlert } from 'lucide-react-native';
import { Button } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

export const DELETE_DELAY_SECONDS = 3;

const RADIUS = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ConfirmDeleteCountdown({
  seconds = DELETE_DELAY_SECONDS,
  busy = false,
  itemLabel = 'this item',
  onStop,
  onComplete,
}) {
  const { colors, dark } = useThemeTokens();
  const [countdown, setCountdown] = useState(seconds);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    setCountdown(seconds);
    completedRef.current = false;
  }, [seconds]);

  useEffect(() => {
    if (busy || completedRef.current) return undefined;
    const t = setTimeout(() => {
      if (countdown <= 1) {
        completedRef.current = true;
        onCompleteRef.current?.();
      } else {
        setCountdown((c) => c - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown, busy]);

  const progress = busy ? 1 : Math.max(0, Math.min(1, countdown / seconds));
  const rose = dark ? '#FB7185' : '#E11D48';

  return (
    <View style={s.wrap}>
      <View style={s.row} accessibilityLiveRegion="polite">
        <View style={s.ring}>
          <Svg width={56} height={56} viewBox="0 0 56 56">
            <Circle cx={28} cy={28} r={RADIUS} fill="none" stroke="rgba(244,63,94,0.22)" strokeWidth={4} />
            <Circle
              cx={28}
              cy={28}
              r={RADIUS}
              fill="none"
              stroke={rose}
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
              transform="rotate(-90 28 28)"
            />
          </Svg>
          <Text style={[s.count, { color: rose }]} maxFontSizeMultiplier={1.2}>
            {busy ? '…' : countdown}
          </Text>
        </View>
        <View style={s.copy}>
          <Text style={[s.title, { color: colors.ink }]}>
            {busy ? 'Deleting now' : `Deleting in ${countdown} second${countdown === 1 ? '' : 's'}`}
          </Text>
          <Text style={[s.hint, { color: colors.muted }]}>
            {busy ? 'Please wait…' : 'You can still stop this.'}
          </Text>
        </View>
      </View>

      {!busy && (
        <Button variant="glass" onPress={onStop} style={s.stop}>
          <ShieldAlert size={16} color={colors.muted} />
          <Text style={[s.stopText, { color: colors.ink }]}>Stop, keep {itemLabel}</Text>
        </Button>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: '100%', gap: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ring: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '700' },
  hint: { fontSize: 12.5 },
  stop: { width: '100%' },
  stopText: { fontSize: 14, fontWeight: '600' },
});
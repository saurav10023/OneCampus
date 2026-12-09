import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useThemeTokens } from '@/styles/darkTheme';

const TONES = {
  green: '#10B981',
  amber: '#F59E0B',
  red: '#F43F5E',
  brand: '#4F46E5',
  neutral: '#9AA0B5',
};

const Ring = ({ value = 0, size = 120, stroke = 8, tone = 'brand', target, children, style }) => {
  const { colors } = useThemeTokens();
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const toneMap = {
    green: colors.okSolid,
    amber: colors.warnSolid,
    red: colors.badSolid,
    brand: colors.accent,
    neutral: colors.faint,
  };
  const color = toneMap[tone] || TONES[tone] || colors.accent;

  const r = (size - stroke) / 2;
  const mid = size / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - v / 100);

  let tick = null;
  if (target != null && Number(target) > 0 && Number(target) < 100) {
    const th = (Number(target) / 100) * 2 * Math.PI;
    const r1 = r - stroke / 2 - 2;
    const r2 = r + stroke / 2 + 2;
    tick = {
      x1: mid + r1 * Math.cos(th),
      y1: mid + r1 * Math.sin(th),
      x2: mid + r2 * Math.cos(th),
      y2: mid + r2 * Math.sin(th),
    };
  }

  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={colors.track} strokeWidth={stroke} />
        <Circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
        {tick && (
          <Line
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={colors.tickStrong}
            strokeWidth={2}
            strokeLinecap="round"
          />
        )}
      </Svg>
      <View
        style={{
          position: 'absolute',
          inset: 0,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 10,
        }}
      >
        {children}
      </View>
    </View>
  );
};

export default Ring;

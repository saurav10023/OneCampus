import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { Card, Meter, Pill, ROUTES, SeeAll, Title } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;
const SIZE = 64;
const R = 46;
const C = 2 * Math.PI * R;

const Ring = ({ pct, target }) => {
  const { colors } = useThemeTokens();
  const p = pct ?? 0;
  const ok = p >= target;
  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg viewBox="0 0 120 120" width={SIZE} height={SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx="60" cy="60" r={R} fill="none" strokeWidth="11" stroke={colors.track} />
        <Circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - Math.min(100, p) / 100)}
          stroke={ok ? colors.okSolid : colors.warnSolid}
        />
      </Svg>
      <Text style={{ position: 'absolute', fontSize: 16, fontWeight: '800', letterSpacing: -0.4, color: colors.ink }}>
        {pct == null ? '–' : `${Math.round(p)}%`}
      </Text>
    </View>
  );
};

export default function AttendanceCard({ att, target, demo }) {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(false);

  if (!att) {
    return (
      <Card style={{ padding: 14 }}>
        <Title>Attendance</Title>
        <Text style={{ fontSize: 13.5, color: colors.muted }}>Attendance could not be loaded. Try again in a moment.</Text>
      </Card>
    );
  }

  const ok = (att.pct ?? 0) >= target;
  const empty = att.held === 0;
  const lowest = [...att.subjects].filter((s) => s.held > 0 && s.pct != null).sort((a, b) => a.pct - b.pct)[0];
  const tone = empty
    ? { dot: colors.faint, bg: colors.inset, fg: colors.muted, text: 'Nothing counted' }
    : ok
      ? { dot: colors.okSolid, bg: colors.okBg, fg: colors.okFg, text: 'On track' }
      : { dot: colors.warnSolid, bg: colors.warnBg, fg: colors.warnFg, text: 'Below target' };

  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <Title right={!demo ? <SeeAll to={ROUTES.attendance}>Details</SeeAll> : null}>Attendance</Title>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ring pct={att.pct} target={target} />
        <View style={{ flex: 1, gap: 6 }}>
          <Pill dot={tone.dot} bg={tone.bg} fg={tone.fg}>{tone.text}</Pill>
          <Text numberOfLines={1} style={{ fontSize: 13, color: colors.body }}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>{att.att}</Text> of {att.held} attended · target {target}%
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Subject-wise attendance"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          height: 46,
          paddingHorizontal: 14,
          borderRadius: 12,
          backgroundColor: pressed ? colors.line : colors.inset,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        })}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Subject-wise</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>
            {att.subjects.length} subjects{lowest ? `, lowest ${lowest.code || lowest.name} ${Math.round(lowest.pct)}%` : ''}
          </Text>
        </View>
        <ChevronDown size={18} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>

      {open ? (
        <View>
          {att.subjects.map((s, i) => {
            const good = (s.pct ?? 0) >= s.target;
            return (
              <View
                key={s.id || s.name}
                style={{ paddingVertical: 10, gap: 7, borderTopWidth: i ? HAIR : 0, borderTopColor: colors.line }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: colors.ink }}>{s.name}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{s.att}/{s.held}</Text>
                  <Text style={{ minWidth: 38, textAlign: 'right', fontSize: 14, fontWeight: '700', color: good ? colors.okFg : colors.warnFg }}>
                    {s.pct == null ? '–' : `${Math.round(s.pct)}%`}
                  </Text>
                </View>
                <Meter value={s.pct ?? 0} marker={s.target} color={good ? colors.okSolid : colors.warnSolid} />
              </View>
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}
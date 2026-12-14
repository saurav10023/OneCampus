import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarCheck2, ChevronDown } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { GlassCard } from '@/components/Glass';
import { Pill, ROUTES, SeeAll } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const SIZE = 70;
const R = 46;
const C = 2 * Math.PI * R;

const Tile = ({ radius = 12, active, borderColor, style, children }) => {
  const { colors } = useThemeTokens();
  return (
    <View
      style={[
        {
          borderRadius: radius,
          backgroundColor: active ? colors.hover : colors.inset,
          borderWidth: 1,
          borderColor: borderColor || colors.lineSoft,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

/* Plain hairline divider */
const Divider = () => {
  const { colors } = useThemeTokens();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.lineSoft }} />;
};

/* Thin flat progress bar */
const FlatMeter = ({ value, marker, color }) => {
  const { colors } = useThemeTokens();
  const v = Math.max(0, Math.min(100, value));
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.track }}>
      <View style={{ width: `${v}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
      {marker != null ? (
        <View
          style={{
            position: 'absolute',
            left: `${Math.min(100, marker)}%`,
            top: -2,
            width: 1.5,
            height: 10,
            borderRadius: 1,
            backgroundColor: colors.tickStrong,
          }}
        />
      ) : null}
    </View>
  );
};

const IconChip = ({ size = 32, children }) => {
  const { colors } = useThemeTokens();
  return (
    <Tile radius={size / 2} borderColor={colors.line} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </Tile>
  );
};

const Ring = ({ pct, target }) => {
  const { colors } = useThemeTokens();
  const p = pct ?? 0;
  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg viewBox="0 0 120 120" width={SIZE} height={SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx="60" cy="60" r={R} fill="none" strokeWidth="8" stroke={colors.track} />
        <Circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - Math.min(100, p) / 100)}
          stroke={p >= target ? colors.okSolid : colors.warnSolid}
        />
      </Svg>
      <Text style={{ position: 'absolute', fontSize: 16, fontWeight: '700', letterSpacing: -0.4, color: colors.ink }}>
        {pct == null ? '–' : `${Math.round(p)}%`}
      </Text>
    </View>
  );
};

const Header = ({ colors, right }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <IconChip>
      <CalendarCheck2 size={15} color={colors.accentSoft} strokeWidth={2} />
    </IconChip>
    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>Attendance</Text>
    {right}
  </View>
);

const Shell = ({ children }) => {
  return (
    <GlassCard radius={22}>
      <View style={{ borderRadius: 22, overflow: 'hidden', padding: 16, gap: 14 }}>
        {children}
      </View>
    </GlassCard>
  );
};

export default function AttendanceCard({ att, target, demo }) {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(false);

  if (!att) {
    return (
      <Shell>
        <Header colors={colors} />
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted }}>
          Attendance could not be loaded. Try again in a moment.
        </Text>
      </Shell>
    );
  }

  const ok = (att.pct ?? 0) >= target;
  const empty = att.held === 0;
  const lowest = [...att.subjects].filter((s) => s.held > 0 && s.pct != null).sort((a, b) => a.pct - b.pct)[0];
  const tone = empty
    ? { dot: colors.faint, bg: colors.inset, fg: colors.muted, line: colors.lineSoft, text: 'Nothing counted' }
    : ok
      ? { dot: colors.okSolid, bg: colors.okBg, fg: colors.okFg, line: colors.okLine, text: 'On track' }
      : { dot: colors.warnSolid, bg: colors.warnBg, fg: colors.warnFg, line: colors.warnLine, text: 'Below target' };

  return (
    <Shell>
      <Header colors={colors} right={!demo ? <SeeAll to={ROUTES.attendance}>Details</SeeAll> : null} />

      {/* Summary */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ring pct={att.pct} target={target} />
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ alignSelf: 'flex-start' }}>
            <Pill dot={tone.dot} bg={tone.bg} fg={tone.fg} borderColor={tone.line}>{tone.text}</Pill>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              ['Attended', att.att],
              ['Held', att.held],
              ['Target', `${target}%`],
            ].map(([k, v]) => (
              <Tile key={k} radius={12} style={{ flex: 1, minWidth: 66, paddingVertical: 8, paddingHorizontal: 8 }}>
                <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{v}</Text>
                <Text numberOfLines={1} style={{ fontSize: 11, color: colors.muted, marginTop: 1 }}>{k}</Text>
              </Tile>
            ))}
          </View>
        </View>
      </View>

      {/* Subject-wise toggle */}
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Subject-wise attendance"
        accessibilityState={{ expanded: open }}
      >
        {({ pressed }) => (
          <Tile
            radius={16}
            active={pressed}
            style={{ minHeight: 54, paddingLeft: 14, paddingRight: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Subject-wise</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>
                {att.subjects.length} subjects{lowest ? ` · lowest ${lowest.code || lowest.name} ${Math.round(lowest.pct)}%` : ''}
              </Text>
            </View>
            {lowest && lowest.pct < lowest.target ? (
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warnSolid }} />
            ) : null}
            <IconChip size={32}>
              <ChevronDown size={16} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
            </IconChip>
          </Tile>
        )}
      </Pressable>

      {open ? (
        <View
          style={{
            borderRadius: 16,
            paddingHorizontal: 14,
            borderWidth: 1,
            borderColor: colors.lineSoft,
            backgroundColor: colors.inset,
          }}
        >
          {att.subjects.map((s, i) => {
            const good = (s.pct ?? 0) >= s.target;
            return (
              <View key={s.id || s.name}>
                {i ? <Divider /> : null}
                <View style={{ paddingVertical: 11, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.color }} />
                    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: '600', color: colors.ink }}>
                      {s.name}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.muted }}>{s.att}/{s.held}</Text>
                    <Text
                      style={{
                        minWidth: 40,
                        textAlign: 'right',
                        fontSize: 13.5,
                        fontWeight: '700',
                        color: good ? colors.okFg : colors.badFg,
                      }}
                    >
                      {s.pct == null ? '–' : `${Math.round(s.pct)}%`}
                    </Text>
                  </View>
                  <FlatMeter value={s.pct ?? 0} marker={s.target} color={good ? colors.okSolid : colors.badSolid} />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </Shell>
  );
}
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

/* Flat, sober glass — translucent fill + hairline, no glow or highlights */
const surface = (dark) => ({
  fill: dark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.03)',
  fillActive: dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.05)',
  line: dark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.07)',
  rim: dark ? 'rgba(255,255,255,0.20)' : 'rgba(15,23,42,0.07)',
  track: dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.06)',
  tint: dark ? 'rgba(0,0,0,0.22)' : 'transparent',
});

const Tile = ({ dark, radius = 14, active, style, children }) => {
  const s = surface(dark);
  return (
    <View
      style={[
        {
          borderRadius: radius,
          backgroundColor: active ? s.fillActive : s.fill,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: s.line,
          borderTopColor: s.rim,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

/* Plain hairline divider (no gradient) */
const Divider = ({ dark }) => (
  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: surface(dark).line }} />
);

/* Thin flat progress bar — muted fill in dark mode, quiet target tick */
const FlatMeter = ({ dark, value, marker, color }) => {
  const v = Math.max(0, Math.min(100, value));
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: surface(dark).track }}>
      <View style={{ width: `${v}%`, height: 4, borderRadius: 2, backgroundColor: color, opacity: dark ? 0.9 : 0.9 }} />
      {marker != null ? (
        <View
          style={{
            position: 'absolute',
            left: `${Math.min(100, marker)}%`,
            top: -2,
            width: 1.5,
            height: 8,
            borderRadius: 1,
            backgroundColor: dark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.25)',
          }}
        />
      ) : null}
    </View>
  );
};

const IconChip = ({ dark, size = 30, children }) => (
  <Tile dark={dark} radius={size / 2} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </Tile>
);

const Ring = ({ pct, target }) => {
  const { colors, dark } = useThemeTokens();
  const p = pct ?? 0;
  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg viewBox="0 0 120 120" width={SIZE} height={SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx="60" cy="60" r={R} fill="none" strokeWidth="8" stroke={surface(dark).track} />
        <Circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeOpacity={0.85}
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

const Header = ({ colors, dark, right }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <IconChip dark={dark}>
      <CalendarCheck2 size={15} color={colors.body} strokeWidth={2} />
    </IconChip>
    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>Attendance</Text>
    {right}
  </View>
);

/* Dark mode: smoked tint inside the glass so the card reads deeper */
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
  const { colors, dark } = useThemeTokens();
  const [open, setOpen] = useState(false);

  if (!att) {
    return (
      <Shell>
        <Header colors={colors} dark={dark} />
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
    ? { dot: colors.faint, bg: colors.inset, fg: colors.muted, text: 'Nothing counted' }
    : ok
      ? { dot: colors.okSolid, bg: colors.okBg, fg: colors.okFg, text: 'On track' }
      : { dot: colors.warnSolid, bg: colors.warnBg, fg: colors.warnFg, text: 'Below target' };

  return (
    <Shell>
      <Header colors={colors} dark={dark} right={!demo ? <SeeAll to={ROUTES.attendance}>Details</SeeAll> : null} />

      {/* Summary */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ring pct={att.pct} target={target} />
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ alignSelf: 'flex-start' }}>
            <Pill dot={tone.dot} bg={tone.bg} fg={tone.fg}>{tone.text}</Pill>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              ['Attended', att.att],
              ['Held', att.held],
              ['Target', `${target}%`],
            ].map(([k, v]) => (
              <Tile key={k} dark={dark} radius={12} style={{ flex: 1, minWidth: 66, paddingVertical: 7, paddingHorizontal: 8 }}>
                <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{v}</Text>
                <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.muted, marginTop: 1 }}>{k}</Text>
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
            dark={dark}
            radius={16}
            active={pressed || (open && !dark)}
            style={{ minHeight: 54, paddingLeft: 14, paddingRight: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>Subject-wise</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>
                {att.subjects.length} subjects{lowest ? ` · lowest ${lowest.code || lowest.name} ${Math.round(lowest.pct)}%` : ''}
              </Text>
            </View>
            {lowest && lowest.pct < lowest.target ? (
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warnSolid, opacity: 0.8 }} />
            ) : null}
            <IconChip dark={dark} size={34}>
              <ChevronDown size={17} color={colors.body} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
            </IconChip>
          </Tile>
        )}
      </Pressable>

      {open ? (
        <View
          style={{
            borderRadius: 16,
            paddingHorizontal: 12,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: surface(dark).line,
            backgroundColor: dark ? 'transparent' : surface(dark).fill,
          }}
        >
          {att.subjects.map((s, i) => {
            const good = (s.pct ?? 0) >= s.target;
            return (
              <View key={s.id || s.name}>
                {i ? <Divider dark={dark} /> : null}
                <View style={{ paddingVertical: 11, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.color, opacity: 1 }} />
                    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '600', color: colors.ink }}>
                      {s.name}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.muted }}>{s.att}/{s.held}</Text>
                    <Text
                      style={{
                        minWidth: 40,
                        textAlign: 'right',
                        fontSize: 14,
                        fontWeight: '700',
                        color: good ? colors.okFg : colors.warnFg,
                        opacity: 1,
                      }}
                    >
                      {s.pct == null ? '–' : `${Math.round(s.pct)}%`}
                    </Text>
                  </View>
                  <FlatMeter dark={dark} value={s.pct ?? 0} marker={s.target} color={good ? colors.okSolid : colors.warnSolid} />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </Shell>
  );
}
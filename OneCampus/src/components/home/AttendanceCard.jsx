import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowRight, ChevronDown } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { Link } from '@/lib/router';
import { Glass, ROUTES } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const RingGraphic = ({ pct, target }) => {
  const { colors } = useThemeTokens();
  const r = 46;
  const c = 2 * Math.PI * r;
  const p = pct ?? 0;
  const ok = p >= target;
  return (
    <View style={{ width: 92, height: 92, alignItems: 'center', justifyContent: 'center' }}>
      <Svg viewBox="0 0 120 120" width={92} height={92} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx="60" cy="60" r={r} fill="none" strokeWidth="8" stroke={colors.track} />
        <Circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, p) / 100)}
          stroke={ok ? colors.okSolid : colors.warnSolid}
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 21, fontWeight: '700', color: colors.ink }}>{pct == null ? '–' : `${Math.round(p)}%`}</Text>
        <Text style={{ fontSize: 10.5, color: colors.muted }}>target {target}%</Text>
      </View>
    </View>
  );
};

export default function AttendanceCard({ att, target, demo }) {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(false);

  if (!att) {
    return (
      <Glass style={{ padding: 16 }}>
        <Text style={{ fontSize: 16.5, fontWeight: '600', color: colors.ink, marginBottom: 6 }}>Attendance</Text>
        <Text style={{ fontSize: 13.5, color: colors.muted }}>Attendance could not be loaded. Try again in a moment.</Text>
      </Glass>
    );
  }

  const ok = (att.pct ?? 0) >= target;
  const lowest = [...att.subjects].filter((s) => s.held > 0 && s.pct != null).sort((a, b) => a.pct - b.pct)[0];

  return (
    <Glass style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text style={{ fontSize: 16.5, fontWeight: '600', color: colors.ink }}>Attendance</Text>
        {!demo && (
          <Link
            to={ROUTES.attendance}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              height: 32,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.inset,
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>Details</Text>
            <ArrowRight size={13} color={colors.ink} />
          </Link>
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <RingGraphic pct={att.pct} target={target} />
        <View style={{ flex: 1 }}>
          <View
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
              backgroundColor: att.held === 0 ? colors.inset : ok ? colors.okBg : colors.warnBg,
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: att.held === 0 ? colors.faint : ok ? colors.okSolid : colors.warnSolid,
              }}
            />
            <Text style={{ fontSize: 12, fontWeight: '600', color: att.held === 0 ? colors.muted : ok ? colors.okFg : colors.warnFg }}>
              {att.held === 0 ? 'Nothing counted' : ok ? 'On track' : 'Below target'}
            </Text>
          </View>
          <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 8 }}>
            {att.att} of {att.held} classes attended
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={{
          marginTop: 14,
          borderRadius: 12,
          backgroundColor: colors.inset,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>Subject-wise</Text>
          <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.muted, marginTop: 1 }}>
            {att.subjects.length} subjects{lowest ? `, lowest ${lowest.code || lowest.name} ${Math.round(lowest.pct)}%` : ''}
          </Text>
        </View>
        <ChevronDown size={18} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>

      {open && (
        <View style={{ marginTop: 6 }}>
          {att.subjects.map((s, idx) => {
            const good = (s.pct ?? 0) >= s.target;
            return (
              <View
                key={s.id || s.name}
                style={{
                  paddingVertical: 11,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: colors.lineSoft,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink }}>
                      {s.name}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text style={{ fontSize: 11.5, color: colors.muted }}>
                      {s.att}/{s.held}
                    </Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: good ? colors.okFg : colors.warnFg }}>
                      {s.pct == null ? '–' : `${Math.round(s.pct)}%`}
                    </Text>
                  </View>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.track, marginTop: 8, position: 'relative' }}>
                  <View
                    style={{
                      height: '100%',
                      width: `${Math.min(100, s.pct ?? 0)}%`,
                      borderRadius: 3,
                      backgroundColor: good ? colors.okSolid : colors.warnSolid,
                    }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      top: -2,
                      bottom: -2,
                      left: `${s.target}%`,
                      width: 2,
                      backgroundColor: colors.tick,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </Glass>
  );
}

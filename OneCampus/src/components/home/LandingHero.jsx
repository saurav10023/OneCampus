import React, { useState } from 'react';
import { LayoutAnimation, Platform, Pressable, Text, UIManager, View } from 'react-native';
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronDown, Minus, ShieldCheck, X, XCircle } from 'lucide-react-native';
import { Card, CtaLink, Pill, ROUTES } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';
import BrandLogo from '@/components/BrandLogo';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PERKS = ['Phone and laptop', 'Holidays handled', 'Syncs with your CR'];
const MARKS = [
  ['present', 'Present', Check, 'okBtn'],
  ['absent', 'Absent', X, 'badBtn'],
  ['excused', 'Excused', Minus, 'infoBtn'],
];
const CLOSE = 3; // within 3 points above target = at risk (yellow)
const animate = () => LayoutAnimation.configureNext(LayoutAnimation.create(170, 'easeInEaseOut', 'opacity'));

/* Sample subjects for the preview. Pass `subjects` to AttentionTab to use real data. */
const DEMO_SUBJECTS = [
  { code: 'DBMS', name: 'Database Systems', att: 17, held: 25, target: 75 },
  { code: 'CN', name: 'Computer Networks', att: 19, held: 25, target: 75 },
  { code: 'OS', name: 'Operating Systems', att: 22, held: 25, target: 75 },
  { code: 'DSA', name: 'Data Structures', att: 21, held: 23, target: 75 },
];

/* Classify each subject on its own (never overall attendance) */
const classify = (list) =>
  list
    .filter((s) => s.held > 0)
    .map((s) => {
      const pct = (s.att / s.held) * 100;
      const t = s.target ?? 75;
      if (pct < t) {
        const need = t >= 100 ? null : Math.ceil((t * s.held - 100 * s.att) / (100 - t));
        return { ...s, pct, t, level: 'critical', tip: need != null ? `Attend the next ${need} class${need === 1 ? '' : 'es'} in a row` : 'Target cannot be reached' };
      }
      const spare = Math.floor((100 * s.att) / t - s.held); // classes that can be missed right now
      if (pct - t < CLOSE || spare === 0) {
        return { ...s, pct, t, level: 'risk', tip: spare === 0 ? "Don't skip the next class" : `Only ${spare} skip${spare === 1 ? '' : 's'} left` };
      }
      return { ...s, pct, t, level: 'ok', tip: `${spare} skips to spare` };
    })
    .sort((a, b) => ({ critical: 0, risk: 1, ok: 2 })[a.level] - ({ critical: 0, risk: 1, ok: 2 })[b.level] || a.pct - a.t - (b.pct - b.t));

/* ───────── Collapsible "needs attention" tab ───────── */
export const AttentionTab = ({ subjects = DEMO_SUBJECTS, defaultOpen = false }) => {
  const { colors, dark } = useThemeTokens();
  const [open, setOpen] = useState(defaultOpen);

  const red = { fg: colors.badFg, bg: colors.badBg, line: colors.badLine, solid: colors.badSolid };
  const yellow = { fg: colors.warnFg, bg: colors.warnBg, line: colors.warnLine, solid: colors.warnSolid };
  const green = { fg: colors.okFg, bg: colors.okBg, line: colors.okLine, solid: colors.okSolid };
  const toneOf = (lvl) => (lvl === 'critical' ? red : lvl === 'risk' ? yellow : green);

  const list = classify(subjects);
  const critical = list.filter((s) => s.level === 'critical');
  const risk = list.filter((s) => s.level === 'risk');
  const ok = list.filter((s) => s.level === 'ok');
  const flagged = [...critical, ...risk];
  const allGood = list.length > 0 && !flagged.length;
  if (!list.length) return null;

  const head = critical.length ? red : risk.length ? yellow : green;
  const HeadIcon = critical.length ? XCircle : risk.length ? AlertTriangle : ShieldCheck;
  const title = allGood ? 'All subjects on track' : 'Needs attention';
  const sub = allGood
    ? `${list.length} of ${list.length} above target`
    : [critical.length && `${critical.length} critical`, risk.length && `${risk.length} at risk`].filter(Boolean).join(' · ');

  return (
    <View style={{ borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: head.line, backgroundColor: head.bg }}>
      {/* Header: tap to expand. Critical subjects are visible even when collapsed. */}
      <Pressable
        onPress={() => {
          animate();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${sub}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({ padding: 12, gap: 10, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: head.solid }}>
            <HeadIcon size={17} color={head === red ? '#FFFFFF' : '#111113'} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 14.5, fontWeight: '800', letterSpacing: -0.2, color: head.fg }}>{title}</Text>
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: head.fg }}>{sub}</Text>
          </View>
          <ChevronDown size={18} color={head.fg} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>

        {/* At-a-glance pills: red = critical, yellow = at risk */}
        {!allGood && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {flagged.map((s) => {
              const t = toneOf(s.level);
              const isRed = s.level === 'critical';
              return (
                <View
                  key={s.code}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    minHeight: 28,
                    paddingLeft: 9,
                    paddingRight: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: isRed ? colors.badLine : colors.warnLine,
                    backgroundColor: dark ? colors.inset : colors.surface,
                  }}
                >
                  {isRed ? <XCircle size={14} color={colors.badIcon} /> : <AlertTriangle size={14} color={colors.warnIcon} />}
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.fg }}>{s.code}</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.fg }}>{Math.round(s.pct)}%</Text>
                </View>
              );
            })}
          </View>
        )}
      </Pressable>

      {/* Expanded details */}
      {open && (
        <View style={{ paddingHorizontal: 10, paddingBottom: 10, gap: 6 }}>
          {allGood ? (
            <View style={{ alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface }}>
              <CheckCircle2 size={30} color={green.solid} />
              <Text style={{ fontSize: 15, fontWeight: '800', color: green.fg, marginTop: 2 }}>You're on track everywhere</Text>
              <Text style={{ fontSize: 12.5, textAlign: 'center', color: colors.body }}>Every subject is comfortably above its target. Keep it up.</Text>
            </View>
          ) : null}

          {(allGood ? ok : flagged).map((s) => {
            const t = toneOf(s.level);
            return (
              <View key={s.code} style={{ flexDirection: 'row', borderRadius: 12, borderWidth: 1, borderColor: colors.lineSoft, overflow: 'hidden', backgroundColor: dark ? colors.inset : colors.surface }}>
                <View style={{ width: 4, backgroundColor: t.solid }} />
                <View style={{ flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: 10, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '700', color: colors.ink }}>{s.name || s.code}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.muted }}>
                        {s.att}/{s.held} attended · target {s.t}%
                      </Text>
                    </View>
                    <Text style={{ fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: t.fg }}>{Math.round(s.pct)}%</Text>
                  </View>
                  <View style={{ height: 5, borderRadius: 999, overflow: 'hidden', justifyContent: 'center', backgroundColor: colors.track || colors.line }}>
                    <View style={{ width: `${Math.min(100, s.pct)}%`, height: '100%', borderRadius: 999, backgroundColor: t.solid }} />
                    <View style={{ position: 'absolute', left: `${Math.max(0, Math.min(100, s.t))}%`, top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: colors.tickStrong || colors.ink }} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ paddingHorizontal: 7, minHeight: 18, borderRadius: 9, justifyContent: 'center', backgroundColor: t.bg }}>
                      <Text style={{ fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5, color: t.fg }}>
                        {s.level === 'critical' ? 'CRITICAL' : s.level === 'risk' ? 'AT RISK' : 'ON TRACK'}
                      </Text>
                    </View>
                    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600', color: colors.body }}>{s.tip}</Text>
                  </View>
                </View>
              </View>
            );
          })}

          {!allGood && ok.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: colors.muted }}>ON TRACK</Text>
              {ok.map((s) => (
                <View key={s.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: colors.surface }}>
                  <Check size={11} color={green.solid} />
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.body }}>{s.code}</Text>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: green.fg }}>{Math.round(s.pct)}%</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
};

// Same layout as a class row on the Today card, so the preview reads as the real thing.
const Preview = () => {
  const { colors } = useThemeTokens();
  const [mark, setMark] = useState('present');
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>Today</Text>
        <Pill dot={colors.accentSoft} bg={colors.brandBg} fg={colors.brandFg} borderColor={colors.brandLine}>Starts in 12 min</Pill>
      </View>

      <View style={{ flexDirection: 'row', borderRadius: 16, borderWidth: 1, borderColor: colors.lineSoft, overflow: 'hidden', backgroundColor: colors.inset }}>
        <View style={{ width: 3.5, backgroundColor: colors.accentSoft }} />
        <View style={{ flex: 1, minWidth: 0, padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ minWidth: 46 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>09:00</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>10:00</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>Operating Systems</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>Lecture, LH-201</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {MARKS.map(([key, text, Icon, tint]) => {
              const on = mark === key;
              const activeBg = key === 'present' ? colors.okBtn : key === 'absent' ? colors.badBtn : colors.infoBtn;
              const fg = on ? '#FFFFFF' : colors.body;
              return (
                <Pressable
                  key={key}
                  onPress={() => setMark(on ? null : key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${key}`}
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minWidth: 84,
                    minHeight: 38,
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    borderWidth: 1,
                    borderColor: on ? (activeBg || colors[tint]) : colors.line,
                    backgroundColor: on ? (activeBg || colors[tint]) : pressed ? colors.hover : colors.surface,
                  })}
                >
                  <Icon size={15} color={fg} />
                  <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: fg }}>
                    {text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <AttentionTab />

      <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>
        <Text style={{ fontWeight: '700', color: colors.okFg }}>82%</Text>
        {' attendance · 1/4 marked · 3 updates · can skip 4'}
      </Text>
    </Card>
  );
};

export default function LandingHero() {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 22, paddingTop: 4 }}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <BrandLogo size={32} />
            <Text style={{ fontSize: 16, fontWeight: '800', letterSpacing: -0.4, color: colors.ink }}>BitAttend</Text>
          </View>
          <Pill bg={colors.brandBg} fg={colors.brandFg}>Built for college timetables</Pill>
        </View>
        <Text style={{ fontSize: 30, fontWeight: '800', letterSpacing: -0.9, lineHeight: 35, color: colors.ink }}>
          Know what's next, and whether you can skip it.
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 22, color: colors.muted }}>
          Timetable, attendance and academic calendar in one calm place, synced with your CR.
        </Text>

        <View style={{ gap: 8, marginTop: 4 }}>
          <CtaLink primary to={ROUTES.register} icon={ArrowRight}>Get started</CtaLink>
          <CtaLink to={ROUTES.login}>Log in</CtaLink>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 }}>
          {PERKS.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Check size={14} color={colors.okIcon} />
              <Text style={{ fontSize: 12.5, color: colors.muted }}>{t}</Text>
            </View>
          ))}
        </View>
      </View>

      <Preview />
    </View>
  );
}
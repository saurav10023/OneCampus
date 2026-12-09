import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Info,
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react-native';
import { Badge, Card, ProgressBar, RangeSlider } from './Ui';
import {
  STATUS_META,
  afterAttend,
  afterSkip,
  getTonePalette,
  needToAttend,
  pctOf,
  plural,
  round1,
  semesterPlan,
  skipBudget,
  statusOf,
} from '@/lib/attendance';
import { useThemeTokens } from '@/styles/darkTheme';

const MAX = 10;
const fmtPct = (n) => (n == null ? '-' : `${round1(n)}%`);
const clamp = (v) => Math.max(0, Math.min(100, v));

const Stat = ({ label, value, subValue, hint, color, loading }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flex: 1, minWidth: '45%', borderRadius: 12, backgroundColor: colors.inset, paddingHorizontal: 14, paddingVertical: 12 }}>
      <Text style={{ fontSize: 12.5, color: colors.muted }}>{label}</Text>
      {loading ? (
        <View style={{ height: 24, width: 48, borderRadius: 8, backgroundColor: colors.lineSoft, marginTop: 4 }} />
      ) : (
        <Text style={{ fontSize: 22, fontWeight: '700', color: color || colors.ink, marginTop: 2 }}>
          {value}
          {subValue ? <Text style={{ fontSize: 14, fontWeight: '500', color: colors.muted }}>{subValue}</Text> : null}
        </Text>
      )}
      {hint ? <Text style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>{hint}</Text> : null}
    </View>
  );
};

const Outlook = ({ plan, now, t }) => {
  const { colors } = useThemeTokens();
  const low = Math.min(plan.worst, t, now ?? 100);
  const lo = Math.max(0, Math.floor((low - 8) / 10) * 10);
  const pos = (v) => clamp(((v - lo) / (100 - lo)) * 100);
  const from = pos(plan.worst);
  const to = pos(plan.best);

  return (
    <View>
      <View style={{ height: 12, borderRadius: 999, backgroundColor: colors.track, marginTop: 12, position: 'relative', justifyContent: 'center' }}>
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${from}%`,
            width: `${Math.max(2, to - from)}%`,
            borderRadius: 999,
            backgroundColor: colors.accent,
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: -4,
            bottom: -4,
            left: `${pos(t)}%`,
            width: 2,
            borderRadius: 1,
            backgroundColor: colors.tickStrong,
          }}
        />
        {now != null && (
          <View
            style={{
              position: 'absolute',
              left: `${pos(now)}%`,
              marginLeft: -8,
              width: 16,
              height: 16,
              borderRadius: 8,
              backgroundColor: colors.surface,
              borderWidth: 3,
              borderColor: colors.ink,
            }}
          />
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 11.5, color: colors.muted }}>{lo}%</Text>
        <Text style={{ fontSize: 11.5, color: colors.muted }}>100%</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.surface, borderWidth: 3, borderColor: colors.ink }} />
          <Text style={{ fontSize: 12, color: colors.muted }}>You now</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 2, height: 12, borderRadius: 1, backgroundColor: colors.tickStrong }} />
          <Text style={{ fontSize: 12, color: colors.muted }}>Target</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 16, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
          <Text style={{ fontSize: 12, color: colors.muted }}>Where you can finish</Text>
        </View>
      </View>
    </View>
  );
};

const buildVerdict = ({ hasData, now, t, known, left, plan, budget, need, a, h }) => {
  if (!hasData) {
    return {
      tone: 'neutral',
      icon: Info,
      title: 'Nothing to predict yet',
      text: 'Once some classes are marked (or you match your college record), this will tell you how many you can safely skip.',
    };
  }
  if (known && left === 0) {
    const met = now >= t;
    return {
      tone: met ? 'green' : 'red',
      icon: met ? CheckCircle2 : XCircle,
      title: met ? 'No classes left, and you met your target' : 'No classes left, and you finished below target',
      text: `You finish at ${fmtPct(now)} against a ${t}% target.`,
    };
  }
  if (plan) {
    if (!plan.canReach) {
      return {
        tone: 'red',
        icon: XCircle,
        title: "The target can't be reached this semester",
        text: `Even if you attend all ${plural(left, 'remaining class')}, you finish at ${fmtPct(plan.best)}, below ${t}%. Lower the target in your setup settings if that is expected.`,
      };
    }
    if (now >= t) {
      if (plan.canSkip > 0) {
        return {
          tone: 'green',
          icon: CheckCircle2,
          title: `You can skip ${plural(plan.canSkip, 'class')} of the ${left} left`,
          text: `Attend at least ${plan.mustAttend} of them and you finish at ${t}% or above.`,
        };
      }
      return {
        tone: 'amber',
        icon: AlertTriangle,
        title: 'No room to skip',
        text: `You are at ${fmtPct(now)}, but you need all ${plural(left, 'remaining class')} to finish at ${t}%.`,
      };
    }
    return {
      tone: 'red',
      icon: AlertTriangle,
      title: `Attend at least ${plan.mustAttend} of the ${plural(left, 'class')} left`,
      text: `You are ${round1(t - now)} points below your ${t}% target. ${
        plan.canSkip > 0 ? `You can still skip ${plural(plan.canSkip, 'class')} along the way.` : 'Every remaining class counts.'
      }`,
    };
  }
  if (now >= t) {
    if (budget === Infinity) return { tone: 'green', icon: CheckCircle2, title: 'No limit', text: 'Your target is 0%, so skipping never puts you below it.' };
    if (budget > 0) {
      return {
        tone: 'green',
        icon: CheckCircle2,
        title: `You can skip up to ${plural(budget, 'class')}`,
        text: `You would still be at or above ${t}%. Skipping ${budget + 1} would take you to ${fmtPct(afterSkip(a, h, budget + 1))}.`,
      };
    }
    return {
      tone: 'amber',
      icon: AlertTriangle,
      title: "Right at your target, so don't skip",
      text: `You are at ${fmtPct(now)}. Skipping even one class would take you below ${t}%.`,
    };
  }
  if (Number.isFinite(need)) {
    return {
      tone: 'red',
      icon: AlertTriangle,
      title: `Attend the next ${plural(need, 'class')} in a row`,
      text: `You are ${round1(t - now)} points below your ${t}% target. Attending ${need} in a row brings you back to ${t}%.`,
    };
  }
  return {
    tone: 'red',
    icon: XCircle,
    title: "The target can't be reached again",
    text: 'A 100% target is impossible once a class has been missed. Lower the target in your setup settings to get a useful prediction.',
  };
};

const AttendancePlanner = ({ rows, overall, target, selectedId, onSelect, remainingStatus = 'ready', remainingMessage = '' }) => {
  const { colors } = useThemeTokens();
  const palette = getTonePalette(colors);
  const [mode, setMode] = useState('skip');
  const [rawCount, setCount] = useState(2);
  const [howOpen, setHowOpen] = useState(false);

  const options = [
    { id: '', name: 'All subjects', color: '', held: overall?.held ?? 0, attended: overall?.attended ?? 0, pct: overall?.pct ?? null, target, left: overall?.left ?? null },
    ...rows.filter((r) => r.id),
  ];
  const cur = options.find((o) => String(o.id) === String(selectedId)) || options[0];

  const t = Number(cur.target ?? target ?? 75);
  const a = cur.attended;
  const h = cur.held;
  const left = cur.left ?? null;
  const known = left != null;
  const hasData = h > 0;

  const now = pctOf(a, h);
  const nowStatus = statusOf(now, t);
  const budget = skipBudget(a, h, t);
  const need = needToAttend(a, h, t);
  const plan = known && hasData ? semesterPlan(a, h, left, t) : null;

  const showSim = hasData && !(known && left === 0);
  const cap = known ? Math.max(1, Math.min(MAX, left)) : MAX;
  const count = Math.min(rawCount, cap);
  const setCountSafe = (n) => setCount(Math.max(1, Math.min(cap, n)));

  const afterFn = mode === 'skip' ? afterSkip : afterAttend;
  const after = afterFn(a, h, count);
  const delta = after != null && now != null ? after - now : null;
  const afterTone = STATUS_META[statusOf(after, t)].tone;
  const planAfter = known && showSim ? semesterPlan(mode === 'skip' ? a : a + count, h + count, left - count, t) : null;

  const strip = Array.from({ length: cap }, (_, i) => {
    const k = i + 1;
    const p = afterFn(a, h, k);
    return { k, p, s: statusOf(p, t) };
  });

  const verdict = buildVerdict({ hasData, now, t, known, left, plan, budget, need, a, h });
  const VerdictIcon = verdict.icon;
  const vBox = palette.box[verdict.tone] || palette.box.neutral;

  const thirdStat = !hasData
    ? { label: 'Safe skips left', value: '-' }
    : plan
      ? { label: 'You can skip', value: plan.canReach ? plan.canSkip : '-', hint: plan.canReach ? `of ${left} left` : 'target out of reach' }
      : now >= t
        ? { label: 'Safe skips left', value: budget === Infinity ? 'Any' : budget }
        : { label: 'Classes to recover', value: Number.isFinite(need) ? need : '-' };

  return (
    <Card style={{ padding: 18 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '600', color: colors.ink }}>Attendance planner</Text>
          <Text style={{ fontSize: 13.5, color: colors.muted, marginTop: 4, lineHeight: 19 }}>
            Thinking of skipping a class? Pick a subject and see what happens to your percentage, now and by the end of the semester.
          </Text>
        </View>
        <Badge tone="brand">Target {t}%</Badge>
      </View>

      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink, marginTop: 20, marginBottom: 8 }}>1. Choose a subject</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {options.map((o) => {
          const on = String(o.id) === String(cur.id);
          const tone = STATUS_META[statusOf(o.pct, Number(o.target ?? target ?? 75))].tone;
          return (
            <Pressable
              key={o.id || 'all'}
              onPress={() => onSelect(o.id)}
              style={{
                height: 40,
                paddingHorizontal: 14,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: on ? colors.accent : colors.line,
                backgroundColor: on ? colors.accent : colors.surface,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {o.color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: o.color }} /> : null}
              <Text numberOfLines={1} style={{ maxWidth: 150, fontSize: 13, fontWeight: '600', color: on ? '#fff' : colors.body }}>
                {o.name}
              </Text>
              {o.pct != null && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: on ? 'rgba(255,255,255,0.85)' : palette.dot[tone] }} />
                  <Text style={{ fontSize: 12, color: on ? 'rgba(255,255,255,0.85)' : colors.muted }}>{Math.round(o.pct)}%</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
        <Stat
          label="Right now"
          value={fmtPct(now)}
          color={STATUS_META[nowStatus].tone === 'neutral' ? colors.ink : palette.text[STATUS_META[nowStatus].tone]}
        />
        <Stat label="Classes counted" value={String(a)} subValue={` of ${h}`} />
        <Stat
          label="Classes left"
          value={known ? String(left) : '-'}
          hint={known ? 'holidays excluded' : remainingStatus === 'error' ? "couldn't load" : undefined}
          loading={remainingStatus === 'loading' && !known}
        />
        <Stat label={thirdStat.label} value={String(thirdStat.value)} hint={thirdStat.hint} />
      </View>

      {remainingStatus === 'error' && (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 12 }}>
          <AlertTriangle size={15} color={colors.warnFg} style={{ marginTop: 2 }} />
          <Text style={{ flex: 1, fontSize: 12.5, color: colors.warnFg }}>
            Couldn't load your upcoming classes{remainingMessage ? ` (${remainingMessage})` : ''}, so these predictions only use your current numbers.
          </Text>
        </View>
      )}

      <View
        style={{
          marginTop: 14,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: vBox.borderColor,
          backgroundColor: vBox.backgroundColor,
          padding: 14,
          flexDirection: 'row',
          gap: 12,
        }}
      >
        <VerdictIcon size={20} color={vBox.color} style={{ marginTop: 2 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: vBox.color }}>{verdict.title}</Text>
          <Text style={{ fontSize: 13.5, lineHeight: 19, color: vBox.color, marginTop: 3 }}>{verdict.text}</Text>
        </View>
      </View>

      {plan && left > 0 && (
        <View style={{ marginTop: 14, borderRadius: 14, backgroundColor: colors.inset, padding: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <CalendarClock size={16} color={colors.accentSoft} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>The rest of the semester</Text>
            </View>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {plural(left, 'class')} left, finishing between{' '}
              <Text style={{ fontWeight: '700', color: colors.ink }}>{fmtPct(plan.worst)}</Text> and{' '}
              <Text style={{ fontWeight: '700', color: colors.ink }}>{fmtPct(plan.best)}</Text>
            </Text>
          </View>
          <Outlook plan={plan} now={now} t={t} />
        </View>
      )}

      {showSim && (
        <View style={{ marginTop: 22 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 8 }}>2. Try a scenario</Text>

          <View
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              padding: 4,
              borderRadius: 999,
              backgroundColor: colors.inset,
              borderWidth: 1,
              borderColor: colors.line,
              gap: 4,
            }}
          >
            {[
              { k: 'skip', l: 'If I skip', icon: TrendingDown },
              { k: 'attend', l: 'If I attend', icon: TrendingUp },
            ].map(({ k, l, icon: Icon }) => {
              const on = mode === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setMode(k)}
                  style={{
                    height: 38,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    backgroundColor: on ? colors.accent : 'transparent',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Icon size={15} color={on ? '#fff' : colors.body} />
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: on ? '#fff' : colors.body }}>{l}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: 999,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                padding: 4,
              }}
            >
              <Pressable
                onPress={() => setCountSafe(count - 1)}
                disabled={count <= 1}
                style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: count <= 1 ? 0.35 : 1 }}
              >
                <Minus size={16} color={colors.ink} />
              </Pressable>
              <Text style={{ minWidth: 84, textAlign: 'center', fontSize: 14, fontWeight: '600', color: colors.ink }}>
                {plural(count, 'class')}
              </Text>
              <Pressable
                onPress={() => setCountSafe(count + 1)}
                disabled={count >= cap}
                style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: count >= cap ? 0.35 : 1 }}
              >
                <Plus size={16} color={colors.ink} />
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <RangeSlider min={1} max={cap} step={1} value={count} disabled={cap === 1} onChange={setCountSafe} />
            </View>
          </View>

          {known && left > MAX && (
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>
              Scenarios go up to {MAX} classes. Your whole semester outlook is shown above.
            </Text>
          )}

          <View style={{ marginTop: 14, borderRadius: 14, backgroundColor: colors.inset, padding: 16 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
              <View>
                <Text style={{ fontSize: 12.5, color: colors.muted }}>Before</Text>
                <Text style={{ fontSize: 26, fontWeight: '700', color: colors.ink }}>{fmtPct(now)}</Text>
              </View>
              <ArrowRight size={20} color={colors.faint} />
              <View>
                <Text style={{ fontSize: 12.5, color: colors.muted }}>After</Text>
                <Text style={{ fontSize: 26, fontWeight: '700', color: palette.text[afterTone] || colors.ink }}>{fmtPct(after)}</Text>
              </View>
              {delta != null && (
                <Badge tone={delta < 0 ? 'red' : delta > 0 ? 'green' : 'neutral'}>
                  {delta > 0 ? '+' : ''}
                  {round1(delta)} pts
                </Badge>
              )}
            </View>

            <View style={{ marginTop: 14 }}>
              <ProgressBar value={after || 0} target={t} />
              <Text style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>The dark tick marks your {t}% target.</Text>
            </View>

            <Text style={{ fontSize: 14, color: colors.ink, marginTop: 12, lineHeight: 20 }}>
              {mode === 'skip'
                ? `If you skip the next ${plural(count, 'class')}, you will have attended ${a} of ${h + count} = ${fmtPct(after)}. `
                : `If you attend the next ${plural(count, 'class')}, you will have attended ${a + count} of ${h + count} = ${fmtPct(after)}. `}
              {after >= t ? `That is ${round1(after - t)} points above your target.` : `That is ${round1(t - after)} points below your target.`}
            </Text>

            {planAfter && (
              <Text style={{ fontSize: 13, color: colors.body, marginTop: 6, lineHeight: 19 }}>
                {left - count === 0
                  ? 'That would use up every remaining class.'
                  : planAfter.canReach
                    ? `After that, ${plural(left - count, 'class')} would be left. You would need to attend ${planAfter.mustAttend} of them and could skip ${planAfter.canSkip}.`
                    : `After that, even attending all ${plural(left - count, 'remaining class')} would leave you at ${fmtPct(planAfter.best)}, below ${t}%.`}
              </Text>
            )}
          </View>

          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink, marginTop: 18, marginBottom: 8 }}>
            {mode === 'skip' ? 'What each extra skip costs' : 'How fast attending helps'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {strip.map(({ k, p, s }) => {
              const b = palette.box[STATUS_META[s].tone];
              const selected = k === count;
              return (
                <Pressable
                  key={k}
                  onPress={() => setCountSafe(k)}
                  style={{
                    width: '18.5%',
                    borderRadius: 12,
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? colors.accent : b.borderColor,
                    backgroundColor: b.backgroundColor,
                    paddingVertical: 8,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 11, color: b.color, opacity: 0.75 }}>{k}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: b.color }}>{p == null ? '-' : `${Math.round(p)}%`}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 }}>
            {[
              { c: colors.okSolid, l: 'At or above target' },
              { c: colors.warnSolid, l: 'Within 3 points of it' },
              { c: colors.badSolid, l: 'Below target' },
            ].map((it) => (
              <View key={it.l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: it.c }} />
                <Text style={{ fontSize: 12, color: colors.muted }}>{it.l}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <Pressable
        onPress={() => setHowOpen((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18, paddingVertical: 8 }}
      >
        <Info size={15} color={colors.accentSoft} />
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accentSoft }}>How is this calculated?</Text>
        <ChevronDown size={15} color={colors.accentSoft} style={{ transform: [{ rotate: howOpen ? '180deg' : '0deg' }] }} />
      </Pressable>
      {howOpen && (
        <View style={{ gap: 6, marginTop: 6, paddingLeft: 6 }}>
          {[
            'Percentage = classes attended / classes held x 100. Counts are in class units, so a 2-unit lab counts twice.',
            'Only classes marked present or absent are counted. Pending, excused and cancelled classes do not change your percentage.',
            'Classes left = classes still pending from today to the end of the semester. Holidays and cancelled classes are already removed.',
            'Best finish = you attend every class left. Worst finish = you skip every class left.',
            'You must attend = the fewest of the classes left that still gets you to your target by the end. You can skip = the rest.',
            'If a class you planned to skip is later cancelled, it will not count against you either way.',
          ].map((line, i) => (
            <Text key={i} style={{ fontSize: 13, color: colors.body, lineHeight: 19 }}>
              • {line}
            </Text>
          ))}
        </View>
      )}
    </Card>
  );
};

export default AttendancePlanner;

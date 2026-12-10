import React, { useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Minus,
  Plus,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react-native';
import { Badge, Card, ProgressBar, RangeSlider } from './Ui';
import { Segmented, SectionHead } from './FormKit';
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

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const MAX = 10;
const fmtPct = (n) => (n == null ? '-' : `${round1(n)}%`);
const clamp = (v) => Math.max(0, Math.min(100, v));
const animate = () => LayoutAnimation.configureNext(LayoutAnimation.create(160, 'easeInEaseOut', 'opacity'));

/* ───────── Collapsible panel ───────── */
const Fold = ({ icon: Icon, title, summary, open, onToggle, children, flat }) => {
  const { colors } = useThemeTokens();
  return (
    <View
      style={[
        styles.fold,
        flat
          ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft }
          : { backgroundColor: colors.inset, borderRadius: 14 },
      ]}
    >
      <Pressable
        onPress={() => {
          animate();
          onToggle();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.foldHead}
      >
        {Icon ? <Icon size={15} color={colors.accent} /> : null}
        <Text numberOfLines={1} style={[styles.foldTitle, { color: colors.ink }]}>
          {title}
        </Text>
        {summary && !open ? (
          <Text numberOfLines={1} style={[styles.foldSummary, { color: colors.muted }]}>
            {summary}
          </Text>
        ) : (
          <View style={styles.flex1} />
        )}
        {open ? <ChevronUp size={16} color={colors.faint} /> : <ChevronDown size={16} color={colors.faint} />}
      </Pressable>
      {open ? <View style={styles.foldBody}>{children}</View> : null}
    </View>
  );
};

/* ───────── Small stat cell ───────── */
const Stat = ({ label, value, subValue, color, first }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={[styles.stat, !first && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line }]}>
      <Text numberOfLines={1} style={[styles.statLabel, { color: colors.muted }]}>
        {label}
      </Text>
      <Text numberOfLines={1} style={[styles.statValue, { color: color || colors.ink }]}>
        {value}
        {subValue ? <Text style={[styles.statSub, { color: colors.muted }]}>{subValue}</Text> : null}
      </Text>
    </View>
  );
};

/* ───────── Big hero tile (Can skip / Classes left) ───────── */
const BigTile = ({ label, value, sub, box, loading }) => {
  const { colors } = useThemeTokens();
  const b = box || {};
  return (
    <View
      style={[
        styles.bigTile,
        { backgroundColor: b.backgroundColor || colors.inset, borderColor: b.borderColor || colors.lineSoft },
      ]}
    >
      <Text numberOfLines={1} style={[styles.bigLabel, { color: b.color || colors.muted }]}>
        {label}
      </Text>
      <View style={styles.bigLine}>
        {loading ? (
          <View style={[styles.bigSkel, { backgroundColor: colors.line }]} />
        ) : (
          <Text numberOfLines={1} style={[styles.bigValue, { color: b.color || colors.ink }]}>
            {value}
          </Text>
        )}
        {sub ? (
          <Text numberOfLines={1} style={[styles.bigSub, { color: b.color || colors.muted }]}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

/* ───────── Split bar: must attend vs can skip ───────── */
const SplitBar = ({ must, skip }) => {
  const { colors } = useThemeTokens();
  const total = must + skip;
  if (!total) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.split, { backgroundColor: colors.track }]}>
        {must > 0 ? <View style={{ flex: must, backgroundColor: colors.accent, borderRadius: 999 }} /> : null}
        {skip > 0 ? <View style={{ flex: skip, backgroundColor: colors.okSolid, borderRadius: 999 }} /> : null}
      </View>
      <View style={styles.splitLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.sq, { backgroundColor: colors.accent }]} />
          <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>
            Must attend <Text style={{ fontWeight: '700', color: colors.ink }}>{must}</Text>
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.sq, { backgroundColor: colors.okSolid }]} />
          <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>
            Can skip <Text style={{ fontWeight: '700', color: colors.ink }}>{skip}</Text>
          </Text>
        </View>
      </View>
    </View>
  );
};

/* ───────── Semester outlook bar ───────── */
const Outlook = ({ plan, now, t }) => {
  const { colors } = useThemeTokens();
  const low = Math.min(plan.worst, t, now ?? 100);
  const lo = Math.max(0, Math.floor((low - 8) / 10) * 10);
  const pos = (v) => clamp(((v - lo) / (100 - lo)) * 100);
  const from = pos(plan.worst);
  const to = pos(plan.best);

  return (
    <View style={styles.outWrap}>
      <View style={[styles.outTrack, { backgroundColor: colors.track }]}>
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
      <View style={styles.outScale}>
        <Text style={[styles.smallText, { color: colors.muted }]}>{lo}%</Text>
        <Text style={[styles.smallText, { color: colors.muted }]}>100%</Text>
      </View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: colors.surface, borderWidth: 3, borderColor: colors.ink }} />
          <Text style={[styles.smallText, { color: colors.muted }]}>You now</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={{ width: 2, height: 11, borderRadius: 1, backgroundColor: colors.tickStrong }} />
          <Text style={[styles.smallText, { color: colors.muted }]}>Target</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={{ width: 16, height: 7, borderRadius: 4, backgroundColor: colors.accent }} />
          <Text style={[styles.smallText, { color: colors.muted }]}>Where you can finish</Text>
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

const HOW_LINES = [
  'Percentage = classes attended / classes held x 100. Counts are in class units, so a 2-unit lab counts twice.',
  'Only classes marked present or absent are counted. Pending, excused and cancelled classes do not change your percentage.',
  'Classes left = classes still pending from today to the end of the semester. Holidays and cancelled classes are already removed.',
  'Best finish = you attend every class left. Worst finish = you skip every class left.',
  'You must attend = the fewest of the classes left that still gets you to your target by the end. You can skip = the rest.',
  'If a class you planned to skip is later cancelled, it will not count against you either way.',
];

const AttendancePlanner = ({ rows, overall, target, selectedId, onSelect, remainingStatus = 'ready', remainingMessage = '' }) => {
  const { colors } = useThemeTokens();
  const palette = getTonePalette(colors);
  const [mode, setMode] = useState('skip');
  const [rawCount, setCount] = useState(2);
  const [open, setOpen] = useState({ picker: false, outlook: false, scenario: true, strip: false, how: false });
  const flip = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const txt = (tone) => (tone === 'neutral' || !palette.text[tone] ? colors.ink : palette.text[tone]);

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
  const nowTone = STATUS_META[statusOf(now, t)].tone;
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

  /* hero tiles */
  let skipTile;
  if (!hasData) skipTile = { label: 'Can skip', value: '-', tone: 'neutral' };
  else if (plan) {
    skipTile = plan.canReach
      ? { label: 'Can skip', value: plan.canSkip, sub: `of ${left} left`, tone: plan.canSkip > 0 ? 'green' : 'amber' }
      : { label: 'Can skip', value: '-', sub: 'out of reach', tone: 'red' };
  } else if (now >= t) {
    skipTile = { label: 'Can skip', value: budget === Infinity ? 'Any' : budget, sub: 'in a row', tone: budget > 0 ? 'green' : 'amber' };
  } else {
    skipTile = { label: 'To recover', value: Number.isFinite(need) ? need : '-', sub: 'in a row', tone: 'red' };
  }
  const skipBox = palette.box[skipTile.tone] || palette.box.neutral;
  const leftBox = palette.box.neutral;

  const pickerList = (
    <ScrollView nestedScrollEnabled style={styles.pickerList} showsVerticalScrollIndicator={false}>
      {options.map((o) => {
        const on = String(o.id) === String(cur.id);
        const tone = STATUS_META[statusOf(o.pct, Number(o.target ?? target ?? 75))].tone;
        return (
          <Pressable
            key={o.id || 'all'}
            onPress={() => {
              animate();
              onSelect(o.id);
              setOpen((s) => ({ ...s, picker: false }));
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.pickRow,
              { backgroundColor: on ? colors.brandBg : pressed ? colors.inset : 'transparent' },
            ]}
          >
            <View style={[styles.pickDot, { backgroundColor: o.color || colors.accent }]} />
            <View style={styles.flex1}>
              <Text numberOfLines={1} style={[styles.pickName, { color: colors.ink }]}>
                {o.name}
              </Text>
              <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>
                {o.attended}/{o.held} attended{o.left != null ? `  ·  ${o.left} left` : ''}
              </Text>
            </View>
            {o.pct != null ? (
              <Text style={[styles.pickPct, { color: txt(tone) }]}>{Math.round(o.pct)}%</Text>
            ) : (
              <Text style={[styles.pickPct, { color: colors.faint }]}>-</Text>
            )}
            {on ? <Check size={16} color={colors.accent} /> : <View style={{ width: 16 }} />}
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <Card style={styles.card}>
      <SectionHead
        icon={Calculator}
        title="Attendance planner"
        sub="See what skipping a class does to your percentage."
        right={<Badge tone="brand">Target {t}%</Badge>}
      />

      {/* Subject selector */}
      <View style={[styles.picker, { borderColor: open.picker ? colors.accent : colors.lineSoft, backgroundColor: colors.surface }]}>
        <Pressable
          onPress={() => {
            animate();
            flip('picker');
          }}
          accessibilityRole="button"
          accessibilityLabel="Choose subject"
          accessibilityState={{ expanded: open.picker }}
          style={styles.pickerHead}
        >
          <View style={[styles.pickDot, { backgroundColor: cur.color || colors.accent, width: 12, height: 12, borderRadius: 6 }]} />
          <View style={styles.flex1}>
            <Text style={[styles.eyebrow, { color: colors.muted }]}>SUBJECT</Text>
            <Text numberOfLines={1} style={[styles.pickerName, { color: colors.ink }]}>
              {cur.name}
            </Text>
          </View>
          <View style={styles.pickerRight}>
            <Text numberOfLines={1} style={[styles.pickerPct, { color: txt(nowTone) }]}>
              {fmtPct(now)}
            </Text>
            <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>
              {a}/{h} attended
            </Text>
          </View>
          {open.picker ? <ChevronUp size={18} color={colors.faint} /> : <ChevronDown size={18} color={colors.faint} />}
        </Pressable>
        {open.picker ? (
          <View style={[styles.pickerBody, { borderTopColor: colors.lineSoft }]}>{pickerList}</View>
        ) : null}
      </View>

      {/* Hero tiles */}
      <View style={styles.bigRow}>
        <BigTile label={skipTile.label.toUpperCase()} value={String(skipTile.value)} sub={skipTile.sub} box={skipBox} />
        <BigTile
          label="CLASSES LEFT"
          value={known ? String(left) : '-'}
          sub={known ? 'no holidays' : remainingStatus === 'error' ? "couldn't load" : undefined}
          box={leftBox}
          loading={remainingStatus === 'loading' && !known}
        />
      </View>

      {plan && plan.canReach && left > 0 ? <SplitBar must={plan.mustAttend} skip={plan.canSkip} /> : null}

      {remainingStatus === 'error' && (
        <View style={styles.warnRow}>
          <AlertTriangle size={14} color={colors.warnFg} style={{ marginTop: 2 }} />
          <Text style={[styles.warnText, { color: colors.warnFg }]}>
            Couldn't load your upcoming classes{remainingMessage ? ` (${remainingMessage})` : ''}, so these predictions only use your current numbers.
          </Text>
        </View>
      )}

      {/* Verdict */}
      <View style={[styles.verdict, { borderColor: vBox.borderColor, backgroundColor: vBox.backgroundColor }]}>
        <View style={[styles.verdictTile, { backgroundColor: colors.surface }]}>
          <VerdictIcon size={16} color={vBox.color} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.verdictTitle, { color: vBox.color }]}>{verdict.title}</Text>
          <Text style={[styles.verdictText, { color: vBox.color }]}>{verdict.text}</Text>
        </View>
      </View>

      {/* Quick numbers */}
      <View style={[styles.statsRow, { backgroundColor: colors.inset }]}>
        <Stat first label="RIGHT NOW" value={fmtPct(now)} color={txt(nowTone)} />
        <Stat label="COUNTED" value={String(a)} subValue={` of ${h}`} />
        <Stat label="TARGET" value={`${t}%`} />
      </View>

      {/* Scenario */}
      {showSim && (
        <Fold
          icon={SlidersHorizontal}
          title="Try a scenario"
          summary={`${mode === 'skip' ? 'Skip' : 'Attend'} ${count} → ${fmtPct(after)}`}
          open={open.scenario}
          onToggle={() => flip('scenario')}
        >
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { key: 'skip', label: 'If I skip', icon: TrendingDown },
              { key: 'attend', label: 'If I attend', icon: TrendingUp },
            ]}
          />

          {/* Stepper + quick picks: single row, never wraps */}
          <View style={styles.stepperRow}>
            <View style={[styles.stepper, { backgroundColor: colors.surface, borderColor: colors.lineSoft }]}>
              <Pressable
                onPress={() => setCountSafe(count - 1)}
                disabled={count <= 1}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="One fewer class"
                style={({ pressed }) => [
                  styles.stepBtn,
                  { opacity: count <= 1 ? 0.35 : 1, backgroundColor: pressed ? colors.inset : 'transparent' },
                ]}
              >
                <Minus size={15} color={colors.ink} />
              </Pressable>
              <Text numberOfLines={1} style={[styles.stepCount, { color: colors.ink }]}>
                {plural(count, 'class')}
              </Text>
              <Pressable
                onPress={() => setCountSafe(count + 1)}
                disabled={count >= cap}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="One more class"
                style={({ pressed }) => [
                  styles.stepBtn,
                  { opacity: count >= cap ? 0.35 : 1, backgroundColor: pressed ? colors.inset : 'transparent' },
                ]}
              >
                <Plus size={15} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.quickRow}>
              {[1, 2, 3, 5]
                .filter((n) => n <= cap)
                .map((n) => {
                  const on = n === count;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setCountSafe(n)}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[
                        styles.quick,
                        on
                          ? { backgroundColor: colors.accent, borderColor: colors.accent }
                          : { backgroundColor: colors.surface, borderColor: colors.lineSoft },
                      ]}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: on ? '#FFFFFF' : colors.body }}>{n}</Text>
                    </Pressable>
                  );
                })}
            </View>
          </View>

          <RangeSlider min={1} max={cap} step={1} value={count} disabled={cap === 1} onChange={setCountSafe} />

          {known && left > MAX && (
            <Text style={[styles.smallText, { color: colors.muted }]}>
              Scenarios go up to {MAX} classes. See the whole-semester outlook below.
            </Text>
          )}

          {/* Result card */}
          <View style={[styles.result, { backgroundColor: colors.surface, borderColor: palette.box[afterTone]?.borderColor || colors.lineSoft }]}>
            <View style={styles.resultTop}>
              <View style={styles.resultCol}>
                <Text style={[styles.eyebrow, { color: colors.muted }]}>BEFORE</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.resultBig, { color: colors.muted }]}>
                  {fmtPct(now)}
                </Text>
              </View>
              <ArrowRight size={16} color={colors.faint} />
              <View style={styles.resultCol}>
                <Text style={[styles.eyebrow, { color: colors.muted }]}>AFTER</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.resultBig, { color: txt(afterTone) }]}>
                  {fmtPct(after)}
                </Text>
              </View>
              {delta != null && (
                <View style={styles.deltaWrap}>
                  <Badge tone={delta < 0 ? 'red' : delta > 0 ? 'green' : 'neutral'}>
                    {delta > 0 ? '+' : ''}
                    {round1(delta)} pts
                  </Badge>
                </View>
              )}
            </View>

            <View style={{ marginTop: 10 }}>
              <ProgressBar value={after || 0} target={t} />
              <Text style={[styles.smallText, { color: colors.muted, marginTop: 5 }]}>
                {after >= t
                  ? `${round1(after - t)} points above your ${t}% target (dark tick)`
                  : `${round1(t - after)} points below your ${t}% target (dark tick)`}
              </Text>
            </View>

            {planAfter ? (
              left - count === 0 ? (
                <Text style={[styles.resultSub, { color: colors.body }]}>That would use up every remaining class.</Text>
              ) : planAfter.canReach ? (
                <View style={styles.afterRow}>
                  <View style={[styles.afterCell, { backgroundColor: colors.inset }]}>
                    <Text numberOfLines={1} style={[styles.afterVal, { color: colors.ink }]}>{left - count}</Text>
                    <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>left after</Text>
                  </View>
                  <View style={[styles.afterCell, { backgroundColor: colors.inset }]}>
                    <Text numberOfLines={1} style={[styles.afterVal, { color: colors.accent }]}>{planAfter.mustAttend}</Text>
                    <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>must attend</Text>
                  </View>
                  <View style={[styles.afterCell, { backgroundColor: colors.inset }]}>
                    <Text numberOfLines={1} style={[styles.afterVal, { color: colors.okFg }]}>{planAfter.canSkip}</Text>
                    <Text numberOfLines={1} style={[styles.smallText, { color: colors.muted }]}>can skip</Text>
                  </View>
                </View>
              ) : (
                <Text style={[styles.resultSub, { color: colors.badFg }]}>
                  After that, even attending all {plural(left - count, 'remaining class')} would leave you at {fmtPct(planAfter.best)}, below {t}%.
                </Text>
              )
            ) : null}

            <Text style={[styles.resultSub, { color: colors.body }]}>
              {mode === 'skip'
                ? `Skip the next ${plural(count, 'class')}: ${a} of ${h + count} attended.`
                : `Attend the next ${plural(count, 'class')}: ${a + count} of ${h + count} attended.`}
            </Text>
          </View>

          {/* Per-class strip */}
          <Fold
            flat
            title={mode === 'skip' ? 'What each extra skip costs' : 'How fast attending helps'}
            open={open.strip}
            onToggle={() => flip('strip')}
          >
            <View style={styles.strip}>
              {strip.map(({ k, p, s }) => {
                const b = palette.box[STATUS_META[s].tone];
                const selected = k === count;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setCountSafe(k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${k} classes, ${p == null ? 'no value' : `${Math.round(p)} percent`}`}
                    style={[
                      styles.stripTile,
                      {
                        borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                        borderColor: selected ? colors.accent : b.borderColor,
                        backgroundColor: b.backgroundColor,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 10, color: b.color, opacity: 0.75 }}>{k}</Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 12, fontWeight: '700', color: b.color }}>
                      {p == null ? '-' : `${Math.round(p)}%`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.legendRow}>
              {[
                { c: colors.okSolid, l: 'At or above target' },
                { c: colors.warnSolid, l: 'Within 3 points' },
                { c: colors.badSolid, l: 'Below target' },
              ].map((it) => (
                <View key={it.l} style={styles.legendItem}>
                  <View style={[styles.sq, { backgroundColor: it.c, borderRadius: 4 }]} />
                  <Text style={[styles.smallText, { color: colors.muted }]}>{it.l}</Text>
                </View>
              ))}
            </View>
          </Fold>
        </Fold>
      )}

      {/* Rest of semester */}
      {plan && left > 0 && (
        <Fold
          icon={CalendarClock}
          title="Rest of the semester"
          summary={`${fmtPct(plan.worst)} to ${fmtPct(plan.best)}`}
          open={open.outlook}
          onToggle={() => flip('outlook')}
        >
          <Text style={[styles.panelSub, { color: colors.muted }]}>
            {plural(left, 'class')} left, finishing between{' '}
            <Text style={{ fontWeight: '700', color: colors.ink }}>{fmtPct(plan.worst)}</Text> and{' '}
            <Text style={{ fontWeight: '700', color: colors.ink }}>{fmtPct(plan.best)}</Text>
          </Text>
          <Outlook plan={plan} now={now} t={t} />
        </Fold>
      )}

      {/* How it works */}
      <Fold flat icon={Info} title="How is this calculated?" open={open.how} onToggle={() => flip('how')}>
        <View style={{ gap: 7 }}>
          {HOW_LINES.map((line, i) => (
            <View key={i} style={styles.howRow}>
              <View style={[styles.howDot, { backgroundColor: colors.brandDot }]} />
              <Text style={[styles.howText, { color: colors.body }]}>{line}</Text>
            </View>
          ))}
        </View>
      </Fold>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: 22, gap: 10, overflow: 'hidden' },
  flex1: { flex: 1, minWidth: 0 },
  smallText: { fontSize: 11.5 },
  eyebrow: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7 },
  sq: { width: 9, height: 9, borderRadius: 3 },

  /* collapsible */
  fold: { overflow: 'hidden' },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12 },
  foldTitle: { fontSize: 13.5, fontWeight: '700', flexShrink: 0, maxWidth: '70%' },
  foldSummary: { flex: 1, minWidth: 0, fontSize: 12.5, textAlign: 'right' },
  foldBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 10 },

  /* subject picker */
  picker: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  pickerHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 12, paddingVertical: 8 },
  pickerName: { fontSize: 15, fontWeight: '700', marginTop: 1 },
  pickerRight: { alignItems: 'flex-end', flexShrink: 0, maxWidth: '40%' },
  pickerPct: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  pickerBody: { borderTopWidth: StyleSheet.hairlineWidth, padding: 6 },
  pickerList: { maxHeight: 264 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12 },
  pickDot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  pickName: { fontSize: 14, fontWeight: '600' },
  pickPct: { fontSize: 14, fontWeight: '800', minWidth: 40, textAlign: 'right', flexShrink: 0 },

  /* hero tiles */
  bigRow: { flexDirection: 'row', gap: 8 },
  bigTile: { flex: 1, minWidth: 0, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 7 },
  bigLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7 },
  bigLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6, minWidth: 0 },
  bigValue: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, lineHeight: 30, flexShrink: 0 },
  bigSub: { flex: 1, minWidth: 0, fontSize: 11, opacity: 0.85 },
  bigSkel: { height: 22, width: 40, borderRadius: 8, marginVertical: 4 },
  split: { height: 8, borderRadius: 999, overflow: 'hidden', flexDirection: 'row', gap: 2 },
  splitLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  warnRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  warnText: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 17 },

  /* verdict */
  verdict: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 10, flexDirection: 'row', gap: 10 },
  verdictTile: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  verdictTitle: { fontSize: 14, fontWeight: '700' },
  verdictText: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },

  /* stats row */
  statsRow: { flexDirection: 'row', borderRadius: 14, paddingVertical: 9 },
  stat: { flex: 1, minWidth: 0, paddingHorizontal: 12 },
  statLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7 },
  statValue: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4, marginTop: 1 },
  statSub: { fontSize: 12, fontWeight: '500', letterSpacing: 0 },

  /* outlook */
  panelSub: { fontSize: 13, lineHeight: 18 },
  outWrap: { paddingHorizontal: 8 },
  outTrack: { height: 10, borderRadius: 999, marginTop: 12, justifyContent: 'center' },
  outScale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },

  /* scenario */
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, padding: 2, flexShrink: 0 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  stepCount: { minWidth: 64, textAlign: 'center', fontSize: 13, fontWeight: '700' },
  quickRow: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 5 },
  quick: { width: 32, height: 34, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },

  result: { borderRadius: 16, borderWidth: 1, padding: 12 },
  resultTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resultCol: { flexShrink: 1, minWidth: 0 },
  resultBig: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6 },
  deltaWrap: { marginLeft: 'auto', flexShrink: 0 },
  resultSub: { fontSize: 12.5, lineHeight: 18, marginTop: 8 },
  afterRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  afterCell: { flex: 1, minWidth: 0, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center' },
  afterVal: { fontSize: 19, fontWeight: '800' },

  strip: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 5, rowGap: 5 },
  stripTile: { width: '17.6%', borderRadius: 10, paddingVertical: 5, paddingHorizontal: 2, alignItems: 'center', minHeight: 40 },

  /* how it works */
  howRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  howDot: { width: 5, height: 5, borderRadius: 3, marginTop: 7, flexShrink: 0 },
  howText: { flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 18 },
});

export default AttendancePlanner;
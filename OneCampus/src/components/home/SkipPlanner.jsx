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
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  Minus,
  Plus,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react-native';
import { GlassCard, glassSurface } from '@/components/Glass';
import { useThemeTokens } from '@/styles/darkTheme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/* ───────── helpers ───────── */
const EPS = 1e-9;
const GOALS = [60, 65, 70, 75, 80, 85, 90];
const animate = () => LayoutAnimation.configureNext(LayoutAnimation.create(160, 'easeInEaseOut', 'opacity'));
const clamp = (v) => Math.max(0, Math.min(100, v));
const pctOf = (a, h) => (h ? (a / h) * 100 : null);
const fmt = (n) => (n == null ? '–' : `${(Math.round(n * 10) / 10).toFixed(1)}%`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;

const planOf = (a, h, left, goal) => {
  const total = h + left;
  const need = Math.max(0, Math.ceil((goal / 100) * total - a - EPS));
  const canReach = need <= left;
  return { total, need, canReach, canSkip: canReach ? left - need : 0, best: total ? ((a + left) / total) * 100 : 0 };
};

/* classes in a row needed to be at goal right now */
const inARow = (a, h, goal) => {
  if (pctOf(a, h) >= goal - EPS) return 0;
  if (goal >= 100) return Infinity;
  return Math.max(0, Math.ceil((goal * h - 100 * a) / (100 - goal) - EPS));
};

/* Dark mode: flat, fused glass (same as AttendanceCard / ScheduleCard) — no glow, no blur */
const DARK = {
  fill: 'rgba(255,255,255,0.065)',
  press: 'rgba(255,255,255,0.10)',
  sel: 'rgba(255,255,255,0.13)',
  line: 'rgba(255,255,255,0.11)',
  selLine: 'rgba(255,255,255,0.20)',
  rim: 'rgba(255,255,255,0.20)',
  selRim: 'rgba(255,255,255,0.28)',
  track: 'rgba(255,255,255,0.08)',
  tick: 'rgba(255,255,255,0.35)',
};
const HAIR = StyleSheet.hairlineWidth;
const flat = ({ pressed, selected } = {}) => ({
  backgroundColor: selected ? DARK.sel : pressed ? DARK.press : DARK.fill,
  borderWidth: HAIR,
  borderColor: selected ? DARK.selLine : DARK.line,
  borderTopColor: selected ? DARK.selRim : DARK.rim,
});

/* Status colours kept in both themes. In dark, fills become glass and colour lives in text/lines. */
const tones = (c, dark) => {
  const t = (fg, bg, line, solid) => (dark ? { fg, bg: DARK.fill, line, solid } : { fg, bg, line, solid });
  return {
    ok: t(c.okFg, c.okBg, c.okLine, c.okSolid),
    warn: t(c.warnFg, c.warnBg, c.warnLine, c.warnSolid),
    bad: t(c.badFg || c.warnFg, c.badBg || c.warnBg, c.badLine || c.warnLine, c.badSolid || c.warnSolid),
    idle: {
      fg: c.muted,
      bg: dark ? DARK.fill : c.inset,
      line: dark ? DARK.line : c.lineSoft,
      solid: c.line,
    },
  };
};

/* ───────── small building blocks ───────── */
const Chip = ({ on, onPress, disabled, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      style={({ pressed }) => [
        dark ? flat({ pressed, selected: on }) : glassSurface(dark, { strong: on, pressed, shadow: false }),
        s.chip,
        on && !dark && { backgroundColor: colors.accent, borderColor: colors.accent },
        { opacity: disabled ? 0.35 : 1 },
      ]}
    >
      <Text style={[s.chipText, { color: on ? (dark ? colors.ink : colors.onAccent) : colors.body }]}>{children}</Text>
    </Pressable>
  );
};

/* one cell of the compact "can skip · left · must go" row */
const Stat = ({ value, label, color, divider }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[s.stat, divider && [s.divider, { borderLeftColor: dark ? DARK.line : colors.line }]]}
    >
      <Text numberOfLines={1} style={[s.statVal, { color: color || colors.ink }]}>{value}</Text>
      <Text numberOfLines={1} style={[s.statLabel, { color: colors.muted }]}>{label}</Text>
    </View>
  );
};

const Mini = ({ label, value, color }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[s.mini, dark ? flat() : { backgroundColor: colors.inset }]}>
      <Text numberOfLines={1} style={[s.miniVal, { color: color || colors.ink }]}>{value}</Text>
      <Text numberOfLines={2} style={[s.tiny, { color: colors.muted, textAlign: 'center' }]}>{label}</Text>
    </View>
  );
};

const Meter = ({ value, goal, solid }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[s.meter, { backgroundColor: dark ? DARK.track : colors.track || colors.line }]}>
      <View style={{ width: `${clamp(value ?? 0)}%`, height: '100%', borderRadius: 999, backgroundColor: solid, opacity: dark ? 0.8 : 1 }} />
      <View style={[s.tick, { left: `${clamp(goal)}%`, backgroundColor: dark ? DARK.tick : colors.tickStrong || colors.ink }]} />
    </View>
  );
};

/* collapsible block with a tappable header row */
const Block = ({ icon: Icon, title, right, open, onToggle, children, label }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View
      style={[
        s.block,
        dark
          ? [flat({ selected: open }), { borderWidth: HAIR }]
          : { backgroundColor: colors.inset, borderColor: open ? colors.ring : 'transparent' },
      ]}
    >
      <Pressable
        onPress={() => {
          animate();
          onToggle();
        }}
        accessibilityRole="button"
        accessibilityLabel={label || title}
        accessibilityState={{ expanded: open }}
        style={s.blockHead}
      >
        {Icon ? <Icon size={15} color={dark ? colors.body || colors.ink : colors.brandFg} /> : null}
        <View style={s.flex1}>{typeof title === 'string' ? <Text numberOfLines={1} style={[s.blockTitle, { color: colors.ink }]}>{title}</Text> : title}</View>
        {right}
        <ChevronDown size={17} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open ? <View style={s.blockBody}>{children}</View> : null}
    </View>
  );
};

/* ───────── main ───────── */
export default function SkipPlanner({ att, target, remaining, defaultOpen = true }) {
  const { colors, dark } = useThemeTokens();
  const T = tones(colors, dark);
  const well = dark ? flat() : { backgroundColor: colors.inset };
  const hair = dark ? DARK.line : colors.line;

  const [open, setOpen] = useState(defaultOpen);
  const [sel, setSel] = useState('all');
  const [custom, setCustom] = useState(null);
  const [mode, setMode] = useState('skip');
  const [count, setCount] = useState(1);
  const [ui, setUi] = useState({ subject: false, target: false, whatif: true });
  const flip = (k) => setUi((u) => ({ ...u, [k]: !u[k] }));

  const status = remaining?.status;
  const ready = status === 'ready';
  const subjects = att?.subjects || [];
  const leftFor = (id) => (ready ? remaining?.bySubject?.[String(id)] || 0 : null);
  const goalOf = (o) => Number(o.target ?? target ?? 75);

  const options = [
    {
      id: 'all',
      name: 'All subjects',
      att: att?.att ?? 0,
      held: att?.held ?? 0,
      target,
      left: ready ? subjects.reduce((n, x) => n + (leftFor(x.id) || 0), 0) : null,
    },
    ...subjects.map((x) => ({ ...x, left: leftFor(x.id) })),
  ];
  const cur = options.find((o) => o.id === sel) || options[0];

  const goal = custom ?? goalOf(cur);
  const a = cur.att;
  const h = cur.held;
  const left = cur.left ?? 0;
  const p = planOf(a, h, left, goal);
  const now = pctOf(a, h);
  const live = h > 0 && ready;
  const canSim = live && left > 0;

  const n = Math.max(1, Math.min(count, left || 1));
  const setN = (v) => setCount(Math.max(1, Math.min(left, v)));

  const pick = (id) => {
    animate();
    setSel(id);
    setCustom(null);
    setCount(1);
    setUi((u) => ({ ...u, subject: false }));
  };

  /* status line */
  let st;
  if (!h) st = { t: 'idle', icon: Info, msg: 'Mark a few classes to see predictions.' };
  else if (!ready)
    st = status === 'error'
      ? { t: 'warn', icon: AlertTriangle, msg: "Couldn't load upcoming classes." }
      : { t: 'idle', icon: CalendarClock, msg: 'Loading upcoming classes…' };
  else if (left === 0)
    st = now >= goal - EPS
      ? { t: 'ok', icon: CheckCircle2, msg: `Semester done at ${fmt(now)}. Target met.` }
      : { t: 'bad', icon: XCircle, msg: `Semester done at ${fmt(now)}, below ${goal}%.` };
  else if (!p.canReach) st = { t: 'bad', icon: XCircle, msg: `Out of reach. Best finish is ${fmt(p.best)}.` };
  else if (!p.canSkip) st = { t: 'warn', icon: AlertTriangle, msg: `Attend all ${left} to hold ${goal}%.` };
  else st = { t: 'ok', icon: CheckCircle2, msg: `Attend ${p.need} of ${left} and you're safe.` };
  const StIcon = st.icon;

  /* collapsed-card hook */
  const scope = cur.id === 'all' ? 'overall' : `in ${cur.name}`;
  let hook;
  if (!h) hook = 'Mark a few classes to unlock your skip count';
  else if (!ready) hook = status === 'error' ? "Couldn't load upcoming classes" : 'Counting your upcoming classes…';
  else if (left === 0) hook = 'No classes left. See where you finished';
  else if (!p.canReach) hook = `${goal}% is out of reach ${scope}. See your best finish`;
  else if (!p.canSkip) hook = `No skips left ${scope}. Check before missing one`;
  else hook = `You can skip ${plural(p.canSkip, 'class')} ${scope}`;
  const hookTone = T[st.t];
  const title = !open && canSim ? 'Thinking of bunking?' : 'Skip planner';

  /* what-if math */
  const skipping = mode === 'skip';
  const after = skipping ? pctOf(a, h + n) : pctOf(a + n, h + n);
  const delta = after != null && now != null ? after - now : null;
  const finish = p.total ? ((a + left - (skipping ? n : 0)) / p.total) * 100 : null;
  const budgetLeft = p.canSkip - n;
  const rowNeed = inARow(a + (skipping ? 0 : n), h + n, goal);

  let rt;
  let verdict;
  if (skipping) {
    rt = !p.canReach || budgetLeft < 0 ? T.bad : budgetLeft === 0 ? T.warn : T.ok;
    verdict = !p.canReach
      ? 'Target is already out of reach this semester.'
      : budgetLeft >= 0
        ? budgetLeft === 0
          ? 'That uses your whole skip budget. No more slips.'
          : `Safe. You'd still have ${plural(budgetLeft, 'skip')} to spare.`
        : `Too many. Keep it to ${p.canSkip} or you finish below ${goal}%.`;
  } else {
    rt = after >= goal - EPS ? T.ok : T.bad;
    verdict =
      after >= goal - EPS
        ? `You'd be at or above ${goal}% right after.`
        : Number.isFinite(rowNeed)
          ? `Still below ${goal}%. ${plural(rowNeed, 'more class')} in a row gets you there.`
          : `A ${goal}% target can't be reached after a miss.`;
  }

  const quick = [1, 2, 3, 5].filter((q) => q <= left);
  const goals = GOALS.includes(goal) ? GOALS : [...GOALS, goal].sort((x, y) => x - y);

  /* share of remaining classes: must go vs can skip */
  const splitBar =
    canSim && p.canReach ? (
      <View style={[s.split, { backgroundColor: dark ? DARK.track : colors.track || colors.line }]}>
        {p.need > 0 ? <View style={{ flex: p.need, backgroundColor: colors.accentSoft, borderRadius: 999, opacity: dark ? 0.75 : 1 }} /> : null}
        {p.canSkip > 0 ? <View style={{ flex: p.canSkip, backgroundColor: T.ok.solid, borderRadius: 999, opacity: dark ? 0.75 : 1 }} /> : null}
      </View>
    ) : null;

  return (
    <GlassCard radius={22}>
      <View style={s.card}>
        {/* Header (the whole collapsed card is tappable) */}
        <Pressable
          onPress={() => {
            animate();
            setOpen((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Skip planner' : `Skip planner. ${hook}`}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [!open && pressed && { opacity: 0.75 }]}
        >
          <View style={s.header}>
            <View style={[s.headIcon, dark ? flat() : { backgroundColor: colors.brandBg }]}>
              <CalendarClock size={16} color={dark ? colors.body || colors.ink : colors.brandFg} />
            </View>
            <View style={s.flex1}>
              <Text numberOfLines={1} style={[s.headTitle, { color: colors.ink }]}>{title}</Text>
              {!open ? (
                <Text numberOfLines={2} style={[s.headHook, { color: hookTone.fg }]}>{hook}</Text>
              ) : null}
            </View>
            {!open && canSim && p.canReach ? (
              <View style={[s.badge, { backgroundColor: hookTone.bg, borderColor: hookTone.line }]}>
                <Text style={[s.badgeNum, { color: hookTone.fg }]}>{p.canSkip}</Text>
                <Text style={[s.badgeLabel, { color: hookTone.fg }]}>{p.canSkip === 1 ? 'skip' : 'skips'}</Text>
              </View>
            ) : null}
            <ChevronDown size={19} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
          </View>

          {!open && canSim ? (
            <View style={s.teaser}>
              {splitBar}
              <View style={s.ctaRow}>
                <Text numberOfLines={1} style={[s.ctaText, { color: dark ? colors.ink : colors.brandFg }]}>
                  Check what one miss does to your %
                </Text>
                <ArrowRight size={14} color={dark ? colors.ink : colors.brandFg} />
              </View>
            </View>
          ) : null}
        </Pressable>

        {open && (
          <View style={s.body}>
            {/* 1 ─ Subject selector */}
            <Block
              open={ui.subject}
              onToggle={() => flip('subject')}
              label={`Subject: ${cur.name}. Change`}
              title={
                <View style={s.row}>
                  <View style={[s.dot, { backgroundColor: cur.color || colors.accentSoft }]} />
                  <Text numberOfLines={1} style={[s.blockTitle, { color: colors.ink, flexShrink: 1 }]}>{cur.name}</Text>
                </View>
              }
              right={<Text style={[s.tiny, { color: colors.muted }]}>{plural(options.length - 1, 'subject')}</Text>}
            >
              <ScrollView nestedScrollEnabled style={{ maxHeight: 240 }} showsVerticalScrollIndicator={false}>
                {options.map((o) => {
                  const on = o.id === cur.id;
                  const op = pctOf(o.att, o.held);
                  const ok = op != null && op >= goalOf(o) - EPS;
                  return (
                    <Pressable
                      key={String(o.id)}
                      onPress={() => pick(o.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={({ pressed }) => [
                        s.pickRow,
                        dark
                          ? on
                            ? flat({ selected: true })
                            : { backgroundColor: pressed ? DARK.press : 'transparent' }
                          : { backgroundColor: on ? colors.brandBg : pressed ? colors.accentTint : 'transparent' },
                      ]}
                    >
                      <View style={[s.dot, { backgroundColor: o.color || colors.accentSoft, opacity: dark ? 0.85 : 1 }]} />
                      <Text numberOfLines={1} style={[s.pickName, { color: colors.ink }]}>{o.name}</Text>
                      <Text style={[s.tiny, { color: colors.muted }]}>{o.left != null ? `${o.left} left` : ''}</Text>
                      <Text style={[s.pickPct, { color: op == null ? colors.muted : ok ? T.ok.fg : T.bad.fg }]}>
                        {op == null ? '–' : `${Math.round(op)}%`}
                      </Text>
                      {on ? <Check size={15} color={dark ? colors.ink : colors.brandFg} /> : <View style={{ width: 15 }} />}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Block>

            {/* 2 ─ Compact info strip */}
            <View style={[s.info, well]}>
              <View style={s.infoCell}>
                <Text numberOfLines={1} style={[s.tiny, { color: colors.muted }]}>NOW</Text>
                <Text numberOfLines={1} style={[s.infoVal, { color: now == null ? colors.muted : now >= goal - EPS ? T.ok.fg : T.bad.fg }]}>{fmt(now)}</Text>
              </View>
              <View style={[s.infoCell, s.divider, { borderLeftColor: hair }]}>
                <Text numberOfLines={1} style={[s.tiny, { color: colors.muted }]}>ATTENDED</Text>
                <Text numberOfLines={1} style={[s.infoVal, { color: colors.ink }]}>
                  {a}
                  <Text style={[s.infoOf, { color: colors.muted }]}>/{h}</Text>
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  animate();
                  flip('target');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Target ${goal} percent. Change`}
                accessibilityState={{ expanded: ui.target }}
                style={[s.infoCell, s.divider, { borderLeftColor: hair }]}
              >
                <Text numberOfLines={1} style={[s.tiny, { color: colors.muted }]}>TARGET {custom != null ? '•' : ''}</Text>
                <View style={s.row}>
                  <Text numberOfLines={1} style={[s.infoVal, { color: colors.brandFg }]}>{goal}%</Text>
                  <ChevronDown size={13} color={colors.brandFg} style={{ transform: [{ rotate: ui.target ? '180deg' : '0deg' }] }} />
                </View>
              </Pressable>
            </View>

            {ui.target && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
                {goals.map((gv) => (
                  <Chip key={gv} on={goal === gv} onPress={() => setCustom(gv === goalOf(cur) ? null : gv)}>
                    {gv}%
                  </Chip>
                ))}
              </ScrollView>
            )}

            {/* 3 ─ Key numbers, always one row */}
            <View style={[s.stats, well]}>
              <Stat
                value={live && p.canReach ? p.canSkip : '–'}
                label="can skip"
                color={!live ? colors.muted : !p.canReach ? T.bad.fg : p.canSkip ? T.ok.fg : T.warn.fg}
              />
              <Stat value={ready ? left : '–'} label="left" divider />
              <Stat value={live && p.canReach ? p.need : '–'} label="must go" color={colors.brandFg} divider />
            </View>

            {splitBar}

            <View
              style={[
                s.status,
                dark
                  ? [flat(), { borderColor: T[st.t].line, borderTopColor: T[st.t].line }]
                  : { backgroundColor: T[st.t].bg },
              ]}
            >
              <StIcon size={14} color={T[st.t].fg} />
              <Text numberOfLines={2} style={[s.statusText, { color: T[st.t].fg }]}>{st.msg}</Text>
            </View>

            {/* 4 ─ What if */}
            {canSim && (
              <Block
                icon={SlidersHorizontal}
                title="What if…"
                open={ui.whatif}
                onToggle={() => flip('whatif')}
                right={
                  !ui.whatif ? (
                    <Text style={[s.tiny, { color: colors.muted }]}>
                      {skipping ? 'Skip' : 'Attend'} {n} → {fmt(after)}
                    </Text>
                  ) : null
                }
              >
                {/* segmented */}
                <View style={[s.seg, well]}>
                  {[
                    { k: 'skip', l: 'I skip', I: TrendingDown },
                    { k: 'attend', l: 'I attend', I: TrendingUp },
                  ].map(({ k, l, I }) => {
                    const on = mode === k;
                    return (
                      <Pressable
                        key={k}
                        onPress={() => {
                          animate();
                          setMode(k);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={[s.segBtn, on && (dark ? flat({ selected: true }) : glassSurface(dark, { strong: true }))]}
                      >
                        <I size={14} color={on ? colors.ink : colors.muted} />
                        <Text style={[s.segText, { color: on ? colors.ink : colors.muted }]}>{l}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* stepper + quick picks */}
                <View style={s.stepRow}>
                  <View style={[dark ? flat() : glassSurface(dark, { shadow: false }), s.stepper]}>
                    <Pressable
                      onPress={() => setN(n - 1)}
                      disabled={n <= 1}
                      hitSlop={6}
                      accessibilityLabel="One fewer class"
                      style={[s.stepBtn, { opacity: n <= 1 ? 0.35 : 1 }]}
                    >
                      <Minus size={15} color={colors.ink} />
                    </Pressable>
                    <Text style={[s.stepNum, { color: colors.ink }]}>{n}</Text>
                    <Pressable
                      onPress={() => setN(n + 1)}
                      disabled={n >= left}
                      hitSlop={6}
                      accessibilityLabel="One more class"
                      style={[s.stepBtn, { opacity: n >= left ? 0.35 : 1 }]}
                    >
                      <Plus size={15} color={colors.ink} />
                    </Pressable>
                  </View>
                  <View style={s.quickRow}>
                    {quick.map((q) => (
                      <Chip key={q} on={q === n} onPress={() => setN(q)}>
                        {q}
                      </Chip>
                    ))}
                    {skipping && p.canSkip > 0 && !quick.includes(p.canSkip) ? (
                      <Chip on={n === p.canSkip} onPress={() => setN(p.canSkip)}>
                        Max {p.canSkip}
                      </Chip>
                    ) : null}
                  </View>
                </View>

                {/* result */}
                <View
                  style={[
                    s.result,
                    dark
                      ? { backgroundColor: DARK.fill, borderWidth: HAIR, borderColor: rt.line }
                      : { backgroundColor: colors.surface, borderColor: rt.line },
                  ]}
                >
                  <View style={s.resTop}>
                    <Text style={[s.resNow, { color: colors.muted }]}>{fmt(now)}</Text>
                    <ArrowRight size={14} color={colors.muted} />
                    <Text style={[s.resAfter, { color: rt.fg }]}>{fmt(after)}</Text>
                    {delta != null ? (
                      <View
                        style={[
                          s.delta,
                          dark
                            ? { backgroundColor: DARK.fill, borderWidth: HAIR, borderColor: delta < 0 ? T.bad.line : T.ok.line }
                            : { backgroundColor: delta < 0 ? T.bad.bg : T.ok.bg },
                        ]}
                      >
                        <Text style={[s.deltaText, { color: delta < 0 ? T.bad.fg : T.ok.fg }]}>
                          {delta > 0 ? '+' : ''}
                          {delta.toFixed(1)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[s.tiny, { color: colors.muted, marginTop: 2 }]}>
                    Right after {skipping ? 'skipping' : 'attending'} the next {plural(n, 'class')}
                  </Text>
                  <View style={{ marginTop: 9 }}>
                    <Meter value={after} goal={goal} solid={rt.solid} />
                  </View>

                  <View style={s.minis}>
                    {skipping ? (
                      <>
                        <Mini label="finish at" value={fmt(finish)} color={finish >= goal - EPS ? T.ok.fg : T.bad.fg} />
                        <Mini
                          label={budgetLeft >= 0 ? 'skips spare' : 'over budget'}
                          value={String(Math.abs(budgetLeft))}
                          color={budgetLeft >= 0 ? T.ok.fg : T.bad.fg}
                        />
                        <Mini label="left after" value={String(left - n)} />
                      </>
                    ) : (
                      <>
                        <Mini label="in a row to goal" value={rowNeed === 0 ? '✓' : Number.isFinite(rowNeed) ? String(rowNeed) : '–'} color={rowNeed === 0 ? T.ok.fg : undefined} />
                        <Mini label="skips spare" value={p.canReach ? String(p.canSkip) : '–'} color={T.ok.fg} />
                        <Mini label="left after" value={String(left - n)} />
                      </>
                    )}
                  </View>
                  <Text style={[s.verdict, { color: colors.body }]}>{verdict}</Text>
                </View>
              </Block>
            )}

            <Text style={[s.tiny, { color: colors.muted, textAlign: 'center' }]}>
              A prediction, not a promise. Holidays or cancellations can change it.
            </Text>
          </View>
        )}
      </View>
    </GlassCard>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden' },
  flex1: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  tiny: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.2 },
  dot: { width: 9, height: 9, borderRadius: 5, flexShrink: 0 },

  /* header + collapsed teaser */
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  headIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  headTitle: { fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2 },
  headHook: { fontSize: 12.5, fontWeight: '600', lineHeight: 16, marginTop: 1 },
  badge: { minWidth: 44, borderRadius: 12, borderWidth: HAIR, paddingHorizontal: 8, paddingVertical: 3, alignItems: 'center' },
  badgeNum: { fontSize: 18, fontWeight: '800', lineHeight: 22 },
  badgeLabel: { fontSize: 10, fontWeight: '700', lineHeight: 12 },
  teaser: { paddingHorizontal: 14, paddingBottom: 11, gap: 8 },
  ctaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ctaText: { flex: 1, fontSize: 12.5, fontWeight: '700' },
  body: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },

  /* collapsible block */
  block: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12 },
  blockTitle: { fontSize: 13.5, fontWeight: '700' },
  blockBody: { paddingHorizontal: 10, paddingBottom: 10, gap: 9 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 42, paddingHorizontal: 8, borderRadius: 10 },
  pickName: { flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '600' },
  pickPct: { fontSize: 13, fontWeight: '800', minWidth: 36, textAlign: 'right' },

  /* info strip */
  info: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 12, paddingVertical: 8, rowGap: 8 },
  infoCell: { flex: 1, minWidth: 88, paddingHorizontal: 10 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth },
  infoVal: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.3, marginTop: 2 },
  infoOf: { fontSize: 12.5, fontWeight: '600' },
  chips: { gap: 6 },
  chip: { minHeight: 32, minWidth: 32, paddingHorizontal: 11, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 12.5, fontWeight: '700' },

  /* compact key numbers */
  stats: { flexDirection: 'row', borderRadius: 12, paddingVertical: 7 },
  stat: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, paddingHorizontal: 4 },
  statVal: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  statLabel: { flexShrink: 1, fontSize: 11.5, fontWeight: '600' },
  split: { height: 5, borderRadius: 999, overflow: 'hidden', flexDirection: 'row', gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  statusText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },

  /* what-if */
  seg: { flexDirection: 'row', borderRadius: 14, padding: 3 },
  segBtn: { flex: 1, minWidth: 0, minHeight: 38, paddingHorizontal: 8, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  segText: { fontSize: 13, fontWeight: '600' },
  stepRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, padding: 2 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepNum: { minWidth: 28, textAlign: 'center', fontSize: 15, fontWeight: '800' },
  quickRow: { flex: 1, minWidth: 150, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 5 },

  result: { borderRadius: 12, borderWidth: 1, padding: 10 },
  resTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resNow: { fontSize: 15, fontWeight: '700' },
  resAfter: { fontSize: 21, fontWeight: '800', letterSpacing: -0.5 },
  delta: { marginLeft: 'auto', paddingHorizontal: 8, minHeight: 22, borderRadius: 11, justifyContent: 'center' },
  deltaText: { fontSize: 12, fontWeight: '800' },
  meter: { height: 6, borderRadius: 999, justifyContent: 'center' },
  tick: { position: 'absolute', top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 1 },
  minis: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  mini: { flex: 1, minWidth: 88, borderRadius: 9, paddingVertical: 7, paddingHorizontal: 6, alignItems: 'center' },
  miniVal: { fontSize: 15.5, fontWeight: '800' },
  verdict: { fontSize: 12.5, lineHeight: 18, marginTop: 8 },
});
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, ChevronDown, Minus, Plus, RotateCcw, ShieldCheck } from 'lucide-react-native';
import { Card, IconButton, Pill, StatRow } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const planOf = (a, h, left, goal) => {
  const total = h + left;
  const need = Math.max(0, Math.ceil((goal / 100) * total - a - 1e-9));
  const canReach = need <= left;
  return {
    total,
    need,
    canReach,
    canSkip: canReach ? left - need : 0,
    best: total ? ((a + left) / total) * 100 : 0,
    worst: total ? (a / total) * 100 : 0,
  };
};

const GOALS = [60, 65, 70, 75, 80, 85, 90];
const MAX_BLOCKS = 40;

/* Selectable chip used for subjects, targets and quick actions */
const Chip = ({ on, onPress, disabled, children, dot, icon: Icon }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      style={({ pressed }) => ({
        height: 38,
        paddingHorizontal: 14,
        borderRadius: 19,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: on ? colors.accent : pressed ? colors.line : colors.inset,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? '#FFFFFF' : dot }} /> : null}
      {Icon ? <Icon size={14} color={on ? '#FFFFFF' : colors.body} /> : null}
      <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#FFFFFF' : colors.body }}>{children}</Text>
    </Pressable>
  );
};

const Label = ({ children, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.muted }}>
        {children}
      </Text>
      {right}
    </View>
  );
};

export default function SkipPlanner({ att, target, remaining, defaultOpen = true }) {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(defaultOpen);
  const [sel, setSel] = useState('all');
  const [custom, setCustom] = useState(null);
  const [skip, setSkip] = useState(0);

  const ready = remaining?.status === 'ready';
  const subjects = att?.subjects || [];
  const cur =
    sel === 'all'
      ? { name: 'All subjects', att: att?.att ?? 0, held: att?.held ?? 0, target }
      : subjects.find((s) => s.id === sel) || { name: 'Subject', att: 0, held: 0, target };
  const left = !ready
    ? 0
    : sel === 'all'
      ? subjects.reduce((n, s) => n + (remaining.bySubject[String(s.id)] || 0), 0)
      : remaining.bySubject[String(sel)] || 0;

  const goal = custom ?? cur.target ?? target;
  const { att: a, held: h } = cur;
  const p = planOf(a, h, left, goal);
  const n = Math.min(skip, left);
  const predicted = p.total ? ((a + left - n) / p.total) * 100 : 0;
  const nowPct = h ? (a / h) * 100 : 0;
  const delta = predicted - nowPct;
  const hit = predicted >= goal - 1e-9;
  const gap = Math.max(0, Math.ceil((goal / 100) * p.total - (a + left - n) - 1e-9));
  const live = h > 0 && ready;
  const active = live && left > 0 && p.canReach;

  const pick = (id) => {
    setSel(id);
    setCustom(null);
    setSkip(0);
  };

  const goals = GOALS.includes(goal) ? GOALS : [...GOALS, goal].sort((x, y) => x - y);

  /* Headline for the hero */
  let big = '–';
  let bigLabel = '';
  let note = '';
  let state = 'idle'; // idle | ok | warn
  if (!h) {
    bigLabel = 'No data yet';
    note = 'Mark a few classes and your prediction will appear here.';
  } else if (!ready) {
    bigLabel = remaining?.status === 'error' ? 'Unavailable' : 'Loading…';
    note = remaining?.status === 'error' ? "Couldn't load your upcoming classes." : 'Loading your upcoming classes…';
  } else if (left === 0) {
    bigLabel = 'No classes left';
    note = `Your attendance is final at ${nowPct.toFixed(1)}%.`;
  } else if (!p.canReach) {
    state = 'warn';
    bigLabel = 'Target out of reach';
    note = `Even attending all ${left}, you'd finish at ${p.best.toFixed(1)}%, under ${goal}%.`;
  } else {
    state = 'ok';
    big = String(p.canSkip);
    bigLabel = p.canSkip === 1 ? 'class you can skip' : 'classes you can skip';
    note =
      p.canSkip === 0
        ? `You must attend all ${left} remaining to hold ${goal}%.`
        : `Attend at least ${p.need} of the ${left} left and you'll still hit ${goal}%.`;
  }

  const tint = state === 'ok' ? colors.okFg : state === 'warn' ? colors.warnFg : colors.muted;
  const heroBg = state === 'ok' ? colors.okBg : state === 'warn' ? colors.warnBg : colors.inset;
  const heroLine = state === 'ok' ? colors.okLine : state === 'warn' ? colors.warnLine : colors.line;

  /* What-if verdict */
  let verdict = '';
  if (active) {
    verdict = hit
      ? n === 0
        ? `Attending everything: ${predicted.toFixed(1)}%.`
        : `Skip ${n} of ${left}: you finish at ${predicted.toFixed(1)}%, above ${goal}%.`
      : `Skipping ${n} leaves you ${gap} class${gap === 1 ? '' : 'es'} short of ${goal}%. ${
          p.canSkip ? `Keep it to ${p.canSkip} or fewer.` : 'Attend all of them.'
        }`;
  }

  const showBlocks = active && left <= MAX_BLOCKS;
  const blocks = showBlocks ? Array.from({ length: left }, (_, i) => i) : [];
  const skipFrom = left - n;

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      {/* Header */}
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Skip planner"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 16,
          backgroundColor: pressed ? colors.inset : 'transparent',
        })}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: colors.brandBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CalendarClock size={19} color={colors.accentSoft} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16.5, fontWeight: '700', letterSpacing: -0.2, color: colors.ink }}>Skip planner</Text>
          <Text numberOfLines={1} style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
            {active ? `Can skip ${p.canSkip} of ${left} · target ${goal}%` : 'Plan how many classes you can miss'}
          </Text>
        </View>
        <ChevronDown size={20} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>

      {open && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 18, gap: 20 }}>
          {/* Subject */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[{ id: 'all', name: 'All', color: null }, ...subjects].map((s) => (
              <Chip key={s.id} on={sel === s.id} dot={s.color} onPress={() => pick(s.id)}>
                {s.code || s.name}
              </Chip>
            ))}
          </ScrollView>

          {/* Hero answer */}
          <View style={{ borderRadius: 20, borderWidth: 1, borderColor: heroLine, backgroundColor: heroBg, padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {state === 'ok' ? <ShieldCheck size={15} color={tint} /> : null}
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, color: colors.muted }}>
                {cur.name} · {nowPct.toFixed(1)}% now ({a}/{h})
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8 }}>
              {state === 'ok' ? (
                <Text style={{ fontSize: 56, fontWeight: '800', letterSpacing: -2, lineHeight: 60, color: tint }}>{big}</Text>
              ) : null}
              <Text
                style={{
                  flex: 1,
                  fontSize: state === 'ok' ? 16 : 20,
                  fontWeight: '700',
                  color: state === 'ok' ? colors.ink : tint,
                }}
              >
                {bigLabel}
              </Text>
            </View>
            <Text style={{ fontSize: 13.5, lineHeight: 19, marginTop: 8, color: state === 'idle' ? colors.muted : colors.body }}>
              {note}
            </Text>
          </View>

          {/* Class budget */}
          {active && (
            <View>
              <Label right={<Text style={{ fontSize: 12, color: colors.muted }}>Tap to set skips</Text>}>Your {left} remaining classes</Label>
              {showBlocks ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                  {blocks.map((i) => {
                    const skipped = i >= skipFrom;
                    const must = !skipped && i < p.need;
                    return (
                      <Pressable
                        key={i}
                        onPress={() => setSkip(left - i === n ? Math.max(0, n - 1) : left - i)}
                        accessibilityRole="button"
                        accessibilityLabel={`Skip ${left - i} classes`}
                        hitSlop={2}
                        style={{
                          width: 22,
                          height: 30,
                          borderRadius: 7,
                          backgroundColor: skipped ? (hit ? colors.okSolid : colors.warnSolid) : must ? colors.accent : colors.inset,
                          borderWidth: skipped || must ? 0 : 1,
                          borderColor: colors.line,
                        }}
                      />
                    );
                  })}
                </View>
              ) : (
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', flexDirection: 'row' }}>
                  <View style={{ width: `${(p.need / left) * 100}%`, backgroundColor: colors.accent }} />
                  <View style={{ width: `${(n / left) * 100}%`, marginLeft: `${((left - p.need - n) / left) * 100}%`, backgroundColor: hit ? colors.okSolid : colors.warnSolid }} />
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 14, marginTop: 10, flexWrap: 'wrap' }}>
                {[
                  { c: colors.accent, t: `Must attend ${p.need}` },
                  { c: hit ? colors.okSolid : colors.warnSolid, t: `Skipping ${n}` },
                  { c: colors.line, t: `Spare ${Math.max(0, p.canSkip - n)}` },
                ].map((l) => (
                  <View key={l.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: l.c }} />
                    <Text style={{ fontSize: 12, color: colors.muted }}>{l.t}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* What if */}
          <View>
            <Label>What if I skip…</Label>
            <View style={{ borderRadius: 18, backgroundColor: colors.inset, padding: 14, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <IconButton size={48} label="Skip one fewer" disabled={!ready || n <= 0} onPress={() => setSkip(Math.max(0, n - 1))} style={{ backgroundColor: colors.surface }}>
                  <Minus size={20} color={colors.ink} />
                </IconButton>
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1, color: colors.ink, lineHeight: 38 }}>
                    {n}
                    <Text style={{ fontSize: 16, fontWeight: '600', color: colors.muted }}> / {left}</Text>
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>classes skipped</Text>
                </View>
                <IconButton size={48} label="Skip one more" disabled={!ready || n >= left} onPress={() => setSkip(Math.min(left, n + 1))} style={{ backgroundColor: colors.surface }}>
                  <Plus size={20} color={colors.ink} />
                </IconButton>
              </View>

              {live && left > 0 && (
                <View
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: hit ? colors.okLine : colors.warnLine,
                    padding: 12,
                    gap: 6,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                      <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: hit ? colors.okFg : colors.warnFg }}>
                        {predicted.toFixed(1)}%
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.muted }}>
                        {delta >= 0 ? '+' : ''}
                        {delta.toFixed(1)} vs now
                      </Text>
                    </View>
                    <Pill dot={hit ? colors.okSolid : colors.warnSolid} bg={hit ? colors.okBg : colors.warnBg} fg={hit ? colors.okFg : colors.warnFg}>
                      {hit ? 'On target' : 'Below target'}
                    </Pill>
                  </View>
                  {verdict ? <Text style={{ fontSize: 13, lineHeight: 18, color: colors.body }}>{verdict}</Text> : null}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Chip icon={RotateCcw} disabled={!ready || !left || n === 0} onPress={() => setSkip(0)}>
                  Reset
                </Chip>
                <Chip disabled={!ready || !p.canReach || !p.canSkip} on={active && n === p.canSkip} onPress={() => setSkip(p.canSkip)}>
                  Safe max ({p.canReach ? p.canSkip : 0})
                </Chip>
              </View>
            </View>
          </View>

          {/* Target */}
          <View>
            <Label right={<Text style={{ fontSize: 12, color: colors.muted }}>{cur.name}</Text>}>Target attendance</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {goals.map((g) => (
                <Chip key={g} on={goal === g} onPress={() => setCustom(g)}>
                  {g}%
                </Chip>
              ))}
            </ScrollView>
          </View>

          {/* Numbers */}
          <StatRow
            items={[
              { k: 'Left', v: ready ? String(left) : '–', s: 'holidays excluded' },
              { k: 'Can skip', v: live && p.canReach ? String(p.canSkip) : '–', s: live && !p.canReach ? 'out of reach' : 'and hit goal', color: active ? colors.okFg : undefined },
              { k: 'Must attend', v: live && p.canReach ? String(p.need) : '–', s: 'to hit goal' },
            ]}
          />

          <Text style={{ fontSize: 12, color: colors.muted }}>A prediction, not a promise. A new holiday or cancellation will change it.</Text>
        </View>
      )}
    </Card>
  );
}
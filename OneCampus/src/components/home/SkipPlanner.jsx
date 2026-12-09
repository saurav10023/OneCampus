import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CalendarClock, ChevronDown, Minus, Plus } from 'lucide-react-native';
import { RangeSlider } from '@/components/Ui';
import { Card } from './Shared';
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

const Tile = ({ label, value, hint }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flex: 1, borderRadius: 12, backgroundColor: colors.inset, paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center' }}>
      <Text style={{ fontSize: 19, fontWeight: '700', color: colors.ink }}>{value}</Text>
      <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.body, marginTop: 4 }}>{label}</Text>
      {hint ? <Text style={{ fontSize: 10.5, color: colors.muted, marginTop: 2, textAlign: 'center' }}>{hint}</Text> : null}
    </View>
  );
};

export default function SkipPlanner({ att, target, remaining, defaultOpen = false }) {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(defaultOpen);
  const [showGoal, setShowGoal] = useState(false);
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
  const hit = predicted >= goal - 1e-9;
  const gap = Math.max(0, Math.ceil((goal / 100) * p.total - (a + left - n) - 1e-9));

  const pick = (id) => {
    setSel(id);
    setCustom(null);
    setSkip(0);
  };
  const pos = (v) => `${Math.max(0, Math.min(100, v))}%`;
  const tint = hit ? colors.okFg : colors.warnFg;
  const live = h > 0 && ready;

  let verdict;
  if (!h) verdict = 'Mark a few classes and your prediction will appear here.';
  else if (!ready) verdict = remaining?.status === 'error' ? "Couldn't load your upcoming classes, so the prediction is hidden." : 'Loading your upcoming classes…';
  else if (left === 0) verdict = 'No classes left this semester. Your attendance is final.';
  else if (!p.canReach) verdict = `Even if you attend every class left, you'd finish at ${p.best.toFixed(1)}%, under ${goal}%.`;
  else if (hit)
    verdict =
      n === 0
        ? `Attend everything and you'll finish at ${predicted.toFixed(1)}%. You still have ${p.canSkip} to spare.`
        : `Skipping ${n} of ${left}, you'd finish at ${predicted.toFixed(1)}%, safely above ${goal}%.`;
  else
    verdict = `Skipping ${n} would leave you ${gap} class${gap === 1 ? '' : 'es'} short of ${goal}%. ${
      p.canSkip ? `Keep it to ${p.canSkip} or fewer.` : 'Attend all of them.'
    }`;

  let summary;
  if (!live) summary = !h ? 'Mark a few classes to see your prediction' : remaining?.status === 'error' ? 'Prediction unavailable' : 'Loading upcoming classes…';
  else if (left === 0) summary = 'No classes left this semester';
  else if (!p.canReach) summary = `Target out of reach, best case ${p.best.toFixed(1)}%`;
  else summary = `You can skip ${p.canSkip} of ${left} and still hit ${goal}%`;

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 }}
      >
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.brandBg, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
          <CalendarClock size={18} color={colors.accentSoft} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>Skip planner</Text>
          <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
            See how many classes you can miss and still hit your target.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {live && left > 0 && p.canReach ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.okBg, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.okSolid }} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: colors.okFg }}>Skip up to {p.canSkip}</Text>
                </View>
                <View style={{ borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '500', color: colors.body }}>Attend {p.need} of {left}</Text>
                </View>
                <View style={{ borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '500', color: colors.body }}>Target {goal}%</Text>
                </View>
              </>
            ) : live && left > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.warnBg, paddingHorizontal: 10, paddingVertical: 4 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warnSolid }} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.warnFg }}>{summary}</Text>
              </View>
            ) : (
              <View style={{ borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.body }}>{summary}</Text>
              </View>
            )}
          </View>
        </View>
        <ChevronDown size={20} color={colors.muted} style={{ marginTop: 4, transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>

      {open && (
        <View style={{ paddingHorizontal: 14, paddingBottom: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.lineSoft, gap: 14 }}>
          <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>Subject</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, maxWidth: '65%' }}>{cur.name}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[{ id: 'all', name: 'All', color: null }, ...subjects].map((s) => {
                const on = sel === s.id;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => pick(s.id)}
                    style={{
                      height: 36,
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: on ? colors.accent : colors.line,
                      backgroundColor: on ? colors.accent : colors.surface,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    {s.color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? '#fff' : s.color }} /> : null}
                    <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#fff' : colors.body }}>{s.code || s.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: !live ? colors.line : hit ? colors.okLine : colors.warnLine,
              backgroundColor: !live ? colors.inset : hit ? colors.okBg : colors.warnBg,
              padding: 14,
            }}
          >
            <Text style={{ fontSize: 12, color: colors.muted }}>
              {cur.name}: {nowPct.toFixed(1)}% now ({a}/{h})
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 4 }}>
              <Text style={{ fontSize: 38, fontWeight: '700', color: live ? tint : colors.dim2, lineHeight: 42 }}>
                {live ? predicted.toFixed(1) : '–'}
                <Text style={{ fontSize: 20 }}>%</Text>
              </Text>
              <Text style={{ fontSize: 12, color: colors.muted, paddingBottom: 4 }}>predicted{'\n'}at semester end</Text>
            </View>

            {live && left > 0 && (
              <View style={{ marginTop: 14 }}>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, position: 'relative', justifyContent: 'center' }}>
                  <View
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: pos(p.worst),
                      width: `${Math.max(2, Math.min(100, p.best) - Math.max(0, p.worst))}%`,
                      borderRadius: 4,
                      backgroundColor: colors.brandBand,
                    }}
                  />
                  <View style={{ position: 'absolute', top: -4, bottom: -4, left: pos(goal), width: 2, backgroundColor: colors.tickStrong }} />
                  <View
                    style={{
                      position: 'absolute',
                      left: pos(predicted),
                      marginLeft: -8,
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      borderWidth: 3,
                      borderColor: hit ? colors.okSolid : colors.warnSolid,
                      backgroundColor: colors.surface,
                    }}
                  />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ fontSize: 11, color: colors.muted }}>Skip all {p.worst.toFixed(0)}%</Text>
                  <Text style={{ fontSize: 11, color: colors.muted }}>Target {goal}%</Text>
                  <Text style={{ fontSize: 11, color: colors.muted }}>Attend all {p.best.toFixed(0)}%</Text>
                </View>
              </View>
            )}

            <Text style={{ fontSize: 13, lineHeight: 18, marginTop: 12, color: live ? (hit ? colors.okInk : colors.warnInk) : colors.muted }}>
              {verdict}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Tile label="Left" value={ready ? String(left) : '–'} hint="holidays excluded" />
            <Tile label="Can skip" value={ready && h ? (p.canReach ? String(p.canSkip) : '–') : '–'} hint={ready && h && !p.canReach ? 'out of reach' : 'and hit goal'} />
            <Tile label="Must attend" value={ready && h ? (p.canReach ? String(p.need) : '–') : '–'} hint="to hit goal" />
          </View>

          <View style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body }}>If I skip</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{n} of {left}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <Pressable
                disabled={!ready || n <= 0}
                onPress={() => setSkip(Math.max(0, n - 1))}
                style={{ width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', opacity: !ready || n <= 0 ? 0.4 : 1 }}
              >
                <Minus size={15} color={colors.body} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <RangeSlider min={0} max={Math.max(left, 1)} step={1} value={n} disabled={!ready || left === 0} onChange={setSkip} />
              </View>
              <Pressable
                disabled={!ready || n >= left}
                onPress={() => setSkip(Math.min(left, n + 1))}
                style={{ width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', opacity: !ready || n >= left ? 0.4 : 1 }}
              >
                <Plus size={15} color={colors.body} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              <Pressable
                disabled={!ready || !left}
                onPress={() => setSkip(0)}
                style={{ height: 32, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center', opacity: !ready || !left ? 0.4 : 1 }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>Attend all</Text>
              </Pressable>
              <Pressable
                disabled={!ready || !p.canReach || !p.canSkip}
                onPress={() => setSkip(p.canSkip)}
                style={{ height: 32, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center', opacity: !ready || !p.canReach || !p.canSkip ? 0.4 : 1 }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>Safe max ({p.canReach ? p.canSkip : 0})</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 12 }}>
            <Pressable
              onPress={() => setShowGoal((v) => !v)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body }}>Target</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{goal}%</Text>
                <ChevronDown size={15} color={colors.muted} style={{ transform: [{ rotate: showGoal ? '180deg' : '0deg' }] }} />
              </View>
            </Pressable>
            {showGoal && (
              <View style={{ marginTop: 8 }}>
                <RangeSlider min={50} max={95} step={5} value={goal} onChange={setCustom} />
              </View>
            )}
          </View>

          <Text style={{ fontSize: 11.5, color: colors.muted }}>A prediction, not a promise. A new holiday or cancellation will change it.</Text>
        </View>
      )}
    </Card>
  );
}

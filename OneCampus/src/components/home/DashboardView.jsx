import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BellRing, ChevronRight, Megaphone, TrendingDown } from 'lucide-react-native';
import { Button, Modal } from '@/components/Ui';
import { Card, Meter, toIso } from './Shared';
import ScheduleCard from './ScheduleCard';
import AttendanceCard from './AttendanceCard';
import SkipPlanner from './SkipPlanner';
import { WeekCard, EventsCard, OfficialCard } from './CalendarPanels';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

// Everything that deserves attention right now, most critical first.
function buildAlerts(vm, note) {
  const out = [];
  if (note) out.push({ id: 'note', tone: 'bad', icon: BellRing, title: note });

  (vm.today?.events || []).forEach((e) =>
    out.push({
      id: `ev-${e.id}`,
      tone: 'warn',
      icon: BellRing,
      title: e.title,
      sub: e.affectsClasses ? 'Affected classes are cancelled today.' : e.type,
    })
  );

  const att = vm.att;
  if (att && att.held > 0 && att.pct != null && att.pct < vm.target) {
    out.push({ id: 'att', tone: 'warn', icon: TrendingDown, title: `Attendance is ${Math.round(att.pct)}%`, sub: `Below your ${vm.target}% target.` });
  }
  (att?.subjects || [])
    .filter((s) => s.held > 0 && s.pct != null && s.pct < s.target)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3)
    .forEach((s) =>
      out.push({ id: `sub-${s.id || s.name}`, tone: 'warn', icon: TrendingDown, title: `${s.code || s.name} at ${Math.round(s.pct)}%`, sub: `Target ${s.target}%` })
    );

  const off = vm.official;
  const updates = off?.joined && Array.isArray(off.updates) ? off.updates : [];
  updates
    .filter((u) => !(u.readAt || u.read) || u.status === 'pending')
    .slice(0, 5)
    .forEach((u, i) =>
      out.push({
        id: `off-${u.id || u._id || i}`,
        tone: u.status === 'pending' ? 'warn' : 'info',
        icon: Megaphone,
        title: typeof u.summary === 'string' ? u.summary : u.summary?.text || `A ${u.targetKind || 'schedule'} was ${u.change || 'updated'}.`,
        sub: u.status === 'pending' ? 'Needs your confirmation.' : 'New from your CR.',
      })
    );
  return out;
}

const Label = ({ children }) => {
  const { colors } = useThemeTokens();
  return <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.muted }}>{children}</Text>;
};

const AlertRow = ({ a }) => {
  const { colors } = useThemeTokens();
  const t = {
    bad: { bg: colors.badBg, line: colors.badLine, fg: colors.badFg, icon: colors.badIcon },
    warn: { bg: colors.warnBg, line: colors.warnLine, fg: colors.warnInk, icon: colors.warnIcon },
    info: { bg: colors.inset, line: colors.line, fg: colors.ink, icon: colors.accentSoft },
  }[a.tone];
  const Icon = a.icon;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, borderRadius: 14, borderWidth: HAIR, borderColor: t.line, backgroundColor: t.bg }}>
      <Icon size={16} color={t.icon} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 13.5, fontWeight: '600', lineHeight: 18, color: t.fg }}>{a.title}</Text>
        {a.sub ? <Text style={{ fontSize: 12, lineHeight: 17, color: colors.body, marginTop: 1 }}>{a.sub}</Text> : null}
      </View>
    </View>
  );
};

// One-line "up next" notification. Tap it for next class, attendance and alerts.
const NextUpBar = ({ vm, note, onReadAll }) => {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(false);
  const today = vm.today;
  const next = today?.nextClass;
  const full = next ? (today.classes || []).find((c) => c.id === next.id) || next : null;
  const alerts = buildAlerts(vm, note);
  const critical = alerts.filter((a) => a.tone !== 'info').length;
  const att = vm.att;
  const hasOfficial = alerts.some((a) => a.id.startsWith('off-'));

  if (!full && !alerts.length) return null;

  const name = full ? full.name || full.code || 'Next class' : '';
  const meta = full ? [full.start, full.room].filter(Boolean).join(' · ') : '';
  const attOk = att && (att.pct ?? 0) >= vm.target;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Up next and alerts${alerts.length ? `, ${alerts.length} to review` : ''}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minHeight: 44,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 14,
          borderWidth: HAIR,
          borderColor: colors.brandLine,
          backgroundColor: pressed ? colors.line : colors.brandBg,
        })}
      >
        <BellRing size={16} color={colors.brandFg} />
        <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: colors.brandFg }}>
          {full ? (
            <>
              <Text style={{ fontWeight: '700' }}>Up next: {name}</Text>
              {meta ? `  ${meta}` : ''}
            </>
          ) : (
            <Text style={{ fontWeight: '700' }}>No more classes today</Text>
          )}
        </Text>
        {critical > 0 ? (
          <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>{critical}</Text>
          </View>
        ) : null}
        <ChevronRight size={16} color={colors.brandFg} />
      </Pressable>

      <Modal open={open} onClose={() => setOpen(false)} title="Today's updates">
        <View style={{ gap: 16 }}>
          {full ? (
            <View style={{ gap: 8 }}>
              <Label>Up next</Label>
              <View style={{ flexDirection: 'row', borderRadius: 14, overflow: 'hidden', backgroundColor: colors.inset }}>
                <View style={{ width: 3, backgroundColor: full.color || colors.accent }} />
                <View style={{ flex: 1, minWidth: 0, padding: 12, gap: 2 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{name}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted, textTransform: 'capitalize' }}>
                    {[full.start && full.end ? `${full.start} to ${full.end}` : full.start, full.type, full.room].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {att ? (
            <View style={{ gap: 8 }}>
              <Label>Attendance</Label>
              <View style={{ borderRadius: 14, backgroundColor: colors.inset, padding: 12, gap: 8 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: att.held === 0 ? colors.muted : attOk ? colors.okFg : colors.warnFg }}>
                    {att.pct == null ? '–' : `${Math.round(att.pct)}%`}
                  </Text>
                  <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12.5, color: colors.muted }}>
                    {att.att} of {att.held} attended · target {vm.target}%
                  </Text>
                </View>
                <Meter value={att.pct ?? 0} marker={vm.target} color={attOk ? colors.okSolid : colors.warnSolid} />
              </View>
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Label>Alerts and updates</Label>
            {alerts.length ? (
              <View style={{ gap: 8 }}>{alerts.map((a) => <AlertRow key={a.id} a={a} />)}</View>
            ) : (
              <Text style={{ fontSize: 13.5, color: colors.muted }}>Nothing needs your attention.</Text>
            )}
          </View>

          {hasOfficial && onReadAll && !vm.demo ? (
            <Button variant="glass" onPress={() => { onReadAll(); setOpen(false); }}>Mark updates as read</Button>
          ) : null}
        </View>
      </Modal>
    </>
  );
};

export default function DashboardView({ vm, remaining, note, onMark, onReadAll, onLoadDay }) {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 12 }}>
      <NextUpBar vm={vm} note={note} onReadAll={onReadAll} />
      {vm.today ? (
        <ScheduleCard
          today={vm.today}
          days={vm.days || []}
          events={vm.events || []}
          note={note}
          onMark={onMark}
          onLoadDay={onLoadDay}
          demo={vm.demo}
          att={vm.att}
          target={vm.target}
          remaining={remaining}
        />
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 13.5, color: colors.muted }}>Today's classes could not be loaded.</Text>
        </Card>
      )}
      <AttendanceCard att={vm.att} target={vm.target} demo={vm.demo} />
      <SkipPlanner att={vm.att} target={vm.target} remaining={remaining} defaultOpen={!!vm.demo} />
      <OfficialCard official={vm.official} onReadAll={onReadAll} demo={vm.demo} />
      <EventsCard events={vm.events || []} today={vm.today?.date || toIso(new Date())} demo={vm.demo} />
      {vm.week?.length > 0 && <WeekCard week={vm.week} demo={vm.demo} />}
    </View>
  );
}

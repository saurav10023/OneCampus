import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Undo2,
} from 'lucide-react-native';
import { attendanceApi, extraApi, errMsg } from '@/api/endpoints';
import { useOutletContext } from '@/lib/router';
import {
  STATUS_META,
  getTonePalette,
  overallOf,
  plural,
  readRow,
  rowsOf,
  semesterPlan,
  statusOf,
} from '@/lib/attendance';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  PageSpinner,
  ProgressBar,
} from '@/components/Ui';
import Ring from '@/components/Ring';
import AttendancePlanner from '@/components/AttendancePlanner';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';

const Pill = ({ tone = 'neutral', palette, children }) => {
  const b = palette.box[tone] || palette.box.neutral;
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: b.backgroundColor, borderColor: b.borderColor },
      ]}
    >
      <Text style={[styles.pillText, { color: b.color }]}>{children}</Text>
    </View>
  );
};

const StatStrip = ({ items, loading, colors }) => (
  <View
    style={[
      styles.stripWrap,
      { borderColor: colors.line, backgroundColor: colors.line },
    ]}
  >
    {items.map((s) => (
      <View
        key={s.label}
        style={[styles.stripCell, { backgroundColor: colors.surface }]}
      >
        <Text style={[styles.stripLabel, { color: colors.muted }]} numberOfLines={1}>
          {s.label}
        </Text>
        {loading ? (
          <View style={[styles.stripSkel, { backgroundColor: colors.lineSoft }]} />
        ) : (
          <Text style={[styles.stripVal, { color: s.color || colors.ink }]}>
            {s.value}
          </Text>
        )}
        {s.hint ? (
          <Text style={[styles.stripHint, { color: colors.muted }]} numberOfLines={1}>
            {s.hint}
          </Text>
        ) : null}
      </View>
    ))}
  </View>
);

const shortInfo = (r, plan) => {
  if (r.left == null || r.held === 0) return { tone: 'neutral', text: `${r.attended}/${r.held} classes` };
  if (r.left === 0) return { tone: 'neutral', text: 'No classes left' };
  if (!plan) return { tone: 'neutral', text: `${plural(r.left, 'class')} left` };
  if (!plan.canReach) return { tone: 'red', text: `Out of reach, best ${Math.round(plan.best)}%` };
  if (plan.canSkip > 0) return { tone: 'green', text: `Can skip ${plan.canSkip} of ${r.left}` };
  return { tone: 'amber', text: `Attend all ${r.left} left` };
};

const leftLine = (left, plan) => {
  if (left == null) return null;
  if (left === 0) return { tone: 'neutral', text: 'No classes left' };
  if (!plan) return { tone: 'neutral', text: `${plural(left, 'class')} left` };
  if (!plan.canReach) return { tone: 'red', text: `${plural(left, 'class')} left. Best finish ${Math.round(plan.best)}%, below target` };
  if (plan.canSkip > 0) return { tone: 'green', text: `${plural(left, 'class')} left. You can skip ${plan.canSkip}` };
  return { tone: 'amber', text: `${plural(left, 'class')} left. Attend all of them` };
};

const criticalLine = (c) => {
  const { r, t, plan } = c;
  if (plan && r.left > 0 && !plan.canReach) return `Out of reach: best finish is ${Math.round(plan.best)}% against ${t}%.`;
  if (plan && plan.canReach && plan.mustAttend > 0) return `Below ${t}%. Attend ${plan.mustAttend} of the next ${r.left} classes to recover.`;
  return `${r.pct}% against a ${t}% target.`;
};

const Attendance = () => {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);
  const { scrollToTop } = useScroll();
  const setupId = setup._id;
  const target = setup.targetPercentage ?? 75;

  const [data, setData] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [openIds, setOpenIds] = useState(() => new Set());
  const [showCritical, setShowCritical] = useState(false);

  const [erp, setErp] = useState(null);
  const [erpForm, setErpForm] = useState({ attended: '', held: '', note: '' });
  const [erpBusy, setErpBusy] = useState(false);
  const [erpError, setErpError] = useState('');
  const [erpResult, setErpResult] = useState(null);

  const [plannerSubject, setPlannerSubject] = useState('');

  const remaining = useRemainingClasses(setup);
  const remainingReady = remaining.status === 'ready';

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await attendanceApi.overview(setupId, showArchived));
    } catch (e) {
      setError(errMsg(e, 'Could not load attendance'));
    } finally {
      setLoading(false);
    }
  }, [setupId, showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(
    () =>
      rowsOf(data)
        .map(readRow)
        .map((r) => ({ ...r, left: remainingReady ? remaining.bySubject[String(r.id)] || 0 : null })),
    [data, remaining.bySubject, remainingReady]
  );

  const overall = useMemo(() => {
    if (!data) return null;
    const o = overallOf(data);
    const left = remainingReady ? rows.reduce((s, r) => s + (r.left || 0), 0) : null;
    return { ...o, left };
  }, [data, rows, remainingReady]);

  const overallStatus = statusOf(overall?.pct, target);
  const overallTone = STATUS_META[overallStatus].tone;
  const overallPlan =
    overall && overall.left != null && overall.held > 0
      ? semesterPlan(overall.attended, overall.held, overall.left, target)
      : null;

  const cards = useMemo(
    () =>
      rows.map((r) => {
        const t = Number(r.target ?? target);
        const status = statusOf(r.pct, t);
        const plan = r.left != null && r.held > 0 ? semesterPlan(r.attended, r.held, r.left, t) : null;
        const critical = status === 'below' || (plan != null && r.left > 0 && !plan.canReach);
        return { key: String(r.id || r.name), r, t, status, plan, critical };
      }),
    [rows, target]
  );

  const critical = useMemo(
    () => cards.filter((c) => c.critical).sort((a, b) => (a.r.pct ?? 0) - (b.r.pct ?? 0)),
    [cards]
  );
  const visible = filter === 'critical' ? cards.filter((c) => c.critical) : cards;
  const allOpen = visible.length > 0 && visible.every((c) => openIds.has(c.key));

  const toggle = (key) =>
    setOpenIds((s) => {
      const n = new Set(s);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });
  const toggleAll = () => setOpenIds(allOpen ? new Set() : new Set(visible.map((c) => c.key)));

  const planSubject = (id) => {
    setPlannerSubject(id);
    scrollToTop(true);
  };

  useEffect(() => {
    if (critical.length === 0) {
      setShowCritical(false);
      setFilter((f) => (f === 'critical' ? 'all' : f));
    }
  }, [critical.length]);

  const openErp = (r) => {
    setErp(r);
    setErpForm({ attended: '', held: '', note: '' });
    setErpError('');
  };

  const matchErp = async () => {
    const attended = Number(erpForm.attended);
    const held = Number(erpForm.held);
    if (!(held > 0) || attended < 0 || attended > held) {
      setErpError('Attended must be between 0 and the total held.');
      return;
    }
    setErpBusy(true);
    setErpError('');
    try {
      const res = await extraApi.matchCollege(setupId, erp.id, {
        collegeAttended: attended,
        collegeHeld: held,
        note: erpForm.note.trim() || undefined,
      });
      setErpResult({ subject: erp, res });
      setErp(null);
      await load();
    } catch (err) {
      setErpError(errMsg(err, 'Could not match the college record'));
    } finally {
      setErpBusy(false);
    }
  };

  const undoErp = async () => {
    const { subject, res } = erpResult;
    try {
      if (res.previous) await extraApi.set(setupId, subject.id, res.previous);
      else await extraApi.remove(setupId, subject.id);
      setErpResult(null);
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not undo'));
    }
  };

  if (loading && !data) return <PageSpinner />;

  const names = critical.slice(0, 2).map((c) => c.r.name).join(', ');
  const extra = critical.length - 2;
  const statsLoading = remaining.status === 'loading';

  return (
    <View style={styles.page}>
      <PageHeader
        title="Attendance"
        subtitle={`Target ${target}% - ${setup.name}`}
        action={
          <Checkbox
            checked={showArchived}
            onChange={setShowArchived}
            label="Include archived subjects"
          />
        }
      />

      {error ? <Alert type="error" style={{ marginBottom: 12 }}>{error}</Alert> : null}

      {erpResult ? (
        <Alert type="success" style={{ marginBottom: 12 }}>
          <View style={styles.erpResRow}>
            <Text style={[styles.erpResText, { color: colors.okFg }]}>
              {erpResult.res.changed === false
                ? 'Already in sync with the college record.'
                : `Matched ${erpResult.subject.name} to your college record.`}
            </Text>
            {erpResult.res.changed !== false ? (
              <Button size="sm" variant="glass" onPress={undoErp}>
                <Undo2 size={14} color={colors.ink} />
                <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Undo</Text>
              </Button>
            ) : null}
          </View>
        </Alert>
      ) : null}

      {overall?.pct != null ? (
        <Card style={styles.overallCard}>
          <View style={styles.overallTop}>
            <Ring value={overall.pct} target={target} tone={overallTone} size={92}>
              <Text style={[styles.ringPct, { color: colors.ink }]}>{overall.pct}%</Text>
              <Text style={[styles.ringSub, { color: colors.muted }]}>of {target}%</Text>
            </Ring>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.titlePill}>
                <Text style={[styles.overallTitle, { color: colors.ink }]}>Overall attendance</Text>
                <Pill tone={overallTone} palette={palette}>
                  {STATUS_META[overallStatus].label}
                </Pill>
              </View>
              <Text style={[styles.attendedSub, { color: colors.muted }]}>
                {overall.attended} of {overall.held} classes attended
              </Text>
              <View style={{ marginTop: 10 }}>
                <ProgressBar value={overall.pct} target={target} />
              </View>
            </View>
          </View>

          {remaining.status !== 'error' ? (
            <View style={{ marginTop: 14 }}>
              <StatStrip
                loading={statsLoading}
                colors={colors}
                items={[
                  { label: 'Classes left', value: overall.left ?? '-', hint: 'holidays excluded' },
                  {
                    label: 'Can skip',
                    value: overallPlan?.canReach ? overallPlan.canSkip : '-',
                    hint: overallPlan
                      ? overallPlan.canReach
                        ? `of ${overall.left} left`
                        : 'target out of reach'
                      : undefined,
                    color: overallPlan?.canReach && overallPlan.canSkip > 0 ? colors.okFg : undefined,
                  },
                  {
                    label: 'Must attend',
                    value: overallPlan?.canReach ? overallPlan.mustAttend : '-',
                    hint: overallPlan?.canReach ? `to finish at ${target}%` : undefined,
                  },
                  {
                    label: 'Likely range',
                    value: overallPlan ? `${Math.round(overallPlan.worst)}-${Math.round(overallPlan.best)}%` : '-',
                    hint: 'skip all to attend all',
                  },
                ]}
              />
            </View>
          ) : (
            <View style={styles.remWarn}>
              <AlertTriangle size={15} color={colors.warnFg} />
              <Text style={[styles.remWarnText, { color: colors.warnFg }]}>
                Couldn't load your upcoming classes
                {remaining.message ? ` (${remaining.message})` : ''}, so end-of-semester numbers are hidden.
              </Text>
            </View>
          )}

          {critical.length > 0 ? (
            <View
              style={[
                styles.critCallout,
                {
                  backgroundColor: palette.box.red.backgroundColor,
                  borderColor: palette.box.red.borderColor,
                },
              ]}
            >
              <View style={styles.critLeft}>
                <AlertTriangle size={16} color={palette.text.red} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.critCount, { color: palette.text.red }]}>
                    {plural(critical.length, 'critical subject')}
                  </Text>
                  <Text style={[styles.critNames, { color: palette.text.red }]} numberOfLines={1}>
                    {names}
                    {extra > 0 ? ` +${extra} more` : ''}
                  </Text>
                </View>
              </View>
              <Button size="sm" variant="glass" onPress={() => setShowCritical((v) => !v)}>
                <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                  {showCritical ? 'Hide' : 'Review'}
                </Text>
                {showCritical ? (
                  <ChevronUp size={15} color={colors.ink} />
                ) : (
                  <ChevronDown size={15} color={colors.ink} />
                )}
              </Button>
            </View>
          ) : cards.length > 0 ? (
            <View
              style={[
                styles.allGood,
                {
                  backgroundColor: palette.box.green.backgroundColor,
                  borderColor: palette.box.green.borderColor,
                },
              ]}
            >
              <CheckCircle2 size={16} color={palette.text.green} />
              <Text style={[styles.allGoodText, { color: palette.text.green }]}>
                All subjects are on track
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {showCritical && critical.length > 0 ? (
        <Card style={styles.critCard}>
          <Text style={[styles.overallTitle, { color: colors.ink }]}>Critical subjects</Text>
          <Text style={[styles.critSub, { color: colors.muted }]}>
            Below target or out of reach. Lowest first.
          </Text>
          <View style={styles.critList}>
            {critical.map((c) => (
              <View key={c.key} style={[styles.critItem, { backgroundColor: colors.inset }]}>
                <View style={styles.critItemTop}>
                  {c.r.color ? (
                    <View style={[styles.dot, { backgroundColor: c.r.color }]} />
                  ) : null}
                  <Text style={[styles.critItemName, { color: colors.ink }]} numberOfLines={1}>
                    {c.r.name}
                  </Text>
                  <Text style={[styles.critItemPct, { color: palette.text.red }]}>
                    {c.r.pct == null ? '-' : `${c.r.pct}%`}
                  </Text>
                </View>
                <Text style={[styles.critItemDesc, { color: colors.muted }]}>
                  {criticalLine(c)}
                </Text>
                {c.r.id ? (
                  <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                    <Button size="sm" variant="glass" onPress={() => planSubject(c.r.id)}>
                      <Calculator size={14} color={colors.ink} />
                      <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                        Open in planner
                      </Text>
                    </Button>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={Calculator}
          title="Nothing to show yet"
          text="Add subjects and weekly classes, then mark attendance from your dashboard."
        />
      ) : (
        <View style={{ gap: 10 }}>
          <View style={styles.filterRow}>
            {rows.length > 1 ? (
              <View style={styles.filterPills}>
                {[
                  { k: 'all', l: `All (${rows.length})` },
                  ...(critical.length > 0 ? [{ k: 'critical', l: `Critical (${critical.length})` }] : []),
                ].map(({ k, l }) => {
                  const on = filter === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      onPress={() => setFilter(k)}
                      activeOpacity={0.75}
                      style={[
                        styles.filterBtn,
                        on
                          ? { backgroundColor: colors.accent, borderColor: colors.accent }
                          : { backgroundColor: colors.surface, borderColor: colors.line },
                      ]}
                    >
                      <Text style={[styles.filterBtnText, { color: on ? '#FFFFFF' : colors.body }]}>
                        {l}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
            {visible.length > 1 ? (
              <TouchableOpacity onPress={toggleAll} style={styles.expandAllBtn}>
                <Text style={[styles.expandAllText, { color: colors.body }]}>
                  {allOpen ? 'Collapse all' : 'Expand all'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {visible.length === 0 ? (
            <Card style={styles.emptyFilter}>
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>Every subject is on track</Text>
              <Text style={[styles.emptySub, { color: colors.muted }]}>
                Nothing is below target or out of reach.
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {visible.map(({ key, r, t, status, plan, critical: isCritical }) => {
                const meta = STATUS_META[status];
                const info = shortInfo(r, plan);
                const line = leftLine(r.left, plan);
                const isOpen = openIds.has(key);

                return (
                  <Card
                    key={key}
                    style={[
                      styles.subjCard,
                      isCritical ? { borderLeftWidth: 4, borderLeftColor: colors.badSolid } : null,
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => toggle(key)}
                      activeOpacity={0.7}
                      style={styles.subjTrigger}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.subjTitleRow}>
                          {r.color ? (
                            <View style={[styles.subjDot, { backgroundColor: r.color }]} />
                          ) : null}
                          <Text style={[styles.subjName, { color: colors.ink }]} numberOfLines={1}>
                            {r.name}
                          </Text>
                        </View>
                        <Text
                          style={[styles.subjSub, { color: palette.text[info.tone] || colors.muted }]}
                          numberOfLines={1}
                        >
                          {info.text}
                          {r.code ? ` · ${r.code}` : ''}
                        </Text>
                      </View>
                      <View style={styles.subjRight}>
                        <Text style={[styles.subjPct, { color: palette.text[meta.tone] }]}>
                          {r.pct == null ? '-' : `${r.pct}%`}
                        </Text>
                        {r.held > 0 ? (
                          <Pill tone={meta.tone} palette={palette}>
                            {meta.label}
                          </Pill>
                        ) : null}
                      </View>
                      {isOpen ? (
                        <ChevronUp size={18} color={colors.muted} />
                      ) : (
                        <ChevronDown size={18} color={colors.muted} />
                      )}
                    </TouchableOpacity>

                    {!isOpen ? (
                      <View style={styles.collapsedBar}>
                        <ProgressBar value={r.pct || 0} target={t} />
                      </View>
                    ) : (
                      <View style={[styles.expandedBody, { borderTopColor: colors.lineSoft }]}>
                        <ProgressBar value={r.pct || 0} target={t} />
                        <View style={{ marginTop: 12 }}>
                          <StatStrip
                            colors={colors}
                            items={[
                              { label: 'Attended', value: `${r.attended}/${r.held}` },
                              { label: 'Target', value: `${t}%` },
                              { label: 'Left', value: r.left ?? '-' },
                              plan?.canReach && r.left > 0
                                ? plan.canSkip > 0
                                  ? { label: 'Can skip', value: plan.canSkip, color: colors.okFg }
                                  : { label: 'Must attend', value: plan.mustAttend }
                                : { label: 'Best finish', value: plan ? `${Math.round(plan.best)}%` : '-' },
                            ]}
                          />
                        </View>

                        {line ? (
                          <View style={styles.lineRow}>
                            <CalendarClock size={15} color={palette.text[line.tone]} />
                            <Text style={[styles.lineText, { color: palette.text[line.tone] }]}>
                              {line.text}
                            </Text>
                          </View>
                        ) : null}

                        {r.id ? (
                          <View style={styles.subjActions}>
                            <Button size="sm" variant="ghost" onPress={() => planSubject(r.id)}>
                              <Calculator size={15} color={colors.ink} />
                              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                                Plan
                              </Text>
                            </Button>
                            <Button size="sm" variant="ghost" onPress={() => openErp(r)}>
                              <RefreshCw size={15} color={colors.ink} />
                              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                                Match college ERP
                              </Text>
                            </Button>
                          </View>
                        ) : null}
                      </View>
                    )}
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      )}

      <View style={styles.plannerSection}>
        <AttendancePlanner
          rows={rows}
          overall={overall}
          target={target}
          selectedId={plannerSubject}
          onSelect={setPlannerSubject}
          remainingStatus={remaining.status}
          remainingMessage={remaining.message}
        />
      </View>

      <Modal
        open={Boolean(erp)}
        onClose={() => setErp(null)}
        title={`Match college ERP: ${erp?.name || ''}`}
      >
        <View style={{ gap: 14 }}>
          <Text style={[styles.erpDesc, { color: colors.muted }]}>
            Enter the numbers your college portal shows. We add the difference as extra classes so both match.
          </Text>
          {erpError ? <Alert type="error">{erpError}</Alert> : null}
          <View style={styles.erpRow}>
            <View style={{ flex: 1 }}>
              <Field
                label="Attended (college)"
                type="number"
                value={erpForm.attended}
                onChangeText={(v) => setErpForm({ ...erpForm, attended: v })}
                required
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Held (college)"
                type="number"
                value={erpForm.held}
                onChangeText={(v) => setErpForm({ ...erpForm, held: v })}
                required
              />
            </View>
          </View>
          <Field
            label="Note (optional)"
            value={erpForm.note}
            onChangeText={(v) => setErpForm({ ...erpForm, note: v })}
            placeholder="Synced with ERP on 24 Oct"
          />
          <Button onPress={matchErp} loading={erpBusy}>
            Match records
          </Button>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  erpResRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  erpResText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  overallCard: {
    padding: 16,
    marginBottom: 14,
  },
  overallTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringPct: {
    fontSize: 20,
    fontWeight: '700',
  },
  ringSub: {
    fontSize: 11,
    marginTop: 2,
  },
  titlePill: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  overallTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  attendedSub: {
    fontSize: 13,
    marginTop: 3,
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  stripWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    gap: 1,
  },
  stripCell: {
    width: '49.8%',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  stripLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  stripVal: {
    fontSize: 19,
    fontWeight: '700',
    marginTop: 2,
  },
  stripSkel: {
    height: 20,
    width: 44,
    borderRadius: 6,
    marginTop: 4,
  },
  stripHint: {
    fontSize: 11,
    marginTop: 2,
  },
  remWarn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
  },
  remWarnText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  critCallout: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  critLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  critCount: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  critNames: {
    fontSize: 12.5,
    marginTop: 1,
  },
  allGood: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  allGoodText: {
    fontSize: 13,
    fontWeight: '600',
  },
  critCard: {
    padding: 16,
    marginBottom: 14,
  },
  critSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  critList: {
    marginTop: 12,
    gap: 8,
  },
  critItem: {
    borderRadius: 12,
    padding: 12,
  },
  critItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  critItemName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  critItemPct: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  critItemDesc: {
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 18,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterPills: {
    flexDirection: 'row',
    gap: 8,
  },
  filterBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  filterBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  expandAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  expandAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyFilter: {
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13.5,
    marginTop: 4,
  },
  subjCard: {
    padding: 0,
    overflow: 'hidden',
  },
  subjTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  subjTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subjDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  subjName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  subjSub: {
    fontSize: 12.5,
    marginTop: 3,
  },
  subjRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  subjPct: {
    fontSize: 18.5,
    fontWeight: '700',
  },
  collapsedBar: {
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  expandedBody: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 12,
  },
  lineText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  subjActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  plannerSection: {
    marginTop: 22,
  },
  erpDesc: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  erpRow: {
    flexDirection: 'row',
    gap: 10,
  },
});

export default Attendance;

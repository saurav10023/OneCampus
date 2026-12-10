import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  AlertTriangle,
  ArrowDown,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  RefreshCw,
  Sparkles,
  Undo2,
} from 'lucide-react-native';
import { attendanceApi, extraApi, errMsg } from '@/api/endpoints';
import { useOutletContext } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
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

/* ---------- small building blocks ---------- */

const Pill = ({ tone = 'neutral', palette, children }) => {
  const b = palette.box[tone] || palette.box.neutral;
  return (
    <View style={[styles.pill, { backgroundColor: b.backgroundColor, borderColor: b.borderColor }]}>
      <Text style={[styles.pillText, { color: b.color }]}>{children}</Text>
    </View>
  );
};

// Tile grid: 2 columns for the overall card, 4 for compact subject rows. No overlaps, tiles never wrap text.
const StatStrip = ({ items, loading, colors, cols = 2 }) => (
  <View style={styles.statGrid}>
    {items.map((s) => (
      <View
        key={s.label}
        style={[
          styles.statTile,
          cols === 4 ? styles.statTile4 : styles.statTile2,
          { backgroundColor: colors.inset, borderColor: colors.lineSoft },
        ]}
      >
        <Text style={[styles.stripLabel, { color: colors.muted }]} numberOfLines={1}>
          {s.label}
        </Text>
        {loading ? (
          <View style={[styles.stripSkel, { backgroundColor: colors.lineSoft }]} />
        ) : (
          <Text
            style={[styles.stripVal, cols === 4 && styles.stripVal4, { color: s.color || colors.ink }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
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

const BtnLabel = ({ children, colors }) => (
  <Text style={{ color: colors.ink, fontSize: 12.5, fontWeight: '600' }}>{children}</Text>
);

/* ---------- pure helpers ---------- */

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
  if (!plan.canReach)
    return { tone: 'red', text: `${plural(left, 'class')} left. Best finish ${Math.round(plan.best)}%, below target` };
  if (plan.canSkip > 0) return { tone: 'green', text: `${plural(left, 'class')} left. You can skip ${plan.canSkip}` };
  return { tone: 'amber', text: `${plural(left, 'class')} left. Attend all of them` };
};

const criticalLine = (c) => {
  const { r, t, plan } = c;
  if (plan && r.left > 0 && !plan.canReach) return `Out of reach: best finish is ${Math.round(plan.best)}% against ${t}%.`;
  if (plan && plan.canReach && plan.mustAttend > 0)
    return `Below ${t}%. Attend ${plan.mustAttend} of the next ${r.left} classes to recover.`;
  return `${r.pct}% against a ${t}% target.`;
};

/* ---------- screen ---------- */

const Attendance = () => {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);
  const { scrollToY } = useScroll();
  const plannerY = useRef(0);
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

  usePullToRefresh(load);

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

  const scrollToPlanner = useCallback(() => {
    scrollToY(Math.max(0, plannerY.current - 12), true);
  }, [scrollToY]);

  const planSubject = (id) => {
    setPlannerSubject(id);
    scrollToPlanner();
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

  if (loading && !data) {
    return <PageSpinner label="Loading attendance" sub="Calculating your subject percentages…" />;
  }

  const names = critical.slice(0, 2).map((c) => c.r.name).join(', ');
  const extra = critical.length - 2;
  const statsLoading = remaining.status === 'loading';

  return (
    <View style={styles.page}>
      <PageHeader
        title="Attendance"
        subtitle={`Target ${target}% · ${setup.name}`}
        action={<Checkbox checked={showArchived} onChange={setShowArchived} label="Archived" />}
      />

      <View style={styles.plannerJumpRow}>
        <Pressable
          onPress={scrollToPlanner}
          accessibilityRole="button"
          accessibilityLabel="Open Attendance Planner"
          style={({ pressed }) => [
            styles.plannerBtn,
            {
              backgroundColor: colors.accent,
              borderColor: colors.brandLine || colors.accent,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <View style={styles.plannerIconBadge}>
            <Calculator size={13} color={colors.accent} />
          </View>
          <Text style={styles.plannerBtnText}>Attendance Planner</Text>
          <View style={styles.plannerTag}>
            <Sparkles size={10} color="#FDE68A" />
            <Text style={styles.plannerTagText}>Skip guide</Text>
          </View>
          <View style={styles.plannerArrow}>
            <ArrowDown size={13} color="#FFFFFF" />
          </View>
        </Pressable>
      </View>

      {error ? <Alert type="error" style={styles.gapB}>{error}</Alert> : null}

      {erpResult ? (
        <Alert type="success" style={styles.gapB}>
          <View style={styles.erpResRow}>
            <Text style={[styles.erpResText, { color: colors.okFg }]}>
              {erpResult.res.changed === false
                ? 'Already in sync with the college record.'
                : `Matched ${erpResult.subject.name} to your college record.`}
            </Text>
            {erpResult.res.changed !== false ? (
              <Button size="sm" variant="glass" onPress={undoErp}>
                <Undo2 size={13} color={colors.ink} />
                <BtnLabel colors={colors}>Undo</BtnLabel>
              </Button>
            ) : null}
          </View>
        </Alert>
      ) : null}

      {/* ---------- overall ---------- */}
      {overall?.pct != null ? (
        <Card style={styles.overallCard}>
          <View style={styles.overallTop}>
            <Ring value={overall.pct} target={target} tone={overallTone} size={88}>
              <Text style={[styles.ringPct, { color: colors.ink }]} numberOfLines={1}>
                {overall.pct}%
              </Text>
            </Ring>
            <View style={styles.overallInfo}>
              <Text style={[styles.overallEyebrow, { color: colors.muted }]} numberOfLines={1}>
                OVERALL ATTENDANCE
              </Text>
              <Text style={[styles.attendedMain, { color: colors.ink }]} numberOfLines={1}>
                {overall.attended}
                <Text style={[styles.attendedOf, { color: colors.muted }]}> / {overall.held} classes</Text>
              </Text>
              <View style={styles.pillRow}>
                <Pill tone={overallTone} palette={palette}>
                  {STATUS_META[overallStatus].label}
                </Pill>
                <Text style={[styles.targetTxt, { color: colors.muted }]} numberOfLines={1}>
                  Target {target}%
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.barWrap}>
            <ProgressBar value={overall.pct} target={target} />
          </View>

          {remaining.status !== 'error' ? (
            <View style={styles.statsWrap}>
              <StatStrip
                loading={statsLoading}
                colors={colors}
                items={[
                  { label: 'Classes left', value: overall.left ?? '-', hint: 'holidays excluded' },
                  {
                    label: 'Can skip',
                    value: overallPlan?.canReach ? overallPlan.canSkip : '-',
                    hint: overallPlan ? (overallPlan.canReach ? `of ${overall.left} left` : 'target out of reach') : undefined,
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
              <AlertTriangle size={14} color={colors.warnFg} style={{ marginTop: 2 }} />
              <Text style={[styles.remWarnText, { color: colors.warnFg }]}>
                Couldn't load your upcoming classes
                {remaining.message ? ` (${remaining.message})` : ''}, so end-of-semester numbers are hidden.
              </Text>
            </View>
          )}

          {critical.length > 0 ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowCritical((v) => !v)}
              style={[
                styles.callout,
                {
                  backgroundColor: palette.box.red.backgroundColor,
                  borderColor: palette.box.red.borderColor,
                },
              ]}
            >
              <AlertTriangle size={16} color={palette.text.red} />
              <View style={styles.flex1}>
                <Text style={[styles.critCount, { color: palette.text.red }]} numberOfLines={1}>
                  {plural(critical.length, 'critical subject')}
                </Text>
                <Text style={[styles.critNames, { color: palette.text.red }]} numberOfLines={1}>
                  {names}
                  {extra > 0 ? ` +${extra} more` : ''}
                </Text>
              </View>
              <View style={styles.reviewWrap}>
                <Text style={[styles.reviewTxt, { color: palette.text.red }]}>
                  {showCritical ? 'Hide' : 'Review'}
                </Text>
                {showCritical ? (
                  <ChevronUp size={15} color={palette.text.red} />
                ) : (
                  <ChevronDown size={15} color={palette.text.red} />
                )}
              </View>
            </TouchableOpacity>
          ) : cards.length > 0 ? (
            <View
              style={[
                styles.callout,
                {
                  backgroundColor: palette.box.green.backgroundColor,
                  borderColor: palette.box.green.borderColor,
                },
              ]}
            >
              <CheckCircle2 size={16} color={palette.text.green} />
              <Text style={[styles.allGoodText, { color: palette.text.green }]}>All subjects are on track</Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* ---------- critical list ---------- */}
      {showCritical && critical.length > 0 ? (
        <Card style={styles.critCard}>
          <View style={styles.critHead}>
            <Text style={[styles.overallTitle, { color: colors.ink }]}>Critical subjects</Text>
            <Text style={[styles.critSub, { color: colors.muted }]}>Lowest first</Text>
          </View>
          <View style={styles.critList}>
            {critical.map((c) => (
              <View key={c.key} style={[styles.critItem, { backgroundColor: colors.inset }]}>
                <View style={styles.rowCenter}>
                  {c.r.color ? <View style={[styles.dot, { backgroundColor: c.r.color }]} /> : null}
                  <Text style={[styles.critItemName, { color: colors.ink }]} numberOfLines={1}>
                    {c.r.name}
                  </Text>
                  <Text style={[styles.critItemPct, { color: palette.text.red }]}>
                    {c.r.pct == null ? '-' : `${c.r.pct}%`}
                  </Text>
                </View>
                <Text style={[styles.critItemDesc, { color: colors.muted }]}>{criticalLine(c)}</Text>
                {c.r.id ? (
                  <View style={styles.critBtn}>
                    <Button size="sm" variant="glass" onPress={() => planSubject(c.r.id)}>
                      <Calculator size={13} color={colors.ink} />
                      <BtnLabel colors={colors}>Open in planner</BtnLabel>
                    </Button>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* ---------- subjects ---------- */}
      {rows.length === 0 ? (
        <EmptyState
          icon={Calculator}
          title="Nothing to show yet"
          text="Add subjects and weekly classes, then mark attendance from your dashboard."
        />
      ) : (
        <View style={styles.listGap}>
          <View style={styles.filterRow}>
            {rows.length > 1 ? (
              <View style={[styles.segment, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                {[
                  { k: 'all', l: `All ${rows.length}` },
                  ...(critical.length > 0 ? [{ k: 'critical', l: `Critical ${critical.length}` }] : []),
                ].map(({ k, l }) => {
                  const on = filter === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      onPress={() => setFilter(k)}
                      activeOpacity={0.75}
                      style={[styles.segBtn, on ? { backgroundColor: colors.accent } : null]}
                    >
                      <Text style={[styles.segText, { color: on ? '#FFFFFF' : colors.body }]}>{l}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <View />
            )}
            {visible.length > 1 ? (
              <TouchableOpacity onPress={toggleAll} style={styles.expandAllBtn} activeOpacity={0.7}>
                {allOpen ? (
                  <ChevronsDownUp size={15} color={colors.body} />
                ) : (
                  <ChevronsUpDown size={15} color={colors.body} />
                )}
                <Text style={[styles.expandAllText, { color: colors.body }]}>
                  {allOpen ? 'Collapse' : 'Expand'}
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
            <View style={styles.listGap}>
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
                      isCritical ? { borderLeftWidth: 3, borderLeftColor: colors.badSolid } : null,
                    ]}
                  >
                    <TouchableOpacity onPress={() => toggle(key)} activeOpacity={0.7} style={styles.subjTrigger}>
                      <View style={styles.flex1}>
                        <View style={styles.rowCenter}>
                          {r.color ? <View style={[styles.subjDot, { backgroundColor: r.color }]} /> : null}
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
                        <ChevronUp size={16} color={colors.muted} />
                      ) : (
                        <ChevronDown size={16} color={colors.muted} />
                      )}
                    </TouchableOpacity>

                    {!isOpen ? (
                      <View style={styles.collapsedBar}>
                        <ProgressBar value={r.pct || 0} target={t} />
                      </View>
                    ) : (
                      <View style={[styles.expandedBody, { borderTopColor: colors.lineSoft }]}>
                        <ProgressBar value={r.pct || 0} target={t} />
                        <View style={{ marginTop: 10 }}>
                          <StatStrip
                            cols={4}
                            colors={colors}
                            items={[
                              { label: 'Attended', value: `${r.attended}/${r.held}` },
                              { label: 'Target', value: `${t}%` },
                              { label: 'Left', value: r.left ?? '-' },
                              plan?.canReach && r.left > 0
                                ? plan.canSkip > 0
                                  ? { label: 'Can skip', value: plan.canSkip, color: colors.okFg }
                                  : { label: 'Must attend', value: plan.mustAttend }
                                : { label: 'Best', value: plan ? `${Math.round(plan.best)}%` : '-' },
                            ]}
                          />
                        </View>

                        {line ? (
                          <View style={styles.lineRow}>
                            <CalendarClock size={14} color={palette.text[line.tone]} />
                            <Text style={[styles.lineText, { color: palette.text[line.tone] }]}>{line.text}</Text>
                          </View>
                        ) : null}

                        {r.id ? (
                          <View style={styles.subjActions}>
                            <Button size="sm" variant="glass" onPress={() => planSubject(r.id)}>
                              <Calculator size={14} color={colors.ink} />
                              <BtnLabel colors={colors}>Plan</BtnLabel>
                            </Button>
                            <Button size="sm" variant="glass" onPress={() => openErp(r)}>
                              <RefreshCw size={14} color={colors.ink} />
                              <BtnLabel colors={colors}>Match ERP</BtnLabel>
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

      <View
        style={styles.plannerSection}
        onLayout={(e) => {
          plannerY.current = e.nativeEvent.layout.y;
        }}
      >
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

      <Modal open={Boolean(erp)} onClose={() => setErp(null)} title={`Match college ERP: ${erp?.name || ''}`}>
        <View style={{ gap: 12 }}>
          <Text style={[styles.erpDesc, { color: colors.muted }]}>
            Enter the numbers your college portal shows. We add the difference as extra classes so both match.
          </Text>
          {erpError ? <Alert type="error">{erpError}</Alert> : null}
          <View style={styles.erpRow}>
            <View style={styles.flex1}>
              <Field
                label="Attended (college)"
                type="number"
                value={erpForm.attended}
                onChangeText={(v) => setErpForm({ ...erpForm, attended: v })}
                required
              />
            </View>
            <View style={styles.flex1}>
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
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  flex1: { flex: 1, minWidth: 0 },
  gapB: { marginBottom: 10 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  listGap: { gap: 8 },

  erpResRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  erpResText: { flex: 1, fontSize: 13, fontWeight: '500' },

  overallTitle: { fontSize: 15.5, fontWeight: '700' },
  overallCard: { padding: 16, marginBottom: 12 },
  overallTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringPct: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  overallInfo: { flex: 1, minWidth: 0, gap: 4 },
  overallEyebrow: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.8 },
  attendedMain: { fontSize: 22, fontWeight: '800' },
  attendedOf: { fontSize: 13, fontWeight: '500' },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  targetTxt: { flexShrink: 1, fontSize: 12.5, fontWeight: '500' },
  barWrap: { marginTop: 14 },
  statsWrap: { marginTop: 14 },

  pill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700' },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  statTile: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, minWidth: 0 },
  statTile2: { width: '48.5%' },
  statTile4: { width: '23.5%', paddingHorizontal: 7, paddingVertical: 8 },
  stripLabel: { fontSize: 11, fontWeight: '500' },
  stripVal: { fontSize: 20, fontWeight: '800', marginTop: 3 },
  stripVal4: { fontSize: 15, marginTop: 2 },
  stripSkel: { height: 20, width: 40, borderRadius: 6, marginTop: 4 },
  stripHint: { fontSize: 10.5, marginTop: 2 },

  remWarn: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 10 },
  remWarnText: { flex: 1, fontSize: 12, lineHeight: 17 },

  callout: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  critCount: { fontSize: 13, fontWeight: '700' },
  critNames: { fontSize: 12, marginTop: 1 },
  reviewTxt: { fontSize: 12.5, fontWeight: '700' },
  allGoodText: { fontSize: 13, fontWeight: '600' },

  critCard: { padding: 14, marginBottom: 10 },
  critHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  critSub: { fontSize: 11.5 },
  critList: { marginTop: 10, gap: 7 },
  critItem: { borderRadius: 12, padding: 10 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  critItemName: { flex: 1, fontSize: 14, fontWeight: '600' },
  critItemPct: { fontSize: 14, fontWeight: '700' },
  critItemDesc: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  critBtn: { marginTop: 7, alignSelf: 'flex-start' },

  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  segment: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, padding: 3, gap: 2 },
  segBtn: { height: 28, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  segText: { fontSize: 12.5, fontWeight: '600' },
  expandAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6 },
  expandAllText: { fontSize: 12.5, fontWeight: '600' },

  emptyFilter: { padding: 18, alignItems: 'center' },
  emptyTitle: { fontSize: 14.5, fontWeight: '700' },
  emptySub: { fontSize: 13, marginTop: 3 },

  subjCard: { padding: 0, overflow: 'hidden' },
  subjTrigger: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  subjDot: { width: 8, height: 8, borderRadius: 999 },
  subjName: { flex: 1, fontSize: 14.5, fontWeight: '600' },
  subjSub: { fontSize: 12, marginTop: 2 },
  subjRight: { alignItems: 'flex-end', gap: 3 },
  subjPct: { fontSize: 17, fontWeight: '700' },
  collapsedBar: { paddingHorizontal: 12, paddingBottom: 10 },
  expandedBody: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10 },
  lineText: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  subjActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },

  plannerJumpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -6,
    marginBottom: 12,
  },
  plannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 5,
    paddingRight: 7,
    paddingVertical: 4,
  },
  plannerIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannerBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  plannerTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  plannerTagText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  plannerArrow: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannerSection: { marginTop: 16 },
  erpDesc: { fontSize: 13, lineHeight: 18 },
  erpRow: { flexDirection: 'row', gap: 10 },
});

export default Attendance;
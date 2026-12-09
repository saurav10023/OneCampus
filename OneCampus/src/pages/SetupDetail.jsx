import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ImagePlus,
  Link2,
  Settings,
  Target,
  Timer,
  UserPen,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate, useParams, useSearchParams } from '@/lib/router';
import { setupsApi, errMsg } from '@/api/endpoints';
import { Alert, Button, Card, fmtDate } from '@/components/Ui';
import SubjectsTab from './setup/SubjectsTab';
import ClassesTab from './setup/ClassesTab';
import CalendarTab from './setup/CalendarTab';
import SettingsTab from './setup/SettingsTab';
import OfficialJoin from '@/components/OfficialJoin';
import ImportToSetup from '@/components/ImportToSetup';
import { FadeIn, Flash, SemesterBar, Skeleton, useFlash } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const TABS = [
  { key: 'subjects', label: 'Subjects', short: 'Subjects', icon: BookOpen },
  { key: 'classes', label: 'Classes', short: 'Classes', icon: CalendarClock },
  { key: 'calendar', label: 'Calendar', short: 'Calendar', icon: CalendarRange },
  { key: 'official', label: 'Official schedule', short: 'Official', icon: Link2 },
  { key: 'settings', label: 'Settings', short: 'Settings', icon: Settings },
];

const daysUntil = (d) => {
  if (!d) return null;
  const end = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - today) / 86400000);
};

const semesterNote = (setup) => {
  const toEnd = daysUntil(setup.endDate);
  const toStart = daysUntil(setup.startDate);
  if (toStart != null && toStart > 0) return `Starts in ${toStart} day${toStart === 1 ? '' : 's'}`;
  if (toEnd == null) return null;
  if (toEnd < 0) return 'Semester ended';
  if (toEnd === 0) return 'Last day today';
  return `${toEnd} day${toEnd === 1 ? '' : 's'} left`;
};

const Fact = ({ icon: Icon, label, note, children, colors, brandTone }) => (
  <View
    style={[
      styles.factBox,
      { backgroundColor: colors.inset, borderColor: colors.lineSoft },
    ]}
  >
    <View style={[styles.factIcon, { backgroundColor: brandTone.bg }]}>
      <Icon size={15} color={brandTone.tx} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.factLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.factVal, { color: colors.ink }]}>{children}</Text>
      {note ? <Text style={[styles.factNote, { color: colors.muted }]}>{note}</Text> : null}
    </View>
  </View>
);

const SectionTabs = ({ value, onChange, colors }) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={{ marginBottom: 16 }}
    contentContainerStyle={[
      styles.tabsTrack,
      { backgroundColor: colors.inset, borderColor: colors.line },
    ]}
  >
    {TABS.map(({ key, short, icon: Icon }) => {
      const on = value === key;
      return (
        <TouchableOpacity
          key={key}
          onPress={() => onChange(key)}
          activeOpacity={0.75}
          style={[
            styles.tabPill,
            on ? { backgroundColor: colors.accent } : null,
          ]}
        >
          <Icon size={16} color={on ? '#FFFFFF' : colors.body} />
          <Text style={[styles.tabText, { color: on ? '#FFFFFF' : colors.body }]}>
            {short}
          </Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

const Chip = ({ children, tone = 'brand', colors }) => {
  const t = toneFor(colors, tone === 'amber' ? 'warn' : 'brand');
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      {children}
    </View>
  );
};

const SetupDetail = () => {
  const { setupId } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { colors } = useThemeTokens();
  const brandTone = toneFor(colors, 'brand');
  const warnTone = toneFor(colors, 'warn');
  const [params, setParams] = useSearchParams();

  const [setup, setSetup] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);
  const [flashMsg, flash] = useFlash();

  const [importOpen, setImportOpen] = useState(false);
  const [importKey, setImportKey] = useState(0);

  const wanted = params.get('tab');
  const tab = TABS.some((t) => t.key === wanted) ? wanted : 'subjects';
  const setTab = (key) => setParams({ tab: key }, { replace: true });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setupsApi
      .get(setupId)
      .then((s) => alive && setSetup(s))
      .catch((e) => alive && setError(errMsg(e, 'Could not load this setup')))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [setupId]);

  const makeCurrent = async () => {
    setActivating(true);
    setError('');
    try {
      await setupsApi.activate(setupId);
      await refreshUser();
      flash('This is now your current setup');
    } catch (e) {
      setError(errMsg(e, 'Could not make this setup current'));
    } finally {
      setActivating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <View style={{ gap: 12 }}>
          <Skeleton height={34} style={{ width: 110 }} />
          <Skeleton height={210} />
          <Skeleton height={54} />
          <Skeleton height={150} />
        </View>
      </View>
    );
  }

  if (error && !setup) {
    return (
      <View style={styles.page}>
        <Alert type="error">{error || 'Setup not found.'}</Alert>
        <Link to="/setups" style={styles.backRow}>
          <ArrowLeft size={16} color={colors.accent} />
          <Text style={[styles.backAccent, { color: colors.accent }]}>Back to setups</Text>
        </Link>
      </View>
    );
  }

  if (!setup) return null;

  const readOnly = setup.status === 'archived';
  const isCurrent = setup._id === user?.activeSetupId && !readOnly;
  const scope = [
    setup.branch,
    setup.section && `Section ${setup.section}`,
    setup.semesterLabel,
    setup.academicYear,
  ]
    .filter(Boolean)
    .join(' · ');
  const note = semesterNote(setup);

  return (
    <View style={styles.page}>
      <Link to="/setups" style={styles.backRow}>
        <ArrowLeft size={15} color={colors.muted} />
        <Text style={[styles.backText, { color: colors.muted }]}>All setups</Text>
      </Link>

      <FadeIn>
        <Card style={styles.heroCard}>
          <View
            style={[
              styles.heroEdge,
              { backgroundColor: isCurrent ? colors.accent : colors.lineStrong },
            ]}
          />
          <View style={styles.heroBody}>
            {(isCurrent || readOnly || setup.officialScheduleId) ? (
              <View style={styles.chipsRow}>
                {isCurrent ? (
                  <Chip colors={colors}>
                    <CheckCircle2 size={13} color={brandTone.tx} />
                    <Text style={[styles.chipText, { color: brandTone.tx }]}>Current setup</Text>
                  </Chip>
                ) : null}
                {readOnly ? (
                  <Chip tone="amber" colors={colors}>
                    <Text style={[styles.chipText, { color: warnTone.tx }]}>Archived</Text>
                  </Chip>
                ) : null}
                {setup.officialScheduleId ? (
                  <Chip colors={colors}>
                    <Link2 size={13} color={brandTone.tx} />
                    <Text style={[styles.chipText, { color: brandTone.tx }]}>Official schedule</Text>
                  </Chip>
                ) : null}
              </View>
            ) : null}

            <Text style={[styles.heroTitle, { color: colors.ink }]}>{setup.name}</Text>
            {scope ? <Text style={[styles.heroScope, { color: colors.muted }]}>{scope}</Text> : null}

            <View style={styles.actionRow}>
              {!readOnly ? (
                <Button variant="glass" onPress={() => setImportOpen(true)}>
                  <ImagePlus size={15} color={colors.ink} />
                  <Text style={{ color: colors.ink, fontSize: 13.5, fontWeight: '600' }}>
                    Import from images
                  </Text>
                </Button>
              ) : null}
              {isCurrent ? (
                <Button onPress={() => navigate('/dashboard')}>
                  <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' }}>
                    Today's classes
                  </Text>
                  <ArrowRight size={15} color="#FFFFFF" />
                </Button>
              ) : !readOnly ? (
                <Button variant="glass" loading={activating} onPress={makeCurrent}>
                  <CheckCircle2 size={15} color={colors.ink} />
                  <Text style={{ color: colors.ink, fontSize: 13.5, fontWeight: '600' }}>
                    Make current
                  </Text>
                </Button>
              ) : null}
            </View>

            {!readOnly ? (
              <View style={{ marginTop: 16 }}>
                <SemesterBar start={setup.startDate} end={setup.endDate} />
              </View>
            ) : null}

            <View style={styles.factsGrid}>
              <Fact icon={Timer} label="Semester" note={note} colors={colors} brandTone={brandTone}>
                {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
              </Fact>
              <Fact icon={Target} label="Attendance target" colors={colors} brandTone={brandTone}>
                {setup.targetPercentage != null ? `${setup.targetPercentage}%` : 'Not set'}
              </Fact>
              <Fact
                icon={setup.officialScheduleId ? Link2 : UserPen}
                label="Source"
                colors={colors}
                brandTone={brandTone}
              >
                {setup.officialScheduleId ? "Follows your CR's schedule" : 'Added by you'}
              </Fact>
            </View>
          </View>
        </Card>
      </FadeIn>

      {(error || flashMsg || readOnly) ? (
        <View style={{ gap: 10, marginBottom: 14 }}>
          {error ? <Alert type="error">{error}</Alert> : null}
          <Flash message={flashMsg} />
          {readOnly ? (
            <Alert type="warning">
              This setup is archived and read-only. You can look around, but changes are turned off.
            </Alert>
          ) : null}
        </View>
      ) : null}

      <SectionTabs value={tab} onChange={setTab} colors={colors} />

      <FadeIn key={`${tab}-${importKey}`}>
        {tab === 'subjects' && <SubjectsTab setupId={setupId} readOnly={readOnly} />}
        {tab === 'classes' && <ClassesTab setupId={setupId} setup={setup} readOnly={readOnly} />}
        {tab === 'calendar' && <CalendarTab setupId={setupId} readOnly={readOnly} />}
        {tab === 'official' && <OfficialJoin setupId={setupId} readOnly={readOnly} />}
        {tab === 'settings' && <SettingsTab setup={setup} onUpdated={setSetup} readOnly={readOnly} />}
      </FadeIn>

      <ImportToSetup
        open={importOpen}
        onClose={() => setImportOpen(false)}
        setup={setup}
        onDone={() => {
          setImportKey((k) => k + 1);
          flash('Import finished');
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingVertical: 4,
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  backAccent: {
    fontSize: 14,
    fontWeight: '600',
  },
  heroCard: {
    padding: 0,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 16,
  },
  heroEdge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  heroBody: {
    padding: 16,
    paddingLeft: 18,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroTitle: {
    fontSize: 25,
    fontWeight: '700',
  },
  heroScope: {
    fontSize: 13.5,
    marginTop: 3,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  factsGrid: {
    gap: 10,
    marginTop: 16,
  },
  factBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  factIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factLabel: {
    fontSize: 12,
  },
  factVal: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },
  factNote: {
    fontSize: 12,
    marginTop: 2,
  },
  tabsTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 12,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

export default SetupDetail;

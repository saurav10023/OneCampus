import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft, ArrowRight, Bell, BookOpen, Check, Clock, ImagePlus, Link2, PencilLine, TrendingUp,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate } from '@/lib/router';
import { setupsApi, errMsg, pick } from '@/api/endpoints';
import { Alert, Button } from '@/components/Ui';
import { FadeIn } from '@/components/Ux';
import SetupForm from '@/components/SetupForm';
import OfficialJoin from '@/components/OfficialJoin';
import ImportToSetup from '@/components/ImportToSetup';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';
import * as GlassModule from '@/components/Glass';
import OnboardingHeader from '@/components/OnboardingHeader';

/* ───── Liquid Glass ───── */
const HAIR = StyleSheet.hairlineWidth;
const rgba = (c, a, fb) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fb;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const surface = (colors, dark, pressed) => ({
  borderWidth: HAIR,
  backgroundColor: dark ? `rgba(255,255,255,${pressed ? 0.1 : 0.065})` : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.20)' } : {}),
});
const tint = (c, dark, pressed) => ({
  borderWidth: HAIR,
  backgroundColor: rgba(c, (dark ? 0.14 : 0.08) + (pressed ? 0.07 : 0), '#F1F5F9'),
  borderColor: rgba(c, dark ? 0.38 : 0.24, '#CBD5E1'),
  ...(dark ? { borderTopColor: rgba(c, 0.55, '#CBD5E1') } : {}),
});
const GlassCard = GlassModule.default || GlassModule.GlassCard;
const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const body = (
    <View style={[!GlassCard && surface(colors, dark), style, { borderRadius: 18, overflow: 'hidden' },
      GlassCard && { backgroundColor: dark ? 'rgba(0,0,0,0.38)' : rgba(colors.accent, 0.025, 'transparent') }]}>
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={18}>{body}</GlassCard> : body;
};

/* ───── constants ───── */
const STEPS = ['Semester details', 'Add classes'];
const CHIPS = [
  { icon: Clock, label: 'Timetable' },
  { icon: TrendingUp, label: 'Attendance' },
  { icon: Bell, label: 'CR updates' },
];
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/* ───── pieces ───── */
const CardLabel = ({ icon: Icon, label, hint }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={st.row}>
      <Icon size={14} color={colors.accent} />
      <Text style={[st.head, st.flex, { color: colors.ink }]}>{label}</Text>
      <Text style={[st.small, { color: colors.muted }]}>{hint}</Text>
    </View>
  );
};

const OptionTile = ({ icon: Icon, title, text, tag, onPress }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tag ? `${title}, ${tag}` : title}
      style={({ pressed }) => [st.tile, surface(colors, dark, pressed)]}>
      <View style={st.row}>
        <View style={[st.tileIcon, { backgroundColor: rgba(colors.accent, dark ? 0.22 : 0.14, colors.brandBg) }]}>
          <Icon size={15} color={colors.accent} />
        </View>
        <View style={st.flex} />
        {tag ? <Text style={[st.tag, { color: colors.accent }]}>{tag}</Text> : null}
      </View>
      <Text style={[st.tileTitle, { color: colors.ink }]}>{title}</Text>
      <Text style={[st.meta, { color: colors.muted }]}>{text}</Text>
    </Pressable>
  );
};

/* ───── screen ───── */
const Onboarding = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const { scrollToTop } = useScroll();

  const [returning] = useState(() => Boolean(user?.activeSetupId));
  const [hasSetups, setHasSetups] = useState(false);
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notCurrent, setNotCurrent] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState(false);

  const step = created ? 1 : 0;

  useEffect(() => {
    let alive = true;
    setupsApi
      .list()
      .then((list) => { if (alive && list.length > 0) setHasSetups(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // The submit button is at the bottom of the form, so bring errors and new steps into view.
  useEffect(() => { scrollToTop(false); }, [step, error, imported, scrollToTop]);

  const create = async (body) => {
    setSaving(true);
    setError('');
    try {
      const data = await setupsApi.create(body);
      const setup = pick(data, 'setup');
      // The setup exists from here on, so a failure below must not look like a failed create.
      await setupsApi.activate(setup._id).catch(() => setNotCurrent(true));
      await refreshUser?.()?.catch(() => {});
      setCreated(setup);
    } catch (e) {
      setError(
        e?.response?.status === 409
          ? `${errMsg(e).replace(/[.\s]+$/, '')}. To replace it, tick "Archive my previous active setup" and try again.`
          : errMsg(e, "We couldn't create your setup. Please check the details and try again.")
      );
    } finally {
      setSaving(false);
    }
  };

  const finish = () => navigate('/dashboard', { replace: true });

  const title = created
    ? created.name ? `${created.name} is ready` : 'Your setup is ready'
    : returning ? 'New semester' : 'Set up your semester';
  const ink = { color: colors.ink };
  const muted = { color: colors.muted };

  return (
    <View style={st.page}>
      <OnboardingHeader
        title={title}
        created={Boolean(created)}
        showBack={(returning || hasSetups) && !created}
      />

      {!created ? (
        <FadeIn style={st.stack}>
          {error ? <Alert type="error">{error}</Alert> : null}
          <Panel style={st.card}>
            <CardLabel icon={PencilLine} label="Your semester" hint="Editable later" />
            <SetupForm
              initial={{ branch: user?.branch, section: user?.section }}
              submitLabel="Create setup and continue"
              loading={saving}
              allowArchivePrevious
              onSubmit={create}
            />
          </Panel>
        </FadeIn>
      ) : (
        <FadeIn style={st.stack}>
          {notCurrent ? (
            <Alert type="warning">We couldn't make this your current setup. Open All setups and tap "Make current".</Alert>
          ) : null}
          {imported ? (
            <>
              <Alert type="success">Import finished. You're ready to go.</Alert>
              <Button onPress={finish}>
                <Text style={st.btnText}>Go to today's classes</Text>
                <ArrowRight size={14} color="#FFFFFF" />
              </Button>
            </>
          ) : null}

          <Panel style={st.card}>
            <CardLabel icon={Link2} label="Join a schedule" hint="Quickest way" />
            <OfficialJoin setupId={created._id} onJoined={finish} autoContinue />
          </Panel>

          <Text style={[st.small, st.center, muted]}>or add them another way</Text>
          <View style={st.tiles}>
            <OptionTile icon={ImagePlus} title="Import from images" text="Photo or screenshot of your timetable" tag="Beta"
              onPress={() => setImportOpen(true)} />
            <OptionTile icon={BookOpen} title="Add them myself" text="Subjects first, then weekly classes"
              onPress={() => navigate(`/setups/${created._id}?tab=subjects`, { replace: true })} />
          </View>

          {!imported ? (
            <Pressable onPress={finish} accessibilityRole="button" hitSlop={8} style={st.skip}>
              <Text style={[st.link, muted]}>Skip for now</Text>
            </Pressable>
          ) : null}

          <ImportToSetup open={importOpen} onClose={() => setImportOpen(false)} setup={created} onDone={() => setImported(true)} />
        </FadeIn>
      )}
    </View>
  );
};

const st = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  stack: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 10, gap: 8 },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  head: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  small: { fontSize: 10.5, fontWeight: '700' },
  link: { fontSize: 12, fontWeight: '700' },
  center: { textAlign: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  iconBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { height: 24, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8 },
  segment: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 14 },
  segItem: { flex: 1, height: 30, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  segText: { fontSize: 12, fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, borderRadius: 14, padding: 10, gap: 4 },
  tileIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 13, fontWeight: '700' },
  tag: { fontSize: 9.5, fontWeight: '800' },
  skip: { alignSelf: 'center', paddingVertical: 4 },
});

export default Onboarding;
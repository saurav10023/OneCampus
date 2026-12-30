import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, BookOpen, ImagePlus, Link2, PencilLine, Share2 } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate } from '@/lib/router';
import { setupsApi, errMsg, pick } from '@/api/endpoints';
import { Alert, Button } from '@/components/Ui';
import { FadeIn } from '@/components/Ux';
import SetupForm from '@/components/SetupForm';
import GeneralSetupForm from '@/components/GeneralSetupForm';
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
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.inset || '#0C1018') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.16)' } : {}),
});
const GlassCard = GlassModule.default || GlassModule.GlassCard;
const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const body = (
    <View style={[!GlassCard && surface(colors, dark), { borderRadius: 22, overflow: 'hidden' }, style]}>
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={22}>{body}</GlassCard> : body;
};

/* ───── pieces ───── */
const CardLabel = ({ icon: Icon, label, hint }) => {
  const { colors } = useThemeTokens();
  const accentColor = colors.accentInk || colors.accent;
  return (
    <View style={st.row}>
      <Icon size={14} color={accentColor} />
      <Text style={[st.head, st.flex, { color: colors.ink }]}>{label}</Text>
      <Text style={[st.small, { color: colors.muted }]}>{hint}</Text>
    </View>
  );
};

const OptionTile = ({ icon: Icon, title, text, tag, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const accentColor = colors.accentInk || colors.accent;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tag ? `${title}, ${tag}` : title}
      style={({ pressed }) => [st.tile, surface(colors, dark, pressed)]}>
      <View style={st.row}>
        <View style={[st.tileIcon, { backgroundColor: rgba(accentColor, dark ? 0.18 : 0.14, colors.brandBg) }]}>
          <Icon size={15} color={accentColor} />
        </View>
        <View style={st.flex} />
        {tag ? <Text style={[st.tag, { color: accentColor }]}>{tag}</Text> : null}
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
  const { colors } = useThemeTokens();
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

  const finish = () => navigate('/', { replace: true });

  const title = created
    ? created.name ? `${created.name} is ready` : 'Your setup is ready'
    : returning ? 'New semester' : 'Set up your semester';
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
          {user?.campusMode === 'general' ? (
            <Panel style={[st.card, { borderColor: colors.accent }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>
                    Have a classmate&apos;s share code or link?
                  </Text>
                  <Text style={{ fontSize: 12.5, color: colors.muted }}>
                    Skip manual setup and copy their timetable in one tap.
                  </Text>
                </View>
                <Button size="sm" onPress={() => navigate('/shared')}>
                  <Share2 size={14} color="#FFFFFF" /> Join
                </Button>
              </View>
            </Panel>
          ) : null}
          {error ? <Alert type="error">{error}</Alert> : null}
          {user?.campusMode === 'general' ? (
            <GeneralSetupForm
              initial={{ branch: user?.branch, section: user?.section }}
              ownerName={user?.fullName?.split(/\s+/)[0]}
              submitLabel="Create setup and continue"
              loading={saving}
              allowArchivePrevious
              onSubmit={create}
            />
          ) : (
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
          )}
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

          {user?.campusMode === 'general' ? (
            <Panel style={st.card}>
              <CardLabel icon={Share2} label="Join a classmate's setup" hint="1-click copy" />
              <Text style={[st.meta, { color: colors.muted, marginBottom: 10 }]}>
                Already have a share code or link? Copy their subjects and timetable instead of adding them manually.
              </Text>
              <Button onPress={() => navigate('/shared')}>
                <Share2 size={14} color="#FFFFFF" /> Browse or join by code
              </Button>
            </Panel>
          ) : (
            <Panel style={st.card}>
              <CardLabel icon={Link2} label="Join a schedule" hint="Quickest way" />
              <OfficialJoin setupId={created._id} onJoined={finish} autoContinue />
            </Panel>
          )}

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
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flex: 1, minWidth: 140, borderRadius: 16, padding: 11, gap: 4 },
  tileIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 13, fontWeight: '700' },
  tag: { fontSize: 10.5, fontWeight: '800' },
  skip: { alignSelf: 'center', paddingVertical: 4 },
});

export default Onboarding;
import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  Archive,
  ArrowRight,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Home,
  Layers,
  Link2,
  Megaphone,
  Plus,
  RefreshCw,
} from 'lucide-react-native';
import { useNavigate } from '@/lib/router';
import { Badge, Button } from '@/components/Ui';
import { GlassCard } from '@/components/Glass';
import { FadeIn } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const QUICK_STEPS = [
  {
    icon: CalendarPlus,
    title: '1. Create setup',
    text: 'Name your semester, branch, section, and start/end dates.',
  },
  {
    icon: Link2,
    title: '2. Sync or add classes',
    text: "Join your CR's published timetable or add/import your own.",
  },
  {
    icon: CheckCircle2,
    title: '3. Track in 2 taps',
    text: 'Mark daily classes Present, Absent, or Excused & plan skips.',
  },
];

/**
 * Rich recovery & navigation screen shown on Home (and setup-gated student tabs)
 * whenever the user has no active setup (brand new, archived previous semester, or deleted setup).
 */
export default function NoSetupNavigator({
  hasSetups = false,
  setupsCount,
  archivedCount = 0,
  activatableCount = 0,
  contextLabel = '',
  showHomeLink = false,
  onRefresh,
  refreshing = false,
  user,
  style,
}) {
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const { width } = useWindowDimensions();
  const wide = width >= 680;

  const totalCount = setupsCount ?? (hasSetups ? Math.max(1, archivedCount + activatableCount) : 0);
  const hasPaused = activatableCount > 0;
  const onlyArchived = !hasPaused && (archivedCount > 0 || (hasSetups && totalCount > 0));

  const cfg = hasPaused
    ? {
        tone: 'brand',
        badge: `${activatableCount} setup${activatableCount === 1 ? '' : 's'} ready`,
        icon: Layers,
        iconBg: colors.brandBg,
        iconBorder: colors.brandLine,
        iconColor: colors.accentSoft,
        title: contextLabel ? `${contextLabel} needs a current setup` : 'No current setup selected',
        body: `You have ${activatableCount} existing semester setup${activatableCount === 1 ? '' : 's'} saved, just none marked as current right now. Activate one to resume attendance tracking, or start a fresh semester.`,
        primaryLabel: 'Choose current setup',
        primaryIcon: CheckCircle2,
        primaryTo: '/setups?filter=active',
        secondaryLabel: 'Create new setup',
        secondaryIcon: Plus,
        secondaryTo: '/onboarding/setup',
        showRoadmap: false,
      }
    : onlyArchived
      ? {
          tone: 'amber',
          badge: archivedCount > 0
            ? `${archivedCount} archived semester${archivedCount === 1 ? '' : 's'}`
            : 'Semester archived',
          icon: Archive,
          iconBg: colors.warnBg,
          iconBorder: colors.warnLine,
          iconColor: colors.warnIcon,
          title: contextLabel
            ? `${contextLabel} paused — semester archived`
            : 'Previous semester archived',
          body: 'Your previous setup was archived or deleted, so no active semester is running right now. Create a new setup for your upcoming semester, or check your past attendance inside Archived setups.',
          primaryLabel: 'Create new setup',
          primaryIcon: Plus,
          primaryTo: '/onboarding/setup',
          secondaryLabel: 'View archived setups',
          secondaryIcon: Archive,
          secondaryTo: '/setups?filter=archived',
          showRoadmap: true,
        }
      : {
          tone: 'brand',
          badge: 'Get started',
          icon: BookOpen,
          iconBg: colors.brandBg,
          iconBorder: colors.brandLine,
          iconColor: colors.accentSoft,
          title: contextLabel ? `${contextLabel} needs a setup` : 'No active semester setup',
          body: "Your daily classes, timetable, and attendance percentage all run from an active semester setup. Create your setup in under a minute — or connect to your CR's official schedule.",
          primaryLabel: 'Create new setup',
          primaryIcon: Plus,
          primaryTo: '/onboarding/setup',
          secondaryLabel: 'Open setups',
          secondaryIcon: Layers,
          secondaryTo: '/setups',
          showRoadmap: true,
        };

  const HeroIcon = cfg.icon;
  const PrimaryIcon = cfg.primaryIcon;
  const SecondaryIcon = cfg.secondaryIcon;
  const showCr = user?.role === 'cr' || user?.role === 'admin';

  const utilityBg = dark ? 'rgba(255,255,255,0.06)' : colors.inset;
  const utilityBorder = dark ? 'rgba(255,255,255,0.12)' : colors.lineSoft;

  return (
    <FadeIn style={style}>
      <GlassCard radius={24}>
        <View style={s.cardInner}>
          {/* Header row */}
          <View style={s.heroTop}>
            <View
              style={[
                s.iconTile,
                { backgroundColor: cfg.iconBg, borderColor: cfg.iconBorder },
              ]}
            >
              <HeroIcon size={22} color={cfg.iconColor} />
            </View>

            <View style={s.heroMeta}>
              <Badge tone={cfg.tone}>{cfg.badge}</Badge>
              <Text style={[s.title, { color: colors.ink }]}>{cfg.title}</Text>
            </View>
          </View>

          <Text style={[s.body, { color: colors.body }]}>{cfg.body}</Text>

          {/* Primary / Secondary actions */}
          <View style={[s.ctaRow, !wide && s.ctaStack]}>
            <Button
              onPress={() => navigate(cfg.primaryTo)}
              style={wide ? s.ctaHalf : s.ctaFull}
            >
              <PrimaryIcon size={16} color={dark ? '#111113' : '#FFFFFF'} />
              <Text style={[s.primaryBtnText, { color: dark ? '#111113' : '#FFFFFF' }]}>
                {cfg.primaryLabel}
              </Text>
              <ArrowRight size={15} color={dark ? '#111113' : '#FFFFFF'} />
            </Button>

            <Button
              variant="glass"
              onPress={() => navigate(cfg.secondaryTo)}
              style={wide ? s.ctaHalf : s.ctaFull}
            >
              <SecondaryIcon size={15} color={colors.ink} />
              <Text style={[s.secondaryBtnText, { color: colors.ink }]}>
                {cfg.secondaryLabel}
              </Text>
            </Button>
          </View>

          {/* 3-step guide */}
          {cfg.showRoadmap ? (
            <View style={[s.stepsWrap, wide && s.stepsRow]}>
              {QUICK_STEPS.map((step) => {
                const StepIcon = step.icon;
                return (
                  <View
                    key={step.title}
                    style={[
                      s.stepCard,
                      wide && s.stepCardWide,
                      { backgroundColor: utilityBg, borderColor: utilityBorder },
                    ]}
                  >
                    <View style={s.stepHead}>
                      <StepIcon size={14} color={colors.accentSoft} />
                      <Text style={[s.stepTitle, { color: colors.ink }]} numberOfLines={1}>
                        {step.title}
                      </Text>
                    </View>
                    <Text style={[s.stepDesc, { color: colors.muted }]}>{step.text}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Quick links strip */}
          <View style={[s.utilRow, { borderTopColor: utilityBorder }]}>
            {showHomeLink ? (
              <Pressable
                onPress={() => navigate('/')}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.utilChip,
                  { backgroundColor: utilityBg, borderColor: utilityBorder, opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Home size={13} color={colors.accentSoft} />
                <Text style={[s.utilText, { color: colors.ink }]}>Home</Text>
              </Pressable>
            ) : null}

            {onRefresh ? (
              <Pressable
                onPress={onRefresh}
                disabled={refreshing}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.utilChip,
                  {
                    backgroundColor: utilityBg,
                    borderColor: utilityBorder,
                    opacity: refreshing ? 0.5 : pressed ? 0.78 : 1,
                  },
                ]}
              >
                <RefreshCw size={13} color={colors.ink} />
                <Text style={[s.utilText, { color: colors.ink }]}>Refresh</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => navigate('/explore')}
              accessibilityRole="button"
              style={({ pressed }) => [
                s.utilChip,
                { backgroundColor: utilityBg, borderColor: utilityBorder, opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <Compass size={13} color={colors.accentSoft} />
              <Text style={[s.utilText, { color: colors.ink }]}>Explore features</Text>
            </Pressable>

            {showCr ? (
              <Pressable
                onPress={() => navigate('/cr-studio')}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.utilChip,
                  { backgroundColor: utilityBg, borderColor: utilityBorder, opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Megaphone size={13} color={colors.violetIcon} />
                <Text style={[s.utilText, { color: colors.ink }]}>CR Studio</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </GlassCard>
    </FadeIn>
  );
}

const s = StyleSheet.create({
  cardInner: { padding: 18, gap: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMeta: { flex: 1, minWidth: 0, gap: 6 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, lineHeight: 25 },
  body: { fontSize: 13.5, lineHeight: 20 },
  ctaRow: { flexDirection: 'row', gap: 10 },
  ctaStack: { flexDirection: 'column', gap: 8 },
  ctaHalf: { flex: 1 },
  ctaFull: { width: '100%' },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  secondaryBtnText: { fontSize: 14, fontWeight: '600' },
  stepsWrap: { gap: 8 },
  stepsRow: { flexDirection: 'row', gap: 10 },
  stepCard: { borderRadius: 14, borderWidth: 1, padding: 11, gap: 4 },
  stepCardWide: { flex: 1, minWidth: 0 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepTitle: { flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: '700' },
  stepDesc: { fontSize: 12, lineHeight: 17 },
  utilRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  utilChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 34,
  },
  utilText: { fontSize: 12, fontWeight: '600' },
});

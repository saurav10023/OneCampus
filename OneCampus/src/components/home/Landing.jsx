import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, CalendarClock, CalendarDays, CalendarRange, CheckCircle2, ChevronDown, Megaphone, Users } from 'lucide-react-native';
import { Card, CtaLink, ROUTES } from './Shared';
import { useDemo } from './useHomeData';
import DashboardView from './DashboardView';
import LandingHero from './LandingHero';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

const Section = ({ label, title, sub, children }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.muted }}>{label}</Text>
        {title ? <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.5, lineHeight: 27, color: colors.ink }}>{title}</Text> : null}
        {sub ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
};

const Rows = ({ children }) => {
  const { colors } = useThemeTokens();
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      {React.Children.map(children, (child, i) => (
        <View style={{ borderTopWidth: i ? HAIR : 0, borderTopColor: colors.line }}>{child}</View>
      ))}
    </Card>
  );
};

const Faq = ({ faqs }) => {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(0);
  return (
    <Rows>
      {faqs.map((f, i) => {
        const on = open === i;
        return (
          <View key={f.q}>
            <Pressable
              onPress={() => setOpen(on ? -1 : i)}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: 52,
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: pressed ? colors.inset : 'transparent',
              })}
            >
              <Text style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: '600', color: colors.ink }}>{f.q}</Text>
              <ChevronDown size={18} color={on ? colors.ink : colors.faint} style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }} />
            </Pressable>
            {on ? (
              <Text style={{ paddingHorizontal: 16, paddingBottom: 14, fontSize: 13.5, lineHeight: 20, color: colors.body }}>{f.a}</Text>
            ) : null}
          </View>
        );
      })}
    </Rows>
  );
};

const FEATURES = (c) => [
  { icon: CalendarDays, bg: c.brandBg, bd: c.brandLine, fg: c.accentSoft, title: 'Weekly timetable', text: 'Build your setup once; every class is generated.' },
  { icon: CheckCircle2, bg: c.okBg, bd: c.okLine, fg: c.okIcon, title: 'Honest attendance', text: 'One tap per class. Holidays never count against you.' },
  { icon: CalendarClock, bg: c.warnBg, bd: c.warnLine, fg: c.warnIcon, title: 'Skip planner', text: 'See how many classes you can miss and stay on target.' },
  { icon: CalendarRange, bg: c.infoBg, bd: c.infoLine, fg: c.infoIcon, title: 'Academic calendar', text: 'Exams, quizzes and holidays beside your classes.' },
  { icon: Users, bg: c.violetBg, bd: c.violetLine, fg: c.violetIcon, title: 'Share with classmates', text: 'Publish your setup so others can copy and edit it.' },
  { icon: Megaphone, bg: c.badBg, bd: c.badLine, fg: c.badIcon, title: 'Official schedule', text: 'Join your CR’s timetable and changes reach you.' },
];

const STEPS = [
  ['Set up your week', 'Add subjects and classes, or join your CR’s timetable.'],
  ['Mark as you go', 'One tap per class; holidays are handled.'],
  ['Plan with confidence', 'Know exactly how many classes you can miss.'],
];

const CR_POINTS = ['Publish the timetable once', 'Changes reach students automatically', 'Undo or redo from history'];

const FAQS = [
  { q: 'Do I need my CR to use it?', a: 'No. Build your own timetable and track attendance alone. If your CR publishes a schedule, join it to stay in sync.' },
  { q: 'How does the skip planner work?', a: 'It counts classes still on your calendar, minus holidays and cancellations, and shows where you’d finish for any number you skip.' },
  { q: 'What about holidays and cancelled classes?', a: 'They sit on the calendar and affected classes are handled for you, so they don’t count against attendance.' },
  { q: 'Can I share my timetable?', a: 'Yes. Publish your setup and classmates in your college can take their own copy and edit it.' },
  { q: 'How does someone become a CR?', a: 'They request the role with their college, branch and section. A college admin approves it first.' },
];

export default function Landing() {
  const { colors } = useThemeTokens();
  const demo = useDemo();

  return (
    <View style={{ gap: 32 }}>
      <LandingHero />

      <Section label="Live preview" title="Your home screen" sub="Sample data. Mark a class, flip to tomorrow, drag the skip slider.">
        <DashboardView vm={demo.vm} remaining={demo.remaining} note="" onMark={demo.mark} onReadAll={demo.readAll} onLoadDay={demo.loadDay} />
      </Section>

      <Section label="Features" title="Built around how college works">
        <Rows>
          {FEATURES(colors).map(({ icon: Icon, bg, bd, fg, title, text }) => (
            <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: bd, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={19} color={fg} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{title}</Text>
                <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1 }}>{text}</Text>
              </View>
            </View>
          ))}
        </Rows>
      </Section>

      <Section label="How it works" title="Up and running in minutes">
        <Rows>
          {STEPS.map(([t, d], i) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
              <View style={{ width: 34, height: 34, borderRadius: 12, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.brandBg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.brandFg }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{t}</Text>
                <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1 }}>{d}</Text>
              </View>
            </View>
          ))}
        </Rows>
      </Section>

      <View style={{ borderRadius: 22, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.brandBg, padding: 18, gap: 14 }}>
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.brandFg }}>For class representatives</Text>
          <Text style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.4, lineHeight: 25, color: colors.ink }}>
            Publish once. Your class stays in sync.
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.body }}>
            CR Studio manages subjects, weekly classes, exams and cancellations, with undo for every change.
          </Text>
        </View>
        <View style={{ gap: 8 }}>
          {CR_POINTS.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={17} color={colors.okIcon} />
              <Text style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '500', color: colors.ink }}>{t}</Text>
            </View>
          ))}
        </View>
        <CtaLink primary to={ROUTES.register} icon={ArrowRight}>Create an account</CtaLink>
      </View>

      <Section label="FAQ" title="Questions, answered">
        <Faq faqs={FAQS} />
      </Section>

      <Card style={{ padding: 18, gap: 4 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: colors.ink }}>Start the semester organised</Text>
        <Text style={{ fontSize: 14, color: colors.muted }}>Set up your week in a few minutes.</Text>
        <View style={{ gap: 8, marginTop: 12 }}>
          <CtaLink primary to={ROUTES.register} icon={ArrowRight}>Get started</CtaLink>
          <CtaLink to={ROUTES.login}>Log in</CtaLink>
        </View>
      </Card>
    </View>
  );
}
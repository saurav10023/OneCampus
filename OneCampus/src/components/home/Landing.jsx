import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowRight, CalendarClock, CalendarDays, CalendarRange, CheckCircle2, ChevronDown, Megaphone, Users } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { ROUTES } from './Shared';
import { useDemo } from './useHomeData';
import DashboardView from './DashboardView';
import LandingHero from './LandingHero';
import { useThemeTokens } from '@/styles/darkTheme';

const Eyebrow = ({ children }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 5 }}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.accentSoft }}>{children}</Text>
    </View>
  );
};

const Faq = ({ faqs }) => {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(0);

  return (
    <View style={{ gap: 8 }}>
      {faqs.map((f, i) => {
        const on = open === i;
        return (
          <View
            key={f.q}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {on && <View style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, backgroundColor: colors.accent }} />}
            <Pressable
              onPress={() => setOpen(on ? -1 : i)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}
            >
              <Text style={{ flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.ink }}>{f.q}</Text>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? colors.brandBg : colors.inset,
                }}
              >
                <ChevronDown size={16} color={on ? colors.accentSoft : colors.muted} style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }} />
              </View>
            </Pressable>
            {on && (
              <Text style={{ paddingHorizontal: 16, paddingBottom: 16, fontSize: 14, lineHeight: 20, color: colors.body }}>
                {f.a}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
};

export default function Landing() {
  const { colors } = useThemeTokens();
  const demo = useDemo();

  const features = [
    { icon: CalendarDays, bg: colors.brandBg, fg: colors.accentSoft, title: 'Weekly timetable', text: 'Build your setup once. Every class for the semester is generated for you.' },
    { icon: CheckCircle2, bg: colors.okBg, fg: colors.okIcon, title: 'Honest attendance', text: 'Mark present, absent or excused in one tap. Holidays and cancellations never count against you.' },
    { icon: CalendarClock, bg: colors.warnBg, fg: colors.warnIcon, title: 'Semester forecast', text: 'See how many of the remaining classes you can skip and still finish above your target.' },
    { icon: CalendarRange, bg: colors.infoBg, fg: colors.infoIcon, title: 'Academic calendar', text: 'Exams, quizzes and holidays sit on the same calendar as your classes.' },
    { icon: Users, bg: colors.violetBg, fg: colors.violetIcon, title: 'Share with classmates', text: 'Publish your setup so others can take their own copy and edit it.' },
    { icon: Megaphone, bg: colors.badBg, fg: colors.badIcon, title: 'Official schedule', text: 'Your CR publishes the timetable. Join it and every change reaches you without retyping.' },
  ];

  const steps = [
    { n: '1', t: 'Set up your week', d: "Add subjects and weekly classes in a few minutes, or join your CR's timetable." },
    { n: '2', t: 'Mark as you go', d: 'One tap per class. Holidays and cancellations are handled automatically.' },
    { n: '3', t: 'Plan with confidence', d: 'The skip planner shows exactly how many classes you can afford to miss.' },
  ];

  const faqs = [
    { q: 'Do I need my CR to use it?', a: 'No. You can build your own timetable and track attendance alone. If your CR publishes an official schedule, you can join it to stay in sync.' },
    { q: 'How does the skip planner predict my attendance?', a: "It counts the classes still on your calendar, with holidays and cancellations removed, and shows where you'd finish for any number you choose to skip." },
    { q: 'What happens on holidays and cancelled classes?', a: "They sit on the calendar and the affected classes are handled for you, so they don't count against your attendance." },
    { q: 'Can I share my timetable with friends?', a: 'Yes. Publish your setup and classmates in your college can take their own copy, which they can then edit.' },
    { q: 'How does someone become a CR?', a: 'They request the role with their college, branch and section. A college admin reviews and approves it before they can publish schedules.' },
  ];

  return (
    <View style={{ gap: 40 }}>
      <LandingHero />

      <View style={{ gap: 12 }}>
        <Eyebrow>Live preview</Eyebrow>
        <Text style={{ fontSize: 21, fontWeight: '700', color: colors.ink }}>Your home screen</Text>
        <Text style={{ fontSize: 12.5, color: colors.muted }}>
          Sample data. Mark a class, flip to tomorrow, then drag the skip slider.
        </Text>
        <DashboardView vm={demo.vm} remaining={demo.remaining} note="" onMark={demo.mark} onReadAll={demo.readAll} onLoadDay={demo.loadDay} />
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Eyebrow>Features</Eyebrow>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink, textAlign: 'center' }}>
            Built around how college actually works
          </Text>
          <Text style={{ fontSize: 14.5, color: colors.muted, textAlign: 'center' }}>
            Changing timetables, holidays, quizzes and attendance rules are handled for you.
          </Text>
        </View>
        <View style={{ gap: 10 }}>
          {features.map(({ icon: Icon, bg, fg, title, text }) => (
            <View key={title} style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 18 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={20} color={fg} />
              </View>
              <Text style={{ fontSize: 15.5, fontWeight: '600', color: colors.ink, marginTop: 12 }}>{title}</Text>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted, marginTop: 4 }}>{text}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Eyebrow>How it works</Eyebrow>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink, textAlign: 'center' }}>
            Up and running in minutes
          </Text>
        </View>
        <View style={{ gap: 10 }}>
          {steps.map((s) => (
            <View
              key={s.n}
              style={{
                flexDirection: 'row',
                gap: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                padding: 16,
              }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandBg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.accentSoft }}>{s.n}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15.5, fontWeight: '600', color: colors.ink }}>{s.t}</Text>
                <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted, marginTop: 3 }}>{s.d}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 18, gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Eyebrow>For class representatives</Eyebrow>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink }}>
            Publish the timetable once. Your whole class stays in sync.
          </Text>
          <Text style={{ fontSize: 14.5, lineHeight: 20, color: colors.muted }}>
            CR Studio manages the official schedule: subjects, weekly classes, exams and cancellations, with undo for every change.
          </Text>
          <Link
            to={ROUTES.register}
            style={{
              marginTop: 8,
              alignSelf: 'flex-start',
              height: 44,
              paddingHorizontal: 18,
              borderRadius: 12,
              backgroundColor: colors.accent,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: '#fff' }}>Create an account</Text>
            <ArrowRight size={16} color="#fff" />
          </Link>
        </View>
        <View style={{ gap: 8 }}>
          {['Publish the class timetable once', 'Changes reach joined students automatically', 'Undo or redo any change from the history'].map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, backgroundColor: colors.inset, padding: 12 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.okBg, alignItems: 'center', justifyContent: 'center' }}>
                <CheckCircle2 size={15} color={colors.okIcon} />
              </View>
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '500', color: colors.ink }}>{t}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Eyebrow>FAQ</Eyebrow>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink }}>Questions, answered</Text>
        </View>
        <Faq faqs={faqs} />
      </View>

      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingVertical: 32, paddingHorizontal: 18, alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink, textAlign: 'center' }}>Start the semester organised</Text>
        <Text style={{ fontSize: 14.5, color: colors.muted, textAlign: 'center' }}>Set up your week in a few minutes.</Text>
        <View style={{ width: '100%', gap: 10, marginTop: 12 }}>
          <Link
            to={ROUTES.register}
            style={{
              height: 44,
              borderRadius: 12,
              backgroundColor: colors.accent,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 14.5, fontWeight: '600', color: '#fff' }}>Get started</Text>
            <ArrowRight size={16} color="#fff" />
          </Link>
          <Link
            to={ROUTES.login}
            style={{
              height: 44,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>Log in</Text>
          </Link>
        </View>
      </View>
    </View>
  );
}

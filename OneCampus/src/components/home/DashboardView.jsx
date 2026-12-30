import React, { useContext, useRef } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { AuthContext } from '@/context/AuthContext';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Card, toIso } from './Shared';
import StudentBriefBar from './StudentBriefBar';
import ScheduleCard from './ScheduleCard';
import AttendanceCard from './AttendanceCard';
import SkipPlanner from './SkipPlanner';
import { WeekCard, EventsCard, OfficialCard } from './CalendarPanels';
import { useThemeTokens } from '@/styles/darkTheme';

export default function DashboardView({
  vm,
  remaining,
  note,
  onMark,
  onBulkMark,
  onReadAll,
  onLoadDay,
  scheduleSectionRef,
  onScheduleLayout,
  markFocusSignal = 0,
  markHighlighted = false,
}) {
  const user = useContext(AuthContext)?.user;
  const isGeneral = !vm?.demo && user?.campusMode === 'general';
  const { colors } = useThemeTokens();
  const { width } = useWindowDimensions();
  const wide = width >= 860;
  const columnsYRef = useRef(0);

  if (!vm) return null;

  const scheduleBlock = (
    <View
      ref={scheduleSectionRef}
      collapsable={false}
      onLayout={(e) => {
        const y = e.nativeEvent.layout.y;
        onScheduleLayout?.(wide ? columnsYRef.current + y : y);
      }}
    >
      {vm.today ? (
        <ErrorBoundary compact showHome={false} title="Couldn't display schedule">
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
            focusSignal={markFocusSignal}
            highlighted={markHighlighted}
          />
        </ErrorBoundary>
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 13.5, color: colors.muted }}>Today&apos;s classes could not be loaded.</Text>
        </Card>
      )}
    </View>
  );

  const briefBlock = (
    <ErrorBoundary compact showHome={false} title="Couldn't display brief">
      <StudentBriefBar vm={vm} note={note} onBulkMark={onBulkMark} onReadAll={onReadAll} />
    </ErrorBoundary>
  );

  const plannerBlock = (
    <ErrorBoundary compact showHome={false} title="Couldn't display skip planner">
      <SkipPlanner att={vm.att} target={vm.target} remaining={remaining} defaultOpen={!!vm.demo} />
    </ErrorBoundary>
  );

  const attendanceBlock = (
    <ErrorBoundary compact showHome={false} title="Couldn't display attendance">
      <AttendanceCard att={vm.att} target={vm.target} demo={vm.demo} />
    </ErrorBoundary>
  );

  const officialBlock = !isGeneral ? (
    <ErrorBoundary compact showHome={false} title="Couldn't display official updates">
      <OfficialCard official={vm.official} onReadAll={onReadAll} demo={vm.demo} />
    </ErrorBoundary>
  ) : null;

  const eventsBlock = (
    <ErrorBoundary compact showHome={false} title="Couldn't display upcoming events">
      <EventsCard events={vm.events || []} today={vm.today?.date || toIso(new Date())} demo={vm.demo} />
    </ErrorBoundary>
  );

  const weekBlock =
    vm.week?.length > 0 ? (
      <ErrorBoundary compact showHome={false} title="Couldn't display week overview">
        <WeekCard week={vm.week} demo={vm.demo} />
      </ErrorBoundary>
    ) : null;

  if (wide) {
    return (
      <View style={{ gap: 14 }}>
        {briefBlock}
        <View
          onLayout={(e) => {
            columnsYRef.current = e.nativeEvent.layout.y;
          }}
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}
        >
          <View style={{ flex: 1.15, minWidth: 0, gap: 14 }}>
            {scheduleBlock}
            {eventsBlock}
            {weekBlock}
          </View>
          <View style={{ flex: 0.95, minWidth: 0, gap: 14 }}>
            {attendanceBlock}
            {plannerBlock}
            {officialBlock}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {briefBlock}
      {scheduleBlock}
      {plannerBlock}
      {attendanceBlock}
      {officialBlock}
      {eventsBlock}
      {weekBlock}
    </View>
  );
}

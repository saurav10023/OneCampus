import React from 'react';
import { Text, View } from 'react-native';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Card, toIso } from './Shared';
import StudentBriefBar from './StudentBriefBar';
import ScheduleCard from './ScheduleCard';
import AttendanceCard from './AttendanceCard';
import SkipPlanner from './SkipPlanner';
import { WeekCard, EventsCard, OfficialCard } from './CalendarPanels';
import { useThemeTokens } from '@/styles/darkTheme';

export default function DashboardView({ vm, remaining, note, onMark, onBulkMark, onReadAll, onLoadDay }) {
  const { colors } = useThemeTokens();
  if (!vm) return null;
  return (
    <View style={{ gap: 12 }}>
      <ErrorBoundary compact showHome={false} title="Couldn't display brief">
        <StudentBriefBar vm={vm} note={note} onBulkMark={onBulkMark} onReadAll={onReadAll} />
      </ErrorBoundary>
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
          />
        </ErrorBoundary>
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 13.5, color: colors.muted }}>Today's classes could not be loaded.</Text>
        </Card>
      )}
      <ErrorBoundary compact showHome={false} title="Couldn't display skip planner">
        <SkipPlanner att={vm.att} target={vm.target} remaining={remaining} defaultOpen={!!vm.demo} />
      </ErrorBoundary>
      <ErrorBoundary compact showHome={false} title="Couldn't display attendance">
        <AttendanceCard att={vm.att} target={vm.target} demo={vm.demo} />
      </ErrorBoundary>
      <ErrorBoundary compact showHome={false} title="Couldn't display official updates">
        <OfficialCard official={vm.official} onReadAll={onReadAll} demo={vm.demo} />
      </ErrorBoundary>
      <ErrorBoundary compact showHome={false} title="Couldn't display upcoming events">
        <EventsCard events={vm.events || []} today={vm.today?.date || toIso(new Date())} demo={vm.demo} />
      </ErrorBoundary>
      {vm.week?.length > 0 && (
        <ErrorBoundary compact showHome={false} title="Couldn't display week overview">
          <WeekCard week={vm.week} demo={vm.demo} />
        </ErrorBoundary>
      )}
    </View>
  );
}

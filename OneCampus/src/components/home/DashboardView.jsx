import React from 'react';
import { Text, View } from 'react-native';
import { Card, toIso } from './Shared';
import StudentBriefBar from './StudentBriefBar';
import ScheduleCard from './ScheduleCard';
import AttendanceCard from './AttendanceCard';
import SkipPlanner from './SkipPlanner';
import { WeekCard, EventsCard, OfficialCard } from './CalendarPanels';
import { useThemeTokens } from '@/styles/darkTheme';

export default function DashboardView({ vm, remaining, note, onMark, onBulkMark, onReadAll, onLoadDay }) {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 12 }}>
      <StudentBriefBar vm={vm} note={note} onBulkMark={onBulkMark} onReadAll={onReadAll} />
      {vm.today ? (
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
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 13.5, color: colors.muted }}>Today's classes could not be loaded.</Text>
        </Card>
      )}
      <SkipPlanner att={vm.att} target={vm.target} remaining={remaining} defaultOpen={!!vm.demo} />
      <AttendanceCard att={vm.att} target={vm.target} demo={vm.demo} />
      <OfficialCard official={vm.official} onReadAll={onReadAll} demo={vm.demo} />
      <EventsCard events={vm.events || []} today={vm.today?.date || toIso(new Date())} demo={vm.demo} />
      {vm.week?.length > 0 && <WeekCard week={vm.week} demo={vm.demo} />}
    </View>
  );
}

/* eslint-env jest */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/styles/darkTheme';
import StudentBriefBar from '../src/components/home/StudentBriefBar';

test('StudentBriefBar renders critical subjects, quizzes, exams, holidays, and CR updates without view config errors', async () => {
  const vm = {
    demo: false,
    target: 75,
    today: {
      date: '2026-12-13',
      events: [],
      nextClass: {
        id: 'occ-1',
        subjectId: 'os',
        name: 'Operating Systems',
        code: 'OS',
        start: '10:00',
        end: '11:00',
        room: 'LH-201',
        type: 'lecture',
        status: 'pending',
      },
      classes: [
        {
          id: 'occ-0',
          subjectId: 'dbms',
          name: 'Database Systems',
          code: 'DBMS',
          start: '08:00',
          end: '09:00',
          status: 'pending',
        },
        {
          id: 'occ-1',
          subjectId: 'os',
          name: 'Operating Systems',
          code: 'OS',
          start: '10:00',
          end: '11:00',
          room: 'LH-201',
          type: 'lecture',
          status: 'pending',
        },
      ],
    },
    att: {
      att: 12,
      held: 20,
      pct: 60,
      subjects: [
        { id: 'os', name: 'Operating Systems', code: 'OS', att: 5, held: 10, pct: 50, target: 75 },
        { id: 'dbms', name: 'Database Systems', code: 'DBMS', att: 7, held: 10, pct: 70, target: 75 },
      ],
    },
    events: [
      { id: 'q1', title: 'Quiz 1, OS', type: 'quiz', startDate: '2026-12-15', endDate: '2026-12-15', confirmed: true },
      { id: 'e1', title: 'End-sem Exam', type: 'exam', startDate: '2026-12-20', endDate: '2026-12-24', affectsClasses: true, confirmed: true },
      { id: 'h1', title: 'Winter Break', type: 'holiday', startDate: '2026-12-25', endDate: '2026-12-28', affectsClasses: true, confirmed: true },
    ],
    official: {
      joined: true,
      updates: [{ id: 'u1', summary: 'Quiz added', status: 'pending' }],
      unread: 1,
    },
  };

  let tree;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <StudentBriefBar vm={vm} note="" onReadAll={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });

  const text = JSON.stringify(tree.toJSON());
  expect(text).toContain('Critical');
  expect(text).toContain('Quiz');
  expect(text).toContain('Exam');
  expect(text).toContain('Holiday');
  expect(text).toContain('CR');
  expect(text).not.toContain('Official schedule ready to connect');

  await ReactTestRenderer.act(() => {
    tree.unmount();
  });
});

test('StudentBriefBar shows official schedule reminder with Connect button when not joined and matching schedule exists', async () => {
  const vm = {
    demo: false,
    target: 75,
    setup: { _id: 's1', officialScheduleId: null },
    today: { date: '2026-12-13', events: [], classes: [] },
    att: { att: 8, held: 10, pct: 80, subjects: [] },
    events: [],
    official: {
      joined: false,
      joinable: {
        id: 'off-1',
        academicYear: '2026-27',
        semesterLabel: 'Sem 5',
        branch: 'CSE',
        section: 'A',
        subjectCount: 6,
      },
      updates: [],
      unread: 0,
    },
  };

  let tree;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <StudentBriefBar vm={vm} note="" onReadAll={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });

  const text = JSON.stringify(tree.toJSON());
  expect(text).toContain('Connect CR');
  expect(text).toContain('Official schedule ready to connect');
  expect(text).toContain('Sem 5, 2026-27');
  expect(text).toContain('Connect');

  await ReactTestRenderer.act(() => {
    tree.unmount();
  });
});

test('StudentBriefBar surfaces 7-day unmarked backlog and 1-tap batch mark buttons in modal', async () => {
  const onBulkMark = jest.fn().mockResolvedValue(undefined);
  const vm = {
    demo: false,
    target: 75,
    today: {
      date: '2026-12-13',
      events: [],
      classes: [
        {
          id: 'occ-t1',
          subjectId: 'os',
          name: 'Operating Systems',
          code: 'OS',
          start: '00:01',
          end: '00:15',
          status: 'pending',
        },
      ],
    },
    backlog: [
      {
        date: '2026-12-12',
        classes: [
          { id: 'occ-b1', subjectId: 'os', name: 'Operating Systems', code: 'OS', status: 'pending' },
          { id: 'occ-b2', subjectId: 'dbms', name: 'Database Systems', code: 'DBMS', status: 'pending' },
        ],
      },
    ],
    att: { att: 8, held: 10, pct: 80, subjects: [] },
    events: [],
    official: { joined: true, updates: [], unread: 0 },
  };

  let tree;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <StudentBriefBar vm={vm} note="" onBulkMark={onBulkMark} onReadAll={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });

  const collapsedText = JSON.stringify(tree.toJSON());
  expect(collapsedText).toContain('Unmarked');
  expect(collapsedText).toContain('7d');

  const trigger = tree.root.findAll(
    (node) => typeof node.props?.onPress === 'function' && String(node.props?.accessibilityLabel || '').startsWith('Student brief.')
  )[0];
  await ReactTestRenderer.act(() => {
    trigger.props.onPress();
  });

  const openText = JSON.stringify(tree.toJSON());
  expect(openText).toContain('All Present');
  expect(openText).toContain('All Absent');
  expect(openText).toContain('unmarked classes in the last 7 days');
  expect(openText).toContain('Review & mark on Calendar');

  const presentBtn = tree.root.findAll(
    (node) =>
      typeof node.props?.onPress === 'function' &&
      String(node.props?.accessibilityLabel || '').includes('pending classes today as present')
  )[0];
  await ReactTestRenderer.act(async () => {
    await presentBtn.props.onPress();
  });
  expect(onBulkMark).toHaveBeenCalledWith('present');

  await ReactTestRenderer.act(() => {
    tree.unmount();
  });
});

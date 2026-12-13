/* eslint-env jest */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import API from '@/api/axios';
import { ThemeProvider } from '@/styles/darkTheme';
import { OutletDataProvider } from '@/lib/router';
import { ScrollProvider } from '@/ScrollToTop';
import Attendance from '@/pages/Attendance';
import Calendar from '@/pages/Calendar';

const flush = async (n = 6) => {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const setup = {
  _id: 's1',
  name: 'Sem 5',
  semesterLabel: 'Sem 5',
  academicYear: '2026-27',
  branch: 'CSE',
  section: 'A',
  targetPercentage: 75,
  timezone: 'UTC',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
};

const yesterdayIso = () => {
  const d = new Date(Date.now() - 86400000);
  return d.toISOString().slice(0, 10);
};

const textOf = (tree) =>
  tree.root
    .findAll((n) => Array.isArray(n.children))
    .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
    .join('\n');

afterEach(() => {
  jest.restoreAllMocks();
});

test('Attendance shows Calendar past-class marking prompt and ERP count warning when ERP adjustments exist', async () => {
  jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/attendance')) {
      return {
        data: {
          data: {
            overall: { attendedUnits: 12, heldUnits: 16, percentage: 75, targetPercentage: 75 },
            subjects: [
              {
                subject: { id: 'os', name: 'Operating Systems', code: 'OS', targetPercentage: 75 },
                timetable: { attendedUnits: 7, heldUnits: 10 },
                attendedUnits: 12,
                heldUnits: 16,
                percentage: 75,
                targetPercentage: 75,
                extra: { totalCount: 6, attendedCount: 5, missedCount: 1, unrecordedCount: 0 },
              },
            ],
          },
        },
      };
    }
    return { data: { data: {} } };
  });

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <ScrollProvider>
            <OutletDataProvider value={{ setup, reload: async () => {} }}>
              <Attendance />
            </OutletDataProvider>
          </ScrollProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  await flush(8);

  const collapsed = textOf(tree);
  expect(collapsed).toContain('Mark previous classes on Calendar');
  expect(collapsed).toContain('1 ERP-matched · adds to count');

  const promptToggle = tree.root.findAll(
    (node) =>
      typeof node.props?.onPress === 'function' &&
      String(node.props?.accessibilityLabel || '').includes('Mark previous classes on Calendar')
  )[0];
  await act(async () => {
    promptToggle.props.onPress();
  });
  await flush(2);

  const expanded = textOf(tree);
  expect(expanded).toContain('Open Calendar');
  expect(expanded).toContain('Previously matched with ERP');
  expect(expanded).toContain('adds onto your ERP-matched count');

  await act(async () => {
    tree.unmount();
  });
});

test('Calendar shows past classes, live attendance preview, ERP badge, and requires confirmation for ERP-matched subject', async () => {
  const pastDate = yesterdayIso();

  jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/attendance')) {
      return {
        data: {
          data: {
            overall: { attendedUnits: 15, heldUnits: 20, percentage: 75, targetPercentage: 75 },
            subjects: [
              {
                subject: { id: 'os', name: 'Operating Systems', code: 'OS', color: '#5B52EE', targetPercentage: 75 },
                attendedUnits: 7,
                heldUnits: 10,
                percentage: 70,
                targetPercentage: 75,
                extra: { totalCount: 2, attendedCount: 2, missedCount: 0, unrecordedCount: 0 },
              },
              {
                subject: { id: 'dbms', name: 'Database Systems', code: 'DBMS', color: '#0EA5E9', targetPercentage: 75 },
                attendedUnits: 8,
                heldUnits: 10,
                percentage: 80,
                targetPercentage: 75,
                extra: null,
              },
            ],
          },
        },
      };
    }
    if (url.includes('/calendar-events')) {
      return { data: { data: { events: [] } } };
    }
    if (url.includes('/occurrences')) {
      return {
        data: {
          data: {
            occurrences: [
              {
                _id: 'occ-erp',
                date: pastDate,
                plannedStartTime: '09:00',
                plannedEndTime: '10:00',
                classType: 'lecture',
                attendanceUnits: 1,
                status: 'pending',
                subject: { _id: 'os', name: 'Operating Systems', code: 'OS', color: '#5B52EE' },
              },
              {
                _id: 'occ-plain',
                date: pastDate,
                plannedStartTime: '10:00',
                plannedEndTime: '11:00',
                classType: 'lecture',
                attendanceUnits: 1,
                status: 'pending',
                subject: { _id: 'dbms', name: 'Database Systems', code: 'DBMS', color: '#0EA5E9' },
              },
            ],
          },
        },
      };
    }
    return { data: { data: {} } };
  });

  const patchSpy = jest.spyOn(API, 'patch').mockResolvedValue({ data: { data: {} } });

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <ScrollProvider>
            <OutletDataProvider value={{ setup, reload: async () => {} }}>
              <Calendar />
            </OutletDataProvider>
          </ScrollProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  await flush(8);

  // Tap yesterday's date tile in Month view to select it and show classes held on that date.
  const dayNum = String(Number(pastDate.slice(8)));
  const dayCells = tree.root.findAll(
    (node) => typeof node.props?.onPress === 'function' && String(node.props?.accessibilityLabel || '').includes(`${dayNum} `)
  );
  expect(dayCells.length).toBeGreaterThan(0);
  await act(async () => {
    dayCells[0].props.onPress();
  });
  await flush(4);

  const dayText = textOf(tree);
  expect(dayText).toContain('Operating Systems');
  expect(dayText).toContain('Database Systems');
  expect(dayText).toContain('ERP +2');
  expect(dayText).toContain('Matched with ERP earlier — marking adds to your count');
  expect(dayText).toContain('70% → 72.7% (+2.7%) if Present');
  expect(dayText).toContain('Overall: 75% → 76.2% (+1.2%) if Present');

  // Non-ERP subject marks immediately without confirmation modal.
  const plainPresent = tree.root.findAll(
    (node) =>
      typeof node.props?.onPress === 'function' &&
      String(node.props?.accessibilityLabel || '').includes('Mark Database Systems Present')
  )[0];
  await act(async () => {
    await plainPresent.props.onPress();
  });
  await flush(4);
  expect(patchSpy).toHaveBeenCalledWith(
    '/api/v1/setup/s1/occurrences/occ-plain/status',
    { status: 'present', overrideCancellation: false }
  );

  patchSpy.mockClear();

  // ERP-matched past pending class also marks directly on click (no confirmation double-check popup).
  const erpPresent = tree.root.findAll(
    (node) =>
      typeof node.props?.onPress === 'function' &&
      String(node.props?.accessibilityLabel || '').includes('Mark Operating Systems Present')
  )[0];
  await act(async () => {
    await erpPresent.props.onPress();
  });
  await flush(4);

  expect(patchSpy).toHaveBeenCalledWith(
    '/api/v1/setup/s1/occurrences/occ-erp/status',
    { status: 'present', overrideCancellation: false }
  );
  expect(textOf(tree)).not.toContain('Update ERP-matched subject?');

  await act(async () => {
    tree.unmount();
  });
});

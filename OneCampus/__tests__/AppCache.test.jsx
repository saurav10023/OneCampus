/* eslint-env jest */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import API, { clearSession } from '@/api/axios';
import {
  attendanceApi,
  getCachedActiveSetup,
  getCachedSetupOverview,
  occurrencesApi,
  resolveActiveSetup,
} from '@/api/endpoints';
import { clearAppCache, setCacheScope } from '@/lib/appCache';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import ActiveSetupRoute from '@/components/ActiveSetupRoute';
import { OfficialCard } from '@/components/home/CalendarPanels';
import { ThemeProvider } from '@/styles/darkTheme';
import { ScrollProvider } from '@/ScrollToTop';
import { useOutletContext } from '@/lib/router';

const flush = async (n = 6) => {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

afterEach(() => {
  clearSession();
  clearAppCache();
  jest.restoreAllMocks();
});

test('Cache strictly isolates user scopes and clears cleanly on clearSession', async () => {
  setCacheScope('user-A');
  jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/setup/active')) {
      return { data: { data: { setup: { _id: 'setup-A', name: 'Sem A' } } } };
    }
    if (url.includes('/attendance')) {
      return { data: { data: { overall: { heldUnits: 5, attendedUnits: 5, percentage: 100 }, subjects: [] } } };
    }
    return { data: { data: {} } };
  });

  await resolveActiveSetup();
  await attendanceApi.overview('setup-A', false);
  expect(getCachedActiveSetup()?.setup?._id).toBe('setup-A');
  expect(getCachedSetupOverview('setup-A', false)?.overall?.heldUnits).toBe(5);

  clearSession();
  setCacheScope('user-B');
  expect(getCachedActiveSetup()).toBeNull();
  expect(getCachedSetupOverview('setup-A', false)).toBeNull();
});

test('ActiveSetupRoute renders immediately from cache without showing spinner and validates in background', async () => {
  setCacheScope('user-A');
  jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/setup/active')) {
      return { data: { data: { setup: { _id: 'setup-1', name: 'Sem 5', targetPercentage: 75 } } } };
    }
    return { data: { data: {} } };
  });

  await resolveActiveSetup();

  const Child = () => {
    const { setup } = useOutletContext();
    return <Text>{`Active:${setup.name}`}</Text>;
  };

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <ScrollProvider>
            <NavigationContainer>
              <ActiveSetupRoute>
                <Child />
              </ActiveSetupRoute>
            </NavigationContainer>
          </ScrollProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });

  // Immediately visible synchronously before awaiting async flush
  expect(JSON.stringify(tree.toJSON())).toContain('Active:Sem 5');
  expect(JSON.stringify(tree.toJSON())).not.toContain('Opening semester');

  await act(async () => {
    tree.unmount();
  });
});

test('useRemainingClasses deduplicates concurrent scans and invalidates on occurrence mark mutation', async () => {
  setCacheScope('user-A');
  const futureDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const setup = {
    _id: 's-rem',
    startDate: '2026-01-01',
    endDate: futureDate,
    timezone: 'UTC',
  };

  const getSpy = jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.includes('/occurrences')) {
      return {
        data: {
          data: {
            occurrences: [
              { _id: 'o1', status: 'pending', attendanceUnits: 1, subject: { _id: 'sub1' } },
              { _id: 'o2', status: 'pending', attendanceUnits: 2, subject: { _id: 'sub1' } },
            ],
          },
        },
      };
    }
    return { data: { data: {} } };
  });
  jest.spyOn(API, 'patch').mockResolvedValue({ data: { data: {} } });

  const Probe = () => {
    const rem = useRemainingClasses(setup);
    return <Text>{`${rem.status}:${rem.total}`}</Text>;
  };

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <>
        <Probe />
        <Probe />
      </>
    );
  });
  await flush(6);

  expect(JSON.stringify(tree.toJSON())).toContain('ready:3');
  // Concurrent identical scans share a single in-flight request
  expect(getSpy).toHaveBeenCalledTimes(1);

  // Marking an occurrence invalidates remaining cache so fresh fetches work after mutation
  await occurrencesApi.mark('s-rem', 'o1', 'present');
  getSpy.mockClear();

  let tree2;
  await act(async () => {
    tree2 = ReactTestRenderer.create(<Probe />);
  });
  await flush(6);
  expect(getSpy).toHaveBeenCalledTimes(1);

  await act(async () => {
    tree.unmount();
    tree2.unmount();
  });
});

test('OfficialCard renders unread updates and joinable timetable cleanly', async () => {
  const onReadAll = jest.fn();
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <OfficialCard
            demo={false}
            onReadAll={onReadAll}
            official={{
              joined: true,
              unread: 2,
              updates: [
                { id: 'u1', summary: 'CS101 shifted to Room 302 with extra lab session.', status: 'pending' },
              ],
            }}
          />
          <OfficialCard
            demo={false}
            official={{
              joined: false,
              joinable: { semesterLabel: 'Sem 5', academicYear: '2026-27', branch: 'CSE', section: 'A' },
              updates: [],
            }}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });

  const json = JSON.stringify(tree.toJSON());
  expect(json).toContain('Official updates');
  expect(json).toContain('2 new');
  expect(json).toContain('Mark all read');
  expect(json).toContain('Needs you');
  expect(json).toContain('Sem 5, 2026-27 · CSE Sec A');
  expect(json).toContain('Preview and join');

  await act(async () => {
    tree.unmount();
  });
});

test('useLive prefers /home bundle and falls back cleanly to parallel fetch without waterfall on 404', async () => {
  setCacheScope('user-A');
  const { homeApi } = require('@/api/home');
  const { useLive } = require('@/components/home/useHomeData');

  // 1) With /home bundle endpoint available:
  const getSpy = jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/setup/active')) {
      return { data: { data: { setup: { _id: 's-b', name: 'Sem B', officialScheduleId: 'off1', targetPercentage: 75 } } } };
    }
    if (url.endsWith('/setup/s-b/home')) {
      return {
        data: {
          data: {
            setup: { _id: 's-b', name: 'Sem B', officialScheduleId: 'off1', targetPercentage: 75 },
            today: { date: '2026-12-14', classes: [] },
            week: { days: [] },
            attendance: { heldUnits: 4, attendedUnits: 3, percentage: 75, subjects: [] },
            events: [],
            official: { joined: true },
            roles: [],
            backlog: [],
            updates: [{ id: 'upd-1', summary: 'Quiz scheduled', status: 'pending' }],
            joinable: [],
          },
        },
      };
    }
    return { data: { data: {} } };
  });

  const bundled = await homeApi.bundle('s-b');
  expect(bundled?.updates?.[0]?.id).toBe('upd-1');

  // 2) On 404 (older server without /home), remembers unsupported base and runs parallel fallback cleanly
  getSpy.mockImplementation(async (url) => {
    if (url.endsWith('/setup/s-b2/home')) {
      const err = new Error('Not found');
      err.response = { status: 404 };
      throw err;
    }
    if (url.endsWith('/setup/active')) {
      return { data: { data: { setup: { _id: 's-b2', name: 'Sem Fallback', officialScheduleId: 'off1', targetPercentage: 75 } } } };
    }
    if (url.includes('/occurrences/today')) return { data: { data: { date: '2026-12-14', classes: [] } } };
    if (url.includes('/occurrences/week')) return { data: { data: { days: [] } } };
    if (url.includes('/attendance')) return { data: { data: { heldUnits: 2, attendedUnits: 2, percentage: 100, subjects: [] } } };
    if (url.includes('/calendar-events')) return { data: { data: { events: [] } } };
    if (url.endsWith('/official')) return { data: { data: { joined: true } } };
    if (url.endsWith('/official/updates')) return { data: { data: { updates: [{ id: 'fb-1', summary: 'Holiday' }] } } };
    if (url.includes('/schedule-roles')) return { data: { data: { roles: [] } } };
    if (url.includes('/occurrences')) return { data: { data: { occurrences: [] } } };
    return { data: { data: {} } };
  });

  let latestVm = null;
  const Probe = () => {
    const { vm } = useLive(true);
    latestVm = vm;
    return <Text>{vm ? vm.setup.name : 'loading'}</Text>;
  };

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(<Probe />);
  });
  await flush(8);

  expect(latestVm?.setup?.name).toBe('Sem Fallback');
  expect(latestVm?.official?.updates?.[0]?.id).toBe('fb-1');
  // Second call to homeApi.bundle skips 404 round-trip cleanly on the same host
  const callCountBefore = getSpy.mock.calls.length;
  expect(await homeApi.bundle('s-b2')).toBeNull();
  expect(getSpy.mock.calls.length).toBe(callCountBefore);

  await act(async () => {
    tree.unmount();
  });
});

test('useRemainingClasses reuses subject projection.upcomingUnits without /occurrences range calls', async () => {
  setCacheScope('user-A');
  const rangeSpy = jest.spyOn(occurrencesApi, 'range').mockResolvedValue({ occurrences: [] });
  const setup = {
    _id: 's-proj',
    startDate: '2026-08-01',
    endDate: '2026-12-30',
    timezone: 'Asia/Kolkata',
  };

  let latest;
  const Probe = ({ subjects }) => {
    latest = useRemainingClasses(setup, { subjects, enabled: true });
    return <Text>{`${latest.status}:${latest.total}`}</Text>;
  };

  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <Probe
        subjects={[
          { id: 'sub1', left: 9 },
          { id: 'sub2', projection: { upcomingUnits: 6 } },
        ]}
      />
    );
  });
  await flush(4);

  expect(latest).toEqual({
    status: 'ready',
    bySubject: { sub1: 9, sub2: 6 },
    total: 15,
    message: '',
  });
  expect(rangeSpy).not.toHaveBeenCalled();

  await act(async () => {
    tree.unmount();
  });
});

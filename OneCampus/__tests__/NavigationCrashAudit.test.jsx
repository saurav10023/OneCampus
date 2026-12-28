/* eslint-env jest */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API, { clearSession } from '@/api/axios';
import { setCacheScope, setCached } from '@/lib/appCache';
import { navigationRef } from '@/lib/router';
import App from '../App';

jest.mock('@/components/AppLaunchLoader', () => () => null);

const flush = async (n = 8) => {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const pressLink = async (root, to) => {
  const matches = root.findAll((n) => n.props?.to === to);
  if (!matches.length) throw new Error(`No Link found for ${to}`);
  const target = matches[matches.length - 1];
  const inner = target.findAll((n) => n !== target && typeof n.props?.onPress === 'function');
  const pressable = inner.length
    ? inner[0]
    : typeof target.props?.onPress === 'function'
      ? target
      : null;
  await act(async () => {
    pressable.props.onPress({ preventDefault: () => {} });
  });
};

const setupFullApiMock = ({ noSetup = false, bundle = null, malformedToday = false } = {}) => {
  jest.spyOn(API, 'post').mockImplementation(async (url) => {
    if (url.endsWith('/users/login')) {
      return {
        data: {
          data: {
            user: {
              _id: 'u1',
              username: 'saurav',
              fullName: 'Saurav',
              role: 'admin',
              college: 'BIT Mesra, Ranchi',
              branch: 'CSE',
              section: 'A',
              activeSetupId: noSetup ? null : 'cur1',
            },
            accessToken: 'tok123',
          },
        },
      };
    }
    return { data: { data: {} } };
  });

  jest.spyOn(API, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/users/me')) {
      return {
        data: {
          data: {
            _id: 'u1',
            username: 'saurav',
            fullName: 'Saurav',
            role: 'admin',
            college: 'BIT Mesra, Ranchi',
            branch: 'CSE',
            section: 'A',
            activeSetupId: noSetup ? null : 'cur1',
          },
        },
      };
    }
    if (url.endsWith('/setup/active')) {
      if (noSetup) {
        const err = new Error('Not found');
        err.response = { status: 404, data: { message: 'No active setup' } };
        throw err;
      }
      return {
        data: {
          data: {
            setup: {
              _id: 'cur1',
              name: 'Sem 6',
              status: 'active',
              branch: 'CSE',
              section: 'A',
              semesterLabel: 'Sem 6',
              academicYear: '2026-27',
              startDate: '2026-08-01',
              endDate: '2026-12-20',
              targetPercentage: 75,
              timezone: 'Asia/Kolkata',
            },
          },
        },
      };
    }
    if (url.endsWith('/setup')) {
      return {
        data: {
          data: {
            setups: noSetup
              ? []
              : [
                  {
                    _id: 'cur1',
                    name: 'Sem 6',
                    status: 'active',
                    branch: 'CSE',
                    section: 'A',
                    semesterLabel: 'Sem 6',
                    academicYear: '2026-27',
                    startDate: '2026-08-01',
                    endDate: '2026-12-20',
                    targetPercentage: 75,
                  },
                ],
          },
        },
      };
    }
    if (url.endsWith('/setup/cur1')) {
      return {
        data: {
          data: {
            setup: {
              _id: 'cur1',
              name: 'Sem 6',
              status: 'active',
              branch: 'CSE',
              section: 'A',
              semesterLabel: 'Sem 6',
              academicYear: '2026-27',
              startDate: '2026-08-01',
              endDate: '2026-12-20',
              targetPercentage: 75,
              timezone: 'Asia/Kolkata',
            },
          },
        },
      };
    }
    if (url.endsWith('/setup/cur1/home')) {
      if (bundle) return { data: { data: bundle } };
      const err = new Error('Not found');
      err.response = { status: 404 };
      throw err;
    }
    if (url.endsWith('/occurrences/today')) {
      if (malformedToday) return { data: { data: { date: '2026-12-10', isToday: true } } };
      return {
        data: {
          data: {
            date: '2026-12-10',
            isToday: true,
            events: [],
            classes: [
              {
                _id: 'occ1',
                subject: { _id: 'sub1', name: 'Algorithms', code: 'AL101', color: '#5B52EE' },
                plannedStartTime: '09:00',
                plannedEndTime: '09:50',
                status: 'pending',
              },
            ],
          },
        },
      };
    }
    if (url.endsWith('/occurrences/week')) {
      return { data: { data: { days: [] } } };
    }
    if (url.includes('/occurrences')) {
      return { data: { data: { occurrences: [] } } };
    }
    if (url.includes('/attendance')) {
      return { data: { data: { overall: { attendedUnits: 8, heldUnits: 10, percentage: 80 }, subjects: [] } } };
    }
    if (url.includes('/calendar-events')) {
      return { data: { data: { events: [] } } };
    }
    if (url.includes('/official/schedules')) {
      return { data: { data: { schedules: [] } } };
    }
    if (url.includes('/official/updates')) {
      return { data: { data: { updates: [] } } };
    }
    if (url.includes('/official')) {
      return { data: { data: { joined: false } } };
    }
    if (url.includes('/schedule-roles/mine')) {
      return { data: { data: { roles: [{ _id: 'r1', role: 'cr', status: 'active', college: 'BIT Mesra, Ranchi', branch: 'CSE', section: 'A' }] } } };
    }
    if (url.includes('/schedule-roles/requests')) {
      return { data: { data: { requests: [] } } };
    }
    if (url.includes('/official-schedules/os1')) {
      return { data: { data: { schedule: { _id: 'os1', college: 'BIT Mesra, Ranchi', branch: 'CSE', section: 'A', semesterLabel: 'Sem 6', academicYear: '2026-27', status: 'published', mine: true } } } };
    }
    if (url.includes('/official-schedules')) {
      return { data: { data: { schedules: [] } } };
    }
    if (url.includes('/admin/users')) {
      return { data: { data: { users: [], pagination: { total: 0, pages: 1 } } } };
    }
    return { data: { data: {} } };
  });
};

describe('Home & Full App Navigation Crash Audit', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    clearSession();
    await AsyncStorage.clear();
  });

  test('logged-in navigation across all tabs/screens and back to Home via brand link, drawer, footer, and NotFound works cleanly', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...a) => {
      const msg = a.map(String).join(' ');
      if (!msg.includes('not wrapped in act')) errors.push(msg);
    });
    setupFullApiMock();

    await AsyncStorage.setItem('user', JSON.stringify({ _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'admin', activeSetupId: 'cur1' }));
    await AsyncStorage.setItem('accessToken', 'tok123');
    await AsyncStorage.setItem('bitattend.themeMode', 'dark');

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });
    await flush(12);
    expect(navigationRef.getCurrentRoute()?.name).toBe('Home');

    // Navigate Home -> Dashboard (MainTabs)
    await pressLink(tree.root, '/dashboard');
    await flush(8);
    expect(navigationRef.getCurrentRoute()?.name).toBe('Dashboard');

    // Switch through all MainTabs (target tab-bar buttons only)
    for (const tabName of ['Timetable', 'Attendance', 'Calendar', 'Setups']) {
      const tab = tree.root.findAll(
        (n) => n.props?.onPress && n.props?.accessibilityRole === 'tab' && n.props?.accessibilityLabel?.includes?.(tabName)
      );
      const fallbackTab = tab.length
        ? tab
        : tree.root.findAll((n) => n.props?.onPress && n.props?.accessibilityLabel?.includes?.(tabName));
      expect(fallbackTab.length).toBeGreaterThan(0);
      await act(async () => {
        fallbackTab[fallbackTab.length - 1].props.onPress();
      });
      await flush(8);
      expect(navigationRef.getCurrentRoute()?.name).toBe(tabName);
    }

    // Navigate from Setups back to Home via Navbar brand link
    await pressLink(tree.root, '/');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    await flush(8);
    expect(navigationRef.getCurrentRoute()?.name).toBe('Home');

    // Navigate via Drawer to CRStudio -> then back to Home
    const openMenus = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Open menu' && typeof n.props?.onPress === 'function');
    await act(async () => {
      openMenus[0].props.onPress();
    });
    await flush(4);
    const crStudioBtn = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'CR Studio')).length > 0
    );
    await act(async () => {
      crStudioBtn[crStudioBtn.length - 1].props.onPress();
    });
    await flush(8);
    expect(navigationRef.getCurrentRoute()?.name).toBe('CRStudio');

    // Back to Home via brand link
    await pressLink(tree.root, '/');
    await flush(8);
    expect(navigationRef.getCurrentRoute()?.name).toBe('Home');

    // Open Profile -> NotFound -> Back home
    const avatarBtns = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Your account' && typeof n.props?.onPress === 'function');
    await act(async () => {
      avatarBtns[avatarBtns.length - 1].props.onPress();
    });
    await flush(6);
    expect(navigationRef.getCurrentRoute()?.name).toBe('Profile');

    await act(async () => {
      navigationRef.navigate('NotFound');
    });
    await flush(4);
    expect(navigationRef.getCurrentRoute()?.name).toBe('NotFound');

    const backHomeBtn = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Back home')).length > 0
    );
    await act(async () => {
      backHomeBtn[0].props.onPress();
    });
    await flush(8);
    expect(navigationRef.getCurrentRoute()?.name).toBe('Home');

    expect(errors).toEqual([]);
    await act(async () => {
      tree.unmount();
    });
  }, 30000);

  test('Home handles malformed API/cache shapes without crashing', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...a) => {
      const msg = a.map(String).join(' ');
      if (!msg.includes('not wrapped in act')) errors.push(msg);
    });
    setupFullApiMock({
      bundle: {
        setup: { _id: 'cur1', name: 'Sem 6', targetPercentage: 75 },
        today: { date: '2026-12-10' },
        attendance: null,
        events: null,
        official: null,
        week: [],
      },
    });

    await AsyncStorage.setItem('user', JSON.stringify({ _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student', activeSetupId: 'cur1' }));
    await AsyncStorage.setItem('accessToken', 'tok123');
    setCacheScope('u1');
    setCached('home:vm', {
      setup: { _id: 'cur1', name: 'Sem 6', targetPercentage: 75 },
      today: {},
      att: null,
      events: null,
      official: null,
      week: [],
      target: 75,
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });
    await flush(12);

    expect(errors).toEqual([]);
    await act(async () => {
      tree.unmount();
    });
  }, 30000);

  test('ErrorBoundary isolates crashing card without taking down Home or app navigation', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...a) => {
      const msg = a.map(String).join(' ');
      if (!msg.includes('not wrapped in act')) errors.push(msg);
    });
    const ErrorBoundary = require('@/components/ErrorBoundary').default;
    const { ThemeProvider } = require('@/styles/darkTheme');
    let shouldThrow = true;
    const Bomb = () => {
      if (shouldThrow) throw new Error('Simulated card render crash');
      return null;
    };

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <ThemeProvider>
          <ErrorBoundary title="Couldn't display card" showHome={false}>
            <Bomb />
          </ErrorBoundary>
        </ThemeProvider>
      );
    });
    expect(JSON.stringify(tree.toJSON())).toContain("Couldn't display card");
    expect(JSON.stringify(tree.toJSON())).toContain('Simulated card render crash');

    shouldThrow = false;
    const retryBtn = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Try again')).length > 0
    )[0];
    await act(async () => {
      retryBtn.props.onPress();
    });
    expect(tree.toJSON()).toBeNull();
    await act(async () => {
      tree.unmount();
    });
  });

  test('useSearchParams handles malformed % queries and URLSearchParams updater callbacks cleanly', async () => {
    const { RouterSync, useRouterBridge, useSearchParams, navigationRef: navRef } = require('@/lib/router');
    const { NavigationContainer } = require('@react-navigation/native');
    const { createNativeStackNavigator } = require('@react-navigation/native-stack');
    const Stack = createNativeStackNavigator();
    let latestParams = null;
    let latestSetter = null;

    const SetupDetailStub = () => {
      const [params, setParams] = useSearchParams();
      latestParams = params;
      latestSetter = setParams;
      return null;
    };

    const BridgedContainer = () => {
      const { syncFromNav } = useRouterBridge();
      return (
        <NavigationContainer ref={navRef} onReady={syncFromNav} onStateChange={syncFromNav}>
          <Stack.Navigator initialRouteName="SetupDetail">
            <Stack.Screen
              name="SetupDetail"
              component={SetupDetailStub}
              initialParams={{ setupId: 'cur1', __pathname: '/setups/cur1', __search: '?tab=%E0%A4%A' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      );
    };

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <RouterSync>
          <BridgedContainer />
        </RouterSync>
      );
    });
    await flush(4);
    expect(latestParams.get('tab')).toBe('\uFFFD%A');

    await act(async () => {
      latestSetter((prev) => {
        prev.set('tab', 'rules');
        return prev;
      });
    });
    await flush(4);
    expect(latestParams.get('tab')).toBe('rules');
    await act(async () => {
      tree.unmount();
    });
  });
});

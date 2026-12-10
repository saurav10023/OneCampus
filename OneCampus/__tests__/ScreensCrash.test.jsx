/* eslint-env jest */
import React from 'react';
import { RefreshControl } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API, { clearSession } from '@/api/axios';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/styles/darkTheme';
import { PageSpinner } from '@/components/Ui';
import HomeLoader from '@/components/home/HomeLoader';
import ClassesTab from '@/pages/setup/ClassesTab';
import ImportToSetup from '@/components/ImportToSetup';
import ImportFromImages from '@/components/ImportFromImages';
import Attendance from '@/pages/Attendance';
import { OutletDataProvider } from '@/lib/router';
import Layout from '@/Layout';
import { ScrollProvider, usePullToRefresh, useScroll } from '@/ScrollToTop';
import App from '../App';

const flush = async (n = 6) => {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const setupApiMocks = (role = 'admin') => {
  jest.spyOn(API, 'post').mockResolvedValue({
    data: {
      data: {
        user: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role, college: 'BIT Mesra, Ranchi', activeSetupId: 'cur1' },
        accessToken: 'tok123',
      },
    },
  });

  jest.spyOn(API, 'get').mockImplementation(async (url, config) => {
    if (url.endsWith('/users/me')) {
      return {
        data: {
          data: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role, college: 'BIT Mesra, Ranchi', activeSetupId: 'cur1' },
        },
      };
    }
    if (url.includes('/admin/users')) {
      return { data: { data: { users: [], pagination: { total: 0, pages: 1 } } } };
    }
    if (url.endsWith('/setup/active')) {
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
            setups: [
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
              {
                _id: 'arch1',
                name: 'Sem 5',
                status: 'archived',
                branch: 'CSE',
                section: 'A',
                semesterLabel: 'Sem 5',
                academicYear: '2025-26',
                startDate: '2026-01-01',
                endDate: '2026-05-15',
                targetPercentage: 75,
              },
            ],
          },
        },
      };
    }
    if (url.match(/\/setup\/(cur1|arch1)$/)) {
      const isArch = url.endsWith('/arch1');
      return {
        data: {
          data: {
            setup: {
              _id: isArch ? 'arch1' : 'cur1',
              name: isArch ? 'Sem 5' : 'Sem 6',
              status: isArch ? 'archived' : 'active',
              branch: 'CSE',
              section: 'A',
              semesterLabel: isArch ? 'Sem 5' : 'Sem 6',
              academicYear: isArch ? '2025-26' : '2026-27',
              startDate: isArch ? '2026-01-01' : '2026-08-01',
              endDate: isArch ? '2026-05-15' : '2026-12-20',
              targetPercentage: 75,
              timezone: 'Asia/Kolkata',
            },
          },
        },
      };
    }
    if (url.includes('/schedule-roles/mine')) {
      return {
        data: {
          data: {
            roles: role === 'student'
              ? []
              : [{ _id: 'r1', role: 'cr', status: 'active', college: 'BIT Mesra, Ranchi', branch: 'CSE', section: 'A' }],
          },
        },
      };
    }
    if (url.includes('/schedule-roles/requests')) {
      return { data: { data: { requests: [] } } };
    }
    if (url.endsWith('/official-schedules')) {
      const st = config?.params?.status === 'archived' ? 'archived' : 'published';
      return {
        data: {
          data: {
            schedules: [
              {
                _id: st === 'archived' ? 'osArch' : 'os1',
                college: 'BIT Mesra, Ranchi',
                branch: 'CSE',
                section: 'A',
                semesterLabel: st === 'archived' ? 'Sem 5' : 'Sem 6',
                semesterNumber: st === 'archived' ? 5 : 6,
                academicYear: '2026-27',
                semesterStart: '2026-08-01',
                semesterEnd: '2026-12-20',
                status: st,
                mine: true,
                counts: { subjects: 1, rules: 1, items: 0 },
                students: 12,
                updatedAt: '2026-12-01T00:00:00Z',
              },
            ],
          },
        },
      };
    }
    if (url.endsWith('/official-schedules/os1')) {
      return {
        data: {
          data: {
            schedule: {
              _id: 'os1',
              college: 'BIT Mesra, Ranchi',
              branch: 'CSE',
              section: 'A',
              semesterLabel: 'Sem 6',
              academicYear: '2026-27',
              semesterStart: '2026-08-01',
              semesterEnd: '2026-12-20',
              status: 'published',
              mine: true,
              groups: [],
            },
          },
        },
      };
    }
    if (url.includes('/delete-impact')) {
      return { data: { data: { impact: { subjects: 1, classes: 0 } } } };
    }
    if (url.includes('/official/schedules')) return { data: { data: { schedules: [] } } };
    if (url.includes('/official/updates')) return { data: { data: { updates: [] } } };
    if (url.includes('/official/opt-outs')) return { data: { data: { optOuts: [] } } };
    if (url.includes('/official')) return { data: { data: { joined: false } } };
    if (url.includes('/subjects')) return { data: { data: { subjects: [] } } };
    if (url.includes('/rules')) return { data: { data: { rules: [] } } };
    if (url.includes('/items')) return { data: { data: { items: [] } } };
    if (url.includes('/actions')) return { data: { data: { actions: [] } } };
    if (url.includes('/calendar-events')) return { data: { data: { events: [] } } };
    if (url.includes('/extra-attendance')) return { data: { data: { items: [] } } };
    if (url.includes('/occurrences/today')) {
      return { data: { data: { date: '2026-12-09', isToday: true, classes: [], events: [], isWithinSetup: true } } };
    }
    if (url.includes('/occurrences')) return { data: { data: { occurrences: [] } } };
    if (url.includes('/attendance')) return { data: { data: { overall: { held: 0, attended: 0, percentage: null }, subjects: [] } } };
    return { data: { data: {} } };
  });
};

const loginAndGo = async () => {
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  await flush();

  const linkNodes = tree.root.findAll((n) => n.props?.to === '/login');
  await act(async () => {
    const p = linkNodes[0].find((n) => typeof n.props?.onPress === 'function');
    p.props.onPress({ preventDefault: () => {} });
  });
  await flush();

  const inputs = tree.root.findAll((n) => typeof n.props?.onChangeText === 'function');
  const idInput = inputs.find((i) => i.props.placeholder === 'yourname or 10-digit mobile');
  const pwInput = inputs.find((i) => i.props.placeholder === 'Enter your password');
  await act(async () => {
    idInput.props.onChangeText('saurav');
    pwInput.props.onChangeText('secret123');
  });

  const submitBtn = tree.root
    .findAll((n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityRole === 'button')
    .find((b) => b.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c.includes('Log in'))).length > 0);
  await act(async () => {
    await submitBtn.props.onPress();
  });
  await flush(8);
  return tree;
};

describe('Full app screen & modal stability checks', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    clearSession();
    await AsyncStorage.clear();
  });

  test('renders Setups (Archived + Manage SetupDetail), CRStudio (filters + modals), CRSchedule, Timetable, Attendance, Calendar, and Profile without errors', async () => {
    setupApiMocks('admin');
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.map(String).join(' ')));

    const tree = await loginAndGo();

    // 1. Check all MainTabs: Timetable, Attendance, Calendar, Setups
    for (const tabName of ['Timetable', 'Attendance', 'Calendar', 'Setups']) {
      const tab = tree.root.findAll((n) => n.props?.onPress && n.props?.accessibilityLabel?.includes?.(tabName));
      expect(tab.length).toBeGreaterThan(0);
      await act(async () => {
        tab[0].props.onPress();
      });
      await flush(8);
      if (tabName === 'Attendance') {
        const jumpBtn = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Open Attendance Planner');
        expect(jumpBtn.length).toBeGreaterThan(0);
        await act(async () => {
          jumpBtn[0].props.onPress();
        });
        await flush(2);
      }
    }

    // 2. Tap Archived tab in Setups -> open archived setup -> switch all 5 SetupDetail tabs
    const archTab = tree.root.findAll((n) => n.props?.accessibilityRole === 'tab' && n.props?.accessibilityLabel?.includes?.('Archived'));
    expect(archTab.length).toBeGreaterThan(0);
    await act(async () => {
      archTab[0].props.onPress();
    });
    await flush(6);

    const openBtns = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        n.props?.accessibilityRole === 'button' &&
        (n.props?.accessibilityLabel?.startsWith?.('Open ') ||
          n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Open')).length > 0)
    );
    expect(openBtns.length).toBeGreaterThan(0);
    await act(async () => {
      openBtns[openBtns.length - 1].props.onPress();
    });
    await flush(8);

    for (const label of ['Classes', 'Calendar', 'Official', 'Settings']) {
      const btn = tree.root.findAll(
        (n) => typeof n.props?.onPress === 'function' &&
          n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === label)).length > 0
      );
      if (btn.length) {
        await act(async () => {
          btn[0].props.onPress();
        });
        await flush(4);
      }
    }

    // 3. Open Menu -> navigate to Profile -> Manage users (AdminUsers)
    const openMenu = async () => {
      const menuBtn = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Open menu' && typeof n.props?.onPress === 'function');
      await act(async () => {
        menuBtn[0].props.onPress();
      });
      await flush(4);
    };

    const avatarBtn = tree.root.findAll((n) => n.props?.to === '/profile');
    expect(avatarBtn.length).toBeGreaterThan(0);
    await act(async () => {
      const p = avatarBtn[0].find((n) => typeof n.props?.onPress === 'function');
      p.props.onPress({ preventDefault: () => {} });
    });
    await flush(8);

    // 4. Open Menu -> CR Studio -> toggle Archived filter -> open New schedule modal
    await openMenu();
    const crStudioItem = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c.includes('CR Studio'))).length > 0
    );
    await act(async () => {
      crStudioItem[crStudioItem.length - 1].props.onPress();
    });
    await flush(8);

    const newSchedBtn = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityRole === 'button' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'New schedule')).length > 0
    );
    expect(newSchedBtn.length).toBeGreaterThan(0);
    await act(async () => {
      newSchedBtn[0].props.onPress();
    });
    await flush(4);

    // Verify Choice passes raw string (regression check for v.trim crash)
    const branchBtn = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Branch' && typeof n.props?.onPress === 'function');
    expect(branchBtn.length).toBeGreaterThan(0);
    await act(async () => {
      branchBtn[0].props.onPress();
    });
    await flush(3);
    const cseOpt = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityRole === 'button' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'CSE')).length > 0
    );
    if (cseOpt.length) {
      await act(async () => {
        cseOpt[cseOpt.length - 1].props.onPress();
      });
      await flush(3);
    }

    const cancelBtns = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityRole === 'button' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Cancel')).length > 0
    );
    if (cancelBtns.length) {
      await act(async () => {
        cancelBtns[cancelBtns.length - 1].props.onPress();
      });
      await flush(3);
    }

    // 5. Open schedule -> CRSchedule tabs + Edit modal
    const schedLink = tree.root.findAll((n) => n.props?.to === '/cr-studio/os1');
    expect(schedLink.length).toBeGreaterThan(0);
    await act(async () => {
      const p = schedLink[0].find((n) => typeof n.props?.onPress === 'function');
      p.props.onPress({ preventDefault: () => {} });
    });
    await flush(8);

    for (const label of ['Weekly', 'Calendar', 'History']) {
      const tabBtn = tree.root.findAll(
        (n) => typeof n.props?.onPress === 'function' &&
          n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === label)).length > 0
      );
      if (tabBtn.length) {
        await act(async () => {
          tabBtn[0].props.onPress();
        });
        await flush(4);
      }
    }

    const crImportBtns = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        n.props?.accessibilityRole === 'button' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Import images')).length > 0 &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Beta')).length > 0
    );
    expect(crImportBtns.length).toBeGreaterThan(0);
    await act(async () => {
      crImportBtns[0].props.onPress();
    });
    await flush(3);
    const warnTexts = tree.root.findAll(
      (n) => Array.isArray(n.children) && n.children.some((c) => typeof c === 'string' && c.includes('Detailed review required'))
    );
    expect(warnTexts.length).toBeGreaterThan(0);

    expect(errors).toEqual([]);
    await act(async () => {
      tree.unmount();
    });
  }, 40000);

  test('renders special HomeLoader and designed PageSpinner without errors', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.join(' ')));

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <ThemeProvider>
          <HomeLoader />
          <HomeLoader mode="session" />
          <PageSpinner label="Loading dashboard" sub="Fetching data…" />
          <PageSpinner compact label="Loading setups" sub="Gathering semesters…" />
        </ThemeProvider>
      );
    });
    await flush(4);

    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('ONECAMPUS LIVE');
    expect(text).toContain('Restoring your OneCampus session');
    expect(text).toContain('Loading dashboard');
    expect(text).toContain('Loading setups');
    expect(errors).toEqual([]);

    await act(async () => {
      tree.unmount();
    });
  });

  test('supports swipe-down RefreshControl across Layout screens', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.join(' ')));
    const onRefreshPage = jest.fn(async () => {});
    const SampleScreen = () => {
      usePullToRefresh(onRefreshPage);
      return null;
    };

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <ThemeProvider>
            <Layout hideFooter>
              <SampleScreen />
            </Layout>
          </ThemeProvider>
        </AuthProvider>
      );
    });
    await flush(4);

    const rcs = tree.root.findAllByType(RefreshControl);
    expect(rcs.length).toBeGreaterThan(0);
    await act(async () => {
      await rcs[0].props.onRefresh();
    });
    expect(onRefreshPage).toHaveBeenCalledTimes(1);
    expect(errors).toEqual([]);

    await act(async () => {
      tree.unmount();
    });

    // Also verify RefreshControl triggers real API refresh on mounted App screens (Dashboard)
    setupApiMocks();
    const appTree = await loginAndGo();
    const beforeCalls = API.get.mock.calls.length;
    const appRcs = appTree.root.findAllByType(RefreshControl);
    expect(appRcs.length).toBeGreaterThan(0);
    await act(async () => {
      await appRcs[appRcs.length - 1].props.onRefresh();
    });
    await flush(6);
    expect(API.get.mock.calls.length).toBeGreaterThan(beforeCalls);

    await act(async () => {
      appTree.unmount();
    });
  }, 30000);

  test('renders BIT Format (Recommended) and Custom in ClassesTab and Beta warnings on image import', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.join(' ')));
    setupApiMocks();

    const activeSetup = {
      _id: 'cur1',
      name: 'Sem 6',
      status: 'active',
      startDate: '2026-08-01',
      endDate: '2026-12-20',
      targetPercentage: 75,
    };

    let tabTree;
    await act(async () => {
      tabTree = ReactTestRenderer.create(
        <ThemeProvider>
          <ClassesTab setupId="cur1" setup={activeSetup} readOnly={false} />
        </ThemeProvider>
      );
    });
    await flush(6);

    const tabJson = JSON.stringify(tabTree.toJSON());
    expect(tabJson).toContain('BIT Format');
    expect(tabJson).toContain('Recommended');
    expect(tabJson).toContain('Custom');
    expect(tabJson).not.toContain('BIT periods');
    expect(tabJson).not.toContain('Custom time');

    const bitBtn = tabTree.root.findAll((n) => n.props?.accessibilityLabel === 'BIT Format (Recommended)');
    expect(bitBtn.length).toBeGreaterThan(0);
    await act(async () => {
      bitBtn[0].props.onPress();
    });
    await flush(3);
    expect(JSON.stringify(tabTree.toJSON())).toContain('Standard BIT period slots');

    await act(async () => {
      tabTree.unmount();
    });

    // Verify both image importers show Beta warning dialog first, then continue to Import modal
    for (const Importer of [ImportToSetup, ImportFromImages]) {
      let impTree;
      await act(async () => {
        impTree = ReactTestRenderer.create(
          <ThemeProvider>
            <Importer
              open
              onClose={() => {}}
              setup={activeSetup}
              schedule={{ _id: 'os1', semesterStart: '2026-08-01', semesterEnd: '2026-12-20' }}
              scheduleId="os1"
              onDone={() => {}}
            />
          </ThemeProvider>
        );
      });
      await flush(3);

      const warnJson = JSON.stringify(impTree.toJSON());
      expect(warnJson).toContain('BETA VERSION');
      expect(warnJson).toContain('Detailed review required');

      const contBtn = impTree.root.findAll(
        (n) =>
          typeof n.props?.onPress === 'function' &&
          n.props?.accessibilityRole === 'button' &&
          n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'I understand, continue')).length > 0
      );
      expect(contBtn.length).toBeGreaterThan(0);
      await act(async () => {
        contBtn[0].props.onPress();
      });
      await flush(3);

      const formJson = JSON.stringify(impTree.toJSON());
      expect(formJson).toContain('Import from images (Beta)');

      await act(async () => {
        impTree.unmount();
      });
    }

    expect(errors).toEqual([]);
  });

  test('Attendance Planner button scrolls to the planner section offset at the bottom', async () => {
    const errors = [];
    jest.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.join(' ')));
    setupApiMocks();

    const activeSetup = {
      _id: 'cur1',
      name: 'Sem 6',
      status: 'active',
      startDate: '2026-08-01',
      endDate: '2026-12-20',
      targetPercentage: 75,
    };

    const scrollToSpy = jest.fn();
    const RefSpy = () => {
      const { registerScrollRef } = useScroll();
      registerScrollRef({ scrollTo: scrollToSpy });
      return null;
    };

    let attTree;
    await act(async () => {
      attTree = ReactTestRenderer.create(
        <AuthProvider>
          <ThemeProvider>
            <ScrollProvider>
              <RefSpy />
              <OutletDataProvider value={{ setup: activeSetup, reload: async () => {} }}>
                <Attendance />
              </OutletDataProvider>
            </ScrollProvider>
          </ThemeProvider>
        </AuthProvider>
      );
    });
    await flush(8);

    const plannerWraps = attTree.root.findAll((n) => typeof n.props?.onLayout === 'function');
    expect(plannerWraps.length).toBeGreaterThan(0);
    await act(async () => {
      plannerWraps[plannerWraps.length - 1].props.onLayout({ nativeEvent: { layout: { y: 640 } } });
    });

    const jumpBtn = attTree.root.findAll((n) => n.props?.accessibilityLabel === 'Open Attendance Planner');
    expect(jumpBtn.length).toBeGreaterThan(0);
    await act(async () => {
      jumpBtn[0].props.onPress();
    });

    expect(scrollToSpy).toHaveBeenCalledWith({ y: 628, animated: true });
    expect(errors).toEqual([]);

    await act(async () => {
      attTree.unmount();
    });
  });
});

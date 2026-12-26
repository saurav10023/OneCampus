/* eslint-env jest */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { ThemeProvider } from '../src/styles/darkTheme';
import { AuthContext } from '../src/context/AuthContext';
import { officialSchedulesApi, setupsApi } from '../src/api/endpoints';
import {
  getAvailableFeatures,
  resolveFeatureTarget,
  searchFeatures,
} from '../src/lib/featureCatalog';
import QuickSearchModal from '../src/components/QuickSearchModal';
import Explore from '../src/pages/Explore';
import StudentsPanel from '../src/pages/cr/StudentsPanel';
import DeleteSetupModal from '../src/components/DeleteSetupModal';
import SetupEndedPrompt from '../src/components/SetupEndedPrompt';
import OfficialScheduleEndedPrompt from '../src/components/OfficialScheduleEndedPrompt';
import Home from '../src/pages/Home';
import Official from '../src/pages/Official';
import GlassTabBar from '../src/components/GlassTabBar';
import NoSetupNavigator from '../src/components/NoSetupNavigator';
import * as endpointsMod from '../src/api/endpoints';
import * as homeData from '../src/components/home/useHomeData';
import * as scrollMod from '../src/ScrollToTop';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { invalidateCachePrefix, setCacheScope, setCached, subscribeCacheInvalidation } from '../src/lib/appCache';

const renderTree = async (
  node,
  authVal = {
    user: { _id: 'u1', username: 'saurav', role: 'admin', activeSetupId: 'setup-1' },
    loading: false,
    refreshUser: jest.fn(),
  }
) => {
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider>
          <AuthContext.Provider value={authVal}>{node}</AuthContext.Provider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
    await Promise.resolve();
  });
  return tree;
};

describe('Feature Catalog & Explore / Quick Search', () => {
  test('filters features by role and resolves setup paths', async () => {
    const studentFeatures = getAvailableFeatures({ role: 'student', activeSetupId: 's1' });
    const adminFeatures = getAvailableFeatures({ role: 'admin', activeSetupId: 's1' });
    expect(studentFeatures.some((f) => f.id === 'admin-users')).toBe(false);
    expect(adminFeatures.some((f) => f.id === 'admin-users')).toBe(true);

    const planner = studentFeatures.find((f) => f.id === 'attendance-planner');
    expect(planner).toBeTruthy();
    expect(await resolveFeatureTarget(planner, { activeSetupId: 's1' })).toBe('/attendance?focus=planner');

    const subjects = studentFeatures.find((f) => f.id === 'manage-subjects');
    expect(subjects).toBeTruthy();
    expect(await resolveFeatureTarget(subjects, { activeSetupId: 's1' })).toBe('/setups/s1?tab=subjects');
    expect(await resolveFeatureTarget(subjects, null)).toBe('/setups');

    const matches = searchFeatures(studentFeatures, 'bunk planner');
    expect(matches[0]?.id).toBe('attendance-planner');
  });

  test('QuickSearchModal renders popular features and filters on search input', async () => {
    const onClose = jest.fn();
    const tree = await renderTree(<QuickSearchModal open onClose={onClose} />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Browse by category');
    expect(json).toContain('Popular shortcuts');

    const input = tree.root.findByType('TextInput');
    await act(async () => {
      input.props.onChangeText('CR Studio');
    });
    const filteredText = JSON.stringify(tree.toJSON());
    expect(filteredText).toContain('CR Studio');

    await act(async () => {
      tree.unmount();
    });
  });

  test('Explore renders categorized feature cards and search filter', async () => {
    const tree = await renderTree(<Explore />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('All features');
    expect(json).toContain('Daily & Attendance');

    const input = tree.root.findByType('TextInput');
    await act(async () => {
      input.props.onChangeText('password');
    });
    const filtered = JSON.stringify(tree.toJSON());
    expect(filtered).toContain('Change Password');

    await act(async () => {
      tree.unmount();
    });
  });
});

describe('CR StudentsPanel & Lifecycle Prompts', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('StudentsPanel loads roster, filters by group/sync, and calls onCountLoaded', async () => {
    const onCountLoaded = jest.fn();
    jest.spyOn(officialSchedulesApi, 'students').mockResolvedValue({
      count: 2,
      schedule: { status: 'published' },
      summary: {
        total: 2,
        upToDate: 1,
        behind: 1,
        byGroup: [
          { key: 'g1', label: 'Lab G1', count: 1 },
          { key: 'g2', label: 'Lab G2', count: 1 },
        ],
      },
      students: [
        {
          setupId: 'st1',
          setupName: 'Sem 5 CSE-A',
          joinedAt: '2026-08-01T10:00:00Z',
          inSync: true,
          pendingUpdates: 0,
          groups: [{ key: 'g1', label: 'Lab G1' }],
          student: { fullName: 'Aarav Sharma', username: 'aarav', rollNo: '24CS01', branch: 'CSE', section: 'A' },
        },
        {
          setupId: 'st2',
          setupName: 'Sem 5 CSE-A',
          joinedAt: '2026-08-02T10:00:00Z',
          inSync: false,
          pendingUpdates: 3,
          lastSyncedContentRevision: 4,
          groups: [{ key: 'g2', label: 'Lab G2' }],
          student: { fullName: 'Diya Verma', username: 'diya', rollNo: '24CS02', branch: 'CSE', section: 'A' },
        },
      ],
    });

    const tree = await renderTree(<StudentsPanel scheduleId="sched-1" onCountLoaded={onCountLoaded} />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onCountLoaded).toHaveBeenCalledWith(2);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Aarav Sharma');
    expect(json).toContain('Diya Verma');
    expect(json).toContain('" pending"');
    expect(json).toContain('rev 4');

    const input = tree.root.findByType('TextInput');
    await act(async () => {
      input.props.onChangeText('24CS01');
    });
    const searched = JSON.stringify(tree.toJSON());
    expect(searched).toContain('Aarav Sharma');
    expect(searched).not.toContain('Diya Verma');

    await act(async () => {
      tree.unmount();
    });
  });

  test('DeleteSetupModal displays delete impact and unpublish choice for published setup', async () => {
    jest.spyOn(setupsApi, 'deleteImpact').mockResolvedValue({
      counts: { subjects: 6, rules: 18, attendanceRecords: 42 },
      published: {
        subjects: 6,
        rules: 18,
        studentsCount: 15,
      },
    });

    const tree = await renderTree(
      <DeleteSetupModal
        open
        setup={{ _id: 's-del', name: 'Sem 5 Setup', publishedAs: 'sched-99' }}
        onClose={jest.fn()}
        onDeleted={jest.fn()}
      />
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Sem 5 Setup');
    expect(json).toContain('42');
    expect(json).toContain('Take the listing down');

    await act(async () => {
      tree.unmount();
    });
  });

  test('SetupEndedPrompt and OfficialScheduleEndedPrompt show ended banners and dismiss for session', async () => {
    const pastSetup = {
      _id: 'ended-s1',
      name: 'Sem 4 Setup',
      status: 'active',
      endDate: '2020-01-15',
      timezone: 'UTC',
    };
    const pastSched = {
      _id: 'ended-os1',
      branch: 'CSE',
      section: 'A',
      semesterLabel: 'Sem 4',
      status: 'published',
      semesterEnd: '2020-01-15',
      timezone: 'UTC',
    };

    const tree1 = await renderTree(<SetupEndedPrompt setup={pastSetup} />);
    expect(JSON.stringify(tree1.toJSON())).toContain('Sem 4 Setup');
    const dismiss1 = tree1.root.find((n) => n.props?.accessibilityLabel === 'Remind me later');
    await act(async () => {
      dismiss1.props.onPress();
    });
    expect(tree1.toJSON()).toBeNull();
    await act(async () => { tree1.unmount(); });

    const tree2 = await renderTree(
      <OfficialScheduleEndedPrompt schedule={pastSched} onArchive={jest.fn()} onEdit={jest.fn()} />
    );
    expect(JSON.stringify(tree2.toJSON())).toContain('CSE');
    const dismiss2 = tree2.root.find((n) => n.props?.accessibilityLabel === 'Remind me later');
    await act(async () => {
      dismiss2.props.onPress();
    });
    expect(tree2.toJSON()).toBeNull();
    await act(async () => { tree2.unmount(); });
  });
});

describe('Home Start Screen & Mark Class Two-Step Flow', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Home replaces CR Studio button with Mark class button that scrolls to Today classes', async () => {
    const scrollToRef = jest.fn();
    jest.spyOn(scrollMod, 'useScroll').mockReturnValue({
      registerScrollRef: jest.fn(),
      scrollToTop: jest.fn(),
      scrollToY: jest.fn(),
      scrollToRef,
      registerRefreshHandler: () => () => {},
      triggerRefresh: jest.fn(),
      refreshing: false,
    });

    const onMark = jest.fn();
    jest.spyOn(homeData, 'useLive').mockReturnValue({
      loading: false,
      error: '',
      noSetup: false,
      note: '',
      reload: jest.fn(),
      mark: onMark,
      bulkMarkToday: jest.fn(),
      readAll: jest.fn(),
      loadDay: jest.fn(),
      vm: {
        demo: false,
        cr: true,
        target: 75,
        setup: { _id: 's1', name: 'Sem 5 CSE-A', status: 'active', endDate: '2027-05-01' },
        today: {
          date: '2026-12-25',
          classes: [
            {
              id: 'occ-1',
              subjectId: 'sub-1',
              name: 'Operating Systems',
              startTime: '09:00',
              endTime: '10:00',
              status: 'pending',
              attendanceUnits: 1,
            },
          ],
          events: [],
        },
        att: {
          overall: { attended: 10, held: 12, pct: 83.3 },
          subjects: [{ id: 'sub-1', name: 'Operating Systems', attended: 10, held: 12, pct: 83.3 }],
        },
        week: [],
        days: [],
        events: [],
        official: null,
      },
    });

    const tree = await renderTree(
      <NavigationContainer>
        <Home />
      </NavigationContainer>
    );

    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Mark class');
    expect(json).toContain('1');
    expect(json).toContain('left');
    expect(json).not.toContain('CR Studio');

    const markBtn = tree.root.find((n) => n.props?.accessibilityLabel === 'Mark class, 1 left today');
    // Verify transform stays a valid constant-shape array (never undefined) for processTransform.js
    const resolveStyle = (pressed) =>
      typeof markBtn.props.style === 'function'
        ? markBtn.props.style({ pressed })
        : markBtn.props.style;
    expect(JSON.stringify(resolveStyle(false))).toContain('"transform":[{"scale":1}]');
    expect(JSON.stringify(resolveStyle(true))).toContain('"transform":[{"scale":0.98}]');
    await act(async () => {
      markBtn.props.onPress();
    });
    expect(scrollToRef).toHaveBeenCalledTimes(1);

    await act(async () => {
      tree.unmount();
    });
  });

  test('GlassTabBar includes Home tab item for returning to Home from any tab', async () => {
    const mockNav = { emit: jest.fn(() => ({ defaultPrevented: false })), navigate: jest.fn() };
    const mockState = {
      index: 1,
      routes: [
        { key: 'home-1', name: 'Home' },
        { key: 'dash-1', name: 'Dashboard' },
      ],
    };
    const mockDescriptors = {
      'home-1': { options: { tabBarLabel: 'Home' } },
      'dash-1': { options: { tabBarLabel: 'Today' } },
    };

    const tree = await renderTree(
      <GlassTabBar state={mockState} descriptors={mockDescriptors} navigation={mockNav} />
    );

    const homeTab = tree.root.find((n) => n.props?.accessibilityLabel === 'Home');
    expect(homeTab).toBeTruthy();

    await act(async () => {
      tree.unmount();
    });
  });

  test('NoSetupNavigator renders clear recovery guidance across empty, archived, and paused states', async () => {
    const emptyTree = await renderTree(<NoSetupNavigator setupsCount={0} archivedCount={0} activatableCount={0} />);
    const emptyJson = JSON.stringify(emptyTree.toJSON());
    expect(emptyJson).toContain('No active semester setup');
    expect(emptyJson).toContain('Create new setup');
    await act(async () => { emptyTree.unmount(); });

    const archTree = await renderTree(
      <NoSetupNavigator hasSetups setupsCount={2} archivedCount={2} activatableCount={0} showHomeLink />
    );
    const archJson = JSON.stringify(archTree.toJSON());
    expect(archJson).toContain('Previous semester archived');
    expect(archJson).toContain('View archived setups');
    expect(archJson).toContain('Home');
    await act(async () => { archTree.unmount(); });

    const pausedTree = await renderTree(
      <NoSetupNavigator hasSetups setupsCount={1} archivedCount={0} activatableCount={1} contextLabel="Today" />
    );
    const pausedJson = JSON.stringify(pausedTree.toJSON());
    expect(pausedJson).toContain('Today needs a current setup');
    expect(pausedJson).toContain('Choose current setup');
    await act(async () => { pausedTree.unmount(); });
  });

  test('invalidateCachePrefix clears persisted AsyncStorage activeSetup and home:vm keys and notifies subscribers', async () => {
    const events = [];
    const unsub = subscribeCacheInvalidation((prefix) => events.push(prefix));
    setCacheScope('user-42');
    setCached('activeSetup', { setup: { _id: 's1' } }, { persist: true });
    setCached('home:vm', { setup: { _id: 's1' } }, { persist: true });
    expect(await AsyncStorage.getItem('appCache:v1:user-42:activeSetup')).toBeTruthy();

    invalidateCachePrefix('activeSetup');
    invalidateCachePrefix('home:');
    unsub();
    expect(events).toEqual(['activeSetup', 'home:']);
    expect(await AsyncStorage.getItem('appCache:v1:user-42:activeSetup')).toBeNull();
    expect(await AsyncStorage.getItem('appCache:v1:user-42:home:vm')).toBeNull();
  });

  test('Official renders NoSetupNavigator recovery view when no active setup exists', async () => {
    const spy = jest.spyOn(endpointsMod, 'resolveActiveSetup').mockResolvedValueOnce({
      setup: null,
      noSetup: true,
      hasSetups: true,
      setupsCount: 1,
      archivedCount: 1,
      activatableCount: 0,
      redirectTo: '/setups',
    });

    const tree = await renderTree(<Official />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Official schedule paused');
    expect(json).toContain('Create new setup');

    spy.mockRestore();
    await act(async () => {
      tree.unmount();
    });
  });
});

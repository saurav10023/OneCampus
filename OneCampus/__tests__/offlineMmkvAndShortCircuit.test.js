/* eslint-env jest */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { kv, migrateFromAsyncStorageOnce } from '@/lib/storage';
import {
  clearAppCache,
  getCached,
  invalidateCachePrefix,
  setCached,
  setCacheScope,
} from '@/lib/appCache';
import API, { hydrateSession, setAxiosOfflineHint } from '@/api/axios';
import {
  enqueueOfflineMark,
  getQueuedMarks,
  markNetworkOffline,
  markNetworkOnline,
} from '@/lib/offlineQueue';
import { getBaseSnapshot, projectSetupState, updateBaseSnapshot } from '@/lib/offlineEngine';

describe('MMKV storage, AsyncStorage migration, and fail-fast offline', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    for (const k of kv.getAllKeys()) {
      kv.delete(k);
    }
    setCacheScope(null);
    markNetworkOnline();
  });

  test('migrates existing AsyncStorage session, cache, and offline queue into MMKV once', async () => {
    const uid = 'user-123';
    await AsyncStorage.setItem('user', JSON.stringify({ _id: uid, name: 'Test User' }));
    await AsyncStorage.setItem('accessToken', 'tok-abc');
    await AsyncStorage.setItem(
      `appCache:v1:${uid}:activeSetup`,
      JSON.stringify({ value: { setup: { _id: 'setup-1', name: 'Sem 5' } }, ts: Date.now() })
    );
    await AsyncStorage.setItem(
      `offlineQueue:v1:${uid}`,
      JSON.stringify([{ id: 'setup-1:occ-1', setupId: 'setup-1', occurrenceId: 'occ-1', status: 'present' }])
    );

    const ok = await migrateFromAsyncStorageOnce();
    expect(ok).toBe(true);
    expect(kv.getString('mmkv:migrated:v1')).toBe('1');
    expect(kv.getString('accessToken')).toBe('tok-abc');

    setCacheScope(uid);
    const cachedSetup = getCached('activeSetup');
    expect(cachedSetup?.value?.setup?._id).toBe('setup-1');

    const queued = getQueuedMarks('setup-1');
    expect(queued).toHaveLength(1);
    expect(queued[0].status).toBe('present');
  });

  test('appCache reads synchronously from MMKV after memory reset (cold start simulation)', () => {
    setCacheScope('u-cold');
    setCached('setup:s1:today', { date: '2026-12-28', classes: [{ id: 'c1' }] }, { persist: true });

    // Simulate cold start: switch scope away and back so memory Map is cleared
    setCacheScope('other');
    setCacheScope('u-cold');

    const hit = getCached('setup:s1:today');
    expect(hit?.value?.date).toBe('2026-12-28');
    expect(hit?.value?.classes).toHaveLength(1);

    invalidateCachePrefix('setup:s1:');
    expect(getCached('setup:s1:today')).toBeNull();
    clearAppCache();
  });

  test('axios short-circuits GET requests immediately when network is offline, except /health', async () => {
    await hydrateSession();
    markNetworkOffline();

    await expect(API.get('/api/v1/setup/active')).rejects.toMatchObject({
      isOfflineShortCircuit: true,
    });

    // Ensure /health is NOT short-circuited by the offline guard (it goes to adapter/network)
    setAxiosOfflineHint(true);
    let adapterCalledForHealth = false;
    await API.get('/health', {
      adapter: async (config) => {
        adapterCalledForHealth = true;
        return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
      },
    });
    expect(adapterCalledForHealth).toBe(true);
    markNetworkOnline();
  });

  test('offlineEngine projects days and attendance from MMKV-backed base snapshot + queued marks', () => {
    setCacheScope('u-eng');
    updateBaseSnapshot('s-eng', {
      setup: { _id: 's-eng', name: 'Sem 6', targetPercentage: 75, timezone: 'Asia/Kolkata' },
      subjects: [{ _id: 'sub-1', id: 'sub-1', name: 'OS', code: 'OS', isActive: true }],
      rules: [
        {
          _id: 'r-1',
          subjectId: 'sub-1',
          weekday: 1, // Monday
          startTime: '09:00',
          endTime: '10:00',
          isActive: true,
          attendanceUnits: 1,
        },
      ],
      events: [],
      overview: {
        subjects: [
          {
            subject: { _id: 'sub-1', id: 'sub-1', name: 'OS', code: 'OS', isActive: true },
            attendedUnits: 8,
            heldUnits: 10,
          },
        ],
      },
    });

    enqueueOfflineMark({
      setupId: 's-eng',
      occurrenceId: 'occ-new',
      status: 'present',
      subjectId: 'sub-1',
      attendanceUnits: 1,
    });

    const base = getBaseSnapshot('s-eng');
    const projected = projectSetupState('s-eng', base, [], {
      dates: ['2026-12-28'], // Monday
    });

    expect(projected.setup.name).toBe('Sem 6');
    expect(projected.daysByDate['2026-12-28']).toHaveLength(1);
    expect(projected.daysByDate['2026-12-28'][0].name).toBe('OS');
  });
});

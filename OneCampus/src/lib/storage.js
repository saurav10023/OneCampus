import AsyncStorage from '@react-native-async-storage/async-storage';
import { MMKV } from 'react-native-mmkv';

const MIGRATED_KEY = 'mmkv:migrated:v1';
const MIGRATE_EXACT = new Set(['user', 'accessToken', 'sessionLastActiveAt']);
const MIGRATE_PREFIXES = ['appCache:v1:', 'offlineQueue:v1:', 'offlineIdMap:v1:', 'offlineConflicts:v1:'];

const fallbackMap = new Map();
let mmkvInstance = null;

try {
  mmkvInstance = new MMKV({ id: 'onecampus-storage' });
} catch {
  mmkvInstance = null;
}

export const kv = {
  getString(key) {
    try {
      if (mmkvInstance) {
        const val = mmkvInstance.getString(key);
        return val === undefined ? null : val;
      }
      return fallbackMap.has(key) ? fallbackMap.get(key) : null;
    } catch {
      return null;
    }
  },
  set(key, value) {
    const str = String(value);
    try {
      if (mmkvInstance) {
        mmkvInstance.set(key, str);
      } else {
        fallbackMap.set(key, str);
      }
    } catch {
      /* ignore storage errors */
    }
  },
  delete(key) {
    try {
      if (mmkvInstance) {
        mmkvInstance.delete(key);
      } else {
        fallbackMap.delete(key);
      }
    } catch {
      /* ignore */
    }
  },
  getAllKeys() {
    try {
      if (mmkvInstance) return mmkvInstance.getAllKeys();
      return Array.from(fallbackMap.keys());
    } catch {
      return [];
    }
  },
};

const shouldMigrateKey = (key) =>
  MIGRATE_EXACT.has(key) || MIGRATE_PREFIXES.some((prefix) => key.startsWith(prefix));

let migrationPromise = null;

export const migrateFromAsyncStorageOnce = () => {
  if (kv.getString(MIGRATED_KEY) === '1') return Promise.resolve(true);
  if (migrationPromise) return migrationPromise;

  migrationPromise = (async () => {
    try {
      if (typeof AsyncStorage?.getAllKeys === 'function') {
        const allKeys = await AsyncStorage.getAllKeys();
        const targets = (allKeys || []).filter(shouldMigrateKey);
        if (targets.length) {
          const pairs =
            typeof AsyncStorage.multiGet === 'function'
              ? await AsyncStorage.multiGet(targets)
              : await Promise.all(targets.map(async (k) => [k, await AsyncStorage.getItem(k)]));
          for (const [k, v] of pairs || []) {
            if (k && v !== null && v !== undefined && kv.getString(k) === null) {
              kv.set(k, v);
            }
          }
        }
      } else {
        for (const k of MIGRATE_EXACT) {
          const v = await AsyncStorage?.getItem?.(k);
          if (v !== null && v !== undefined && kv.getString(k) === null) {
            kv.set(k, v);
          }
        }
      }
      kv.set(MIGRATED_KEY, '1');
      return true;
    } catch {
      return false;
    } finally {
      migrationPromise = null;
    }
  })();

  return migrationPromise;
};

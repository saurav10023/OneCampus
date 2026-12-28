/* eslint-env jest */

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((k) => Promise.resolve(store.has(k) ? store.get(k) : null)),
      setItem: jest.fn((k, v) => {
        store.set(k, String(v));
        return Promise.resolve();
      }),
      removeItem: jest.fn((k) => {
        store.delete(k);
        return Promise.resolve();
      }),
      multiGet: jest.fn((keys) =>
        Promise.resolve(keys.map((k) => [k, store.has(k) ? store.get(k) : null]))
      ),
      getAllKeys: jest.fn(() => Promise.resolve(Array.from(store.keys()))),
      multiRemove: jest.fn((keys) => {
        keys.forEach((k) => store.delete(k));
        return Promise.resolve();
      }),
      clear: jest.fn(() => {
        store.clear();
        return Promise.resolve();
      }),
    },
  };
});

jest.mock('react-native-mmkv', () => {
  class MockMMKV {
    constructor() {
      this.store = new Map();
    }
    getString(key) {
      return this.store.has(key) ? this.store.get(key) : undefined;
    }
    set(key, value) {
      this.store.set(key, String(value));
    }
    delete(key) {
      this.store.delete(key);
    }
    getAllKeys() {
      return Array.from(this.store.keys());
    }
    clearAll() {
      this.store.clear();
    }
  }
  return { __esModule: true, MMKV: MockMMKV };
});

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
  },
}));

jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(() => Promise.resolve({ didCancel: true })),
  launchCamera: jest.fn(() => Promise.resolve({ didCancel: true })),
}));

jest.mock('lucide-react-native', () => {
  const React = require('react');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props) => React.createElement('Icon', { name: String(prop), ...props });
      },
    }
  );
});

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('react-native-screens', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Wrap = ({ children, ...props }) => React.createElement(View, props, children);
  return {
    enableScreens: jest.fn(),
    screensEnabled: jest.fn(() => false),
    compatibilityFlags: {},
    Screen: Wrap,
    ScreenContainer: Wrap,
    ScreenStack: Wrap,
    ScreenStackItem: Wrap,
    ScreenStackHeaderConfig: Wrap,
    ScreenStackHeaderSubview: Wrap,
    NativeScreen: Wrap,
    NativeScreenContainer: Wrap,
    FullWindowOverlay: Wrap,
  };
});

// Run Animated with the JS driver under Jest so delayed animations don't probe Fabric native handles after unmount.
const NativeAnimatedHelper = require('react-native/src/private/animated/NativeAnimatedHelper').default;
if (NativeAnimatedHelper) {
  NativeAnimatedHelper.shouldUseNativeDriver = () => false;
}

// Pace rAF at 16ms and avoid jest.now() so active loops don't starve Jest or throw after teardown.
global.requestAnimationFrame = (cb) => {
  const handle = setTimeout(() => cb(Date.now()), 16);
  if (handle && typeof handle.unref === 'function') handle.unref();
  return handle;
};
global.cancelAnimationFrame = (id) => clearTimeout(id);

/* eslint-env jest */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ROUTES } from '@/components/home/Shared';
import { resolveRouteTarget } from '@/lib/router';
import { ThemeProvider } from '@/styles/darkTheme';
import { AuthContext } from '@/context/AuthContext';
import { FadeIn } from '@/components/AuthKit';
import Navbar from '@/components/Navbar';

test('Every ROUTES entry resolves to a registered screen instead of NotFound', () => {
  for (const [key, path] of Object.entries(ROUTES)) {
    expect(typeof path).toBe('string');
    const resolved = resolveRouteTarget(path);
    expect(resolved.name).not.toBe('NotFound');
    if (key === 'home') {
      expect(resolved.name).toBe('MainTabs');
      expect(resolved.screen).toBe('Home');
    }
  }
});

test('Dynamic routes parse params and search queries safely without crashing on malformed %', () => {
  const setupRes = resolveRouteTarget('/setups/abc123?tab=rules', { state: { from: '/home' } });
  expect(setupRes).toEqual({
    isTab: false,
    name: 'SetupDetail',
    params: {
      __pathname: '/setups/abc123',
      __search: '?tab=rules',
      __state: { from: '/home' },
      setupId: 'abc123',
    },
  });

  const malformed = resolveRouteTarget('/cr-studio/%E0%A4%A');
  expect(malformed.name).toBe('CRSchedule');
  expect(malformed.params.scheduleId).toBe('%E0%A4%A');

  expect(resolveRouteTarget('/does-not-exist').name).toBe('NotFound');
});

test('Navbar renders and unmounts FadeIn cleanly without errors or stuck overlays', async () => {
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>
          <AuthContext.Provider value={{ user: { _id: 'u1', username: 'saurav', role: 'student' }, loading: false, logout: jest.fn() }}>
            <Navbar context="Sem 5" />
            <FadeIn delay={50}>
              <React.Fragment />
            </FadeIn>
          </AuthContext.Provider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });

  const menuBtn = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Open menu')[0];
  expect(menuBtn).toBeTruthy();

  await act(async () => {
    tree.unmount();
  });
});

/* eslint-env jest */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/styles/darkTheme';
import { officialApi } from '../src/api/endpoints';
import OfficialConnectPrompt from '../src/components/OfficialConnectPrompt';

const renderWithProviders = async (el) => {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>{el}</ThemeProvider>
      </SafeAreaProvider>
    );
    await Promise.resolve();
  });
  return tree;
};

describe('OfficialConnectPrompt', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renders collapsible prompt when setup is not linked and matching official schedule is available', async () => {
    jest.spyOn(officialApi, 'status').mockResolvedValue({ officialStatus: 'available', candidates: 1 });
    jest.spyOn(officialApi, 'listJoinable').mockResolvedValue([
      {
        id: 'sched-1',
        academicYear: '2026-27',
        semesterLabel: 'Sem 5',
        branch: 'CSE',
        section: 'A',
        subjectCount: 5,
        classCount: 18,
      },
    ]);

    const tree = await renderWithProviders(
      <OfficialConnectPrompt setup={{ _id: 'setup-1', status: 'active', officialScheduleId: null }} />
    );

    const collapsedText = JSON.stringify(tree.toJSON());
    expect(collapsedText).toContain('Official schedule available');
    expect(collapsedText).toContain('Sem 5, 2026-27');
    expect(collapsedText).toContain('Connect');
    expect(collapsedText).not.toContain('Connect now');

    // Expand the collapsible card
    const toggleBtn = tree.root.findAll((n) => n.props?.accessibilityState?.expanded === false)[0];
    await ReactTestRenderer.act(async () => {
      toggleBtn.props.onPress();
    });

    const expandedText = JSON.stringify(tree.toJSON());
    expect(expandedText).toContain('Connect now');
    expect(expandedText).toContain('5 subjects');

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });

  test('renders nothing when setup is already linked to an official schedule', async () => {
    const statusSpy = jest.spyOn(officialApi, 'status');
    const tree = await renderWithProviders(
      <OfficialConnectPrompt setup={{ _id: 'setup-2', status: 'active', officialScheduleId: 'sched-1' }} />
    );

    expect(tree.toJSON()).toBeNull();
    expect(statusSpy).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });
});

/* eslint-env jest */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import API from '@/api/axios';
import App from '../App';

describe('Login and Dashboard flow', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test('renders Home, opens Login, logs in, and renders MainTabs/Dashboard cleanly', async () => {
    const errors = [];
    const warns = [];
    jest.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.map(String).join(' ')));
    jest.spyOn(console, 'warn').mockImplementation((...a) => warns.push(a.map(String).join(' ')));

    jest.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url.endsWith('/users/me')) {
        return { data: { data: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student' } } };
      }
      if (url.endsWith('/setup/active')) {
        return {
          data: {
            data: {
              setup: {
                _id: 's1',
                name: 'Sem 6',
                targetPercentage: 75,
                branch: 'CSE',
                section: 'A',
                startDate: '2026-08-01',
                endDate: '2026-12-20',
                timezone: 'Asia/Kolkata',
              },
            },
          },
        };
      }
      if (url.includes('/occurrences/today')) {
        return {
          data: {
            data: {
              date: '2026-12-09',
              isToday: true,
              isWithinSetup: true,
              events: [],
              classes: [
                {
                  id: 'c1',
                  subject: { id: 'sub1', name: 'Operating Systems', code: 'OS', color: '#4F46E5' },
                  plannedStartTime: '09:00',
                  plannedEndTime: '10:00',
                  status: 'pending',
                },
              ],
            },
          },
        };
      }
      if (url.includes('/occurrences')) {
        return { data: { data: { occurrences: [] } } };
      }
      if (url.includes('/attendance')) {
        return { data: { data: { overall: { held: 10, attended: 8, percentage: 80 }, subjects: [] } } };
      }
      return { data: { data: {} } };
    });

    const postSpy = jest.spyOn(API, 'post').mockImplementation(async (url) => {
      if (url.endsWith('/users/login')) {
        return {
          data: {
            data: {
              user: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student' },
              accessToken: 'tok123',
            },
          },
        };
      }
      return { data: { data: {} } };
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const linkNodes = tree.root.findAll((n) => n.props?.to === '/login');
    expect(linkNodes.length).toBeGreaterThan(0);

    await act(async () => {
      const pressable = linkNodes[0].find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const inputs = tree.root.findAll((n) => typeof n.props?.onChangeText === 'function');
    const idInput = inputs.find((i) => i.props.placeholder === 'yourname or 10-digit mobile');
    const pwInput = inputs.find((i) => i.props.placeholder === 'Enter your password');
    expect(idInput).toBeTruthy();
    expect(pwInput).toBeTruthy();

    await act(async () => {
      idInput.props.onChangeText('saurav');
      pwInput.props.onChangeText('secret123');
    });

    const buttons = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityRole === 'button'
    );
    const submitBtn = buttons.find((b) =>
      b.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c.includes('Log in'))).length > 0
    );
    expect(submitBtn).toBeTruthy();

    await act(async () => {
      await submitBtn.props.onPress();
    });
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    expect(postSpy).toHaveBeenCalledWith('/api/v1/users/login', {
      identifier: 'saurav',
      password: 'secret123',
    });
    expect(errors).toEqual([]);

    await act(async () => {
      tree.unmount();
    });
  }, 20000);
});

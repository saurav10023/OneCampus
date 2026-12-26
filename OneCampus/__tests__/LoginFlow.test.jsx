/* eslint-env jest */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API, { clearSession, getApiBaseUrl, getSavedAccounts, saveLoginAccount } from '@/api/axios';
import App from '../App';

describe('Login and Dashboard flow', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    clearSession();
    await AsyncStorage.clear();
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
    const idInput = inputs.find((i) => i.props.placeholder === 'Username or 10-digit mobile');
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

    // Ensure Fabric style never flips transform between an array and null/undefined across pressed states
    if (typeof submitBtn.props.style === 'function') {
      const pressedStyle = submitBtn.props.style({ pressed: true })[0];
      const releasedStyle = submitBtn.props.style({ pressed: false })[0];
      expect(pressedStyle.transform == null || Array.isArray(pressedStyle.transform)).toBe(true);
      expect(releasedStyle.transform == null || Array.isArray(releasedStyle.transform)).toBe(true);
      expect(Array.isArray(pressedStyle.transform)).toBe(Array.isArray(releasedStyle.transform));
    }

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

    const saved = await getSavedAccounts();
    expect(saved.length).toBe(1);
    expect(saved[0].identifier).toBe('saurav');
    expect(saved[0].fullName).toBe('Saurav');

    await act(async () => {
      tree.unmount();
    });
  }, 20000);

  test('supports one-tap login using saved Android account', async () => {
    await saveLoginAccount({
      identifier: 'saurav',
      password: 'secret123',
      user: { _id: 'u1', username: 'saurav', fullName: 'Saurav Kumar', role: 'student' },
    });

    jest.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url.endsWith('/users/me')) {
        return { data: { data: { _id: 'u1', username: 'saurav', fullName: 'Saurav Kumar', role: 'student' } } };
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
      return { data: { data: { date: '2026-12-09', isToday: true, classes: [], events: [], occurrences: [] } } };
    });

    const postSpy = jest.spyOn(API, 'post').mockResolvedValue({
      data: {
        data: {
          user: { _id: 'u1', username: 'saurav', fullName: 'Saurav Kumar', role: 'student' },
          accessToken: 'tok123',
        },
      },
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const linkNodes = tree.root.findAll((n) => n.props?.to === '/login');
    await act(async () => {
      const pressable = linkNodes[0].find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const oneTapBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        n.props?.accessibilityLabel === 'One-tap log in as Saurav Kumar'
    )[0];
    expect(oneTapBtn).toBeTruthy();

    await act(async () => {
      await oneTapBtn.props.onPress();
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

    await act(async () => {
      tree.unmount();
    });
  }, 20000);

  test('displays error details box on network error and locks API URL to Render without server switcher', async () => {
    jest.spyOn(API, 'get').mockResolvedValue({ data: { data: {} } });
    jest.spyOn(API, 'post').mockRejectedValue({
      message: 'Network Error',
      code: 'ERR_NETWORK',
      config: {
        method: 'post',
        baseURL: 'https://onecampus-0s7c.onrender.com',
        url: '/api/v1/users/login',
      },
      request: {
        _response: 'Failed to connect to onecampus-0s7c.onrender.com',
      },
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const linkNodes = tree.root.findAll((n) => n.props?.to === '/login');
    await act(async () => {
      const pressable = linkNodes[0].find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const inputs = tree.root.findAll((n) => typeof n.props?.onChangeText === 'function');
    const idInput = inputs.find((i) => i.props.placeholder === 'Username or 10-digit mobile');
    const pwInput = inputs.find((i) => i.props.placeholder === 'Enter your password');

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

    await act(async () => {
      await submitBtn.props.onPress();
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const detailsToggle = tree.root
      .findAll((n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityRole === 'button')
      .find((n) => n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c.includes('Show error details'))).length > 0);
    expect(detailsToggle).toBeTruthy();

    await act(async () => {
      detailsToggle.props.onPress();
    });

    const allTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');

    expect(allTexts).toContain('Hide error details');
    expect(allTexts).toContain('ERR_NETWORK');
    expect(allTexts).toContain('POST https://onecampus-0s7c.onrender.com/api/v1/users/login');
    expect(allTexts).toContain('Failed to connect to onecampus-0s7c.onrender.com');
    expect(allTexts).not.toContain('USB / ADB (localhost)');
    expect(tree.root.findAll((n) => n.props?.accessibilityLabel === 'Server settings')).toHaveLength(0);

    expect(getApiBaseUrl()).toBe('https://onecampus-0s7c.onrender.com');

    await act(async () => {
      tree.unmount();
    });
  }, 20000);

  test('redirects after login and from Home to Onboarding when user has 0 setups', async () => {
    jest.spyOn(API, 'post').mockResolvedValue({
      data: {
        data: {
          user: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student' },
          accessToken: 'tok123',
        },
      },
    });

    jest.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url.endsWith('/users/me')) {
        return { data: { data: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student' } } };
      }
      if (url.endsWith('/setup/active')) {
        const err = new Error('Not found');
        err.response = { status: 404 };
        throw err;
      }
      if (url.endsWith('/setup')) {
        return { data: { data: { setups: [] } } };
      }
      return { data: { data: {} } };
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const linkNodes = tree.root.findAll((n) => n.props?.to === '/login');
    await act(async () => {
      const pressable = linkNodes[0].find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const inputs = tree.root.findAll((n) => typeof n.props?.onChangeText === 'function');
    const idInput = inputs.find((i) => i.props.placeholder === 'Username or 10-digit mobile');
    const pwInput = inputs.find((i) => i.props.placeholder === 'Enter your password');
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
    await act(async () => {
      await submitBtn.props.onPress();
    });
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const allTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');

    expect(allTexts).toContain('No active semester setup');
    expect(allTexts).toContain('Create new setup');

    // Pressing "Create new setup" navigates to Onboarding cleanly
    const createBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        n.props?.accessibilityRole === 'button' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'Create new setup')).length > 0
    )[0];
    expect(createBtn).toBeTruthy();
    await act(async () => {
      createBtn.props.onPress();
    });
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const onboardTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');
    expect(onboardTexts).toContain('Set up your semester');
    expect(onboardTexts).toContain('Create setup and continue');

    // Navigating back to Home shows the non-blank navigator instead of blanking out
    const homeLink = tree.root.findAll((n) => n.props?.to === '/')[0];
    await act(async () => {
      const pressable = homeLink.find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const homeTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');
    expect(homeTexts).toContain('No active semester setup');
    expect(homeTexts).toContain('Create new setup');

    await act(async () => {
      tree.unmount();
    });
  }, 20000);

  test('redirects after login and from Home to Setups when user has inactive setups', async () => {
    jest.spyOn(API, 'post').mockResolvedValue({
      data: {
        data: {
          user: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student' },
          accessToken: 'tok123',
        },
      },
    });

    jest.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url.endsWith('/users/me')) {
        return { data: { data: { _id: 'u1', username: 'saurav', fullName: 'Saurav', role: 'student' } } };
      }
      if (url.endsWith('/setup/active')) {
        const err = new Error('Not found');
        err.response = { status: 404 };
        throw err;
      }
      if (url.endsWith('/setup')) {
        return {
          data: {
            data: {
              setups: [
                {
                  _id: 'old1',
                  name: 'Sem 5',
                  status: 'archived',
                  startDate: '2026-01-01',
                  endDate: '2026-05-15',
                },
              ],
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
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const linkNodes = tree.root.findAll((n) => n.props?.to === '/login');
    await act(async () => {
      const pressable = linkNodes[0].find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const inputs = tree.root.findAll((n) => typeof n.props?.onChangeText === 'function');
    const idInput = inputs.find((i) => i.props.placeholder === 'Username or 10-digit mobile');
    const pwInput = inputs.find((i) => i.props.placeholder === 'Enter your password');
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
    await act(async () => {
      await submitBtn.props.onPress();
    });
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const allTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');

    expect(allTexts).toContain('Previous semester archived');
    expect(allTexts).toContain('View archived setups');

    // Pressing "View archived setups" opens Setups showing the archived semester
    const setupsBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        n.props?.accessibilityRole === 'button' &&
        n.findAll((x) => x.children?.some?.((c) => typeof c === 'string' && c === 'View archived setups')).length > 0
    )[0];
    expect(setupsBtn).toBeTruthy();
    await act(async () => {
      setupsBtn.props.onPress();
    });
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const setupsTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');
    expect(setupsTexts).toContain('Your setups');
    expect(setupsTexts).toContain('Previous semester archived');
    expect(setupsTexts).toContain('Sem 5');

    // Navigating back to Home keeps showing the archived recovery navigator instead of blanking
    const homeLink = tree.root.findAll((n) => n.props?.to === '/')[0];
    await act(async () => {
      const pressable = homeLink.find((n) => typeof n.props?.onPress === 'function');
      pressable.props.onPress({ preventDefault: () => {} });
    });
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    const homeTexts = tree.root
      .findAll((n) => Array.isArray(n.children))
      .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
      .join('\n');
    expect(homeTexts).toContain('Previous semester archived');

    await act(async () => {
      tree.unmount();
    });
  }, 20000);
});

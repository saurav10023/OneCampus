import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { OutletDataProvider } from '@/lib/router';
import { AuthContext } from '@/context/AuthContext';
import { usePullToRefresh } from '@/ScrollToTop';
import {
  errMsg,
  getCachedActiveSetup,
  hydrateActiveSetup,
  resolveActiveSetup,
} from '@/api/endpoints';
import { scheduleIdle, subscribeCacheInvalidation } from '@/lib/appCache';
import { Alert, Button, PageSpinner } from '@/components/Ui';
import NoSetupNavigator from '@/components/NoSetupNavigator';

const REVALIDATE_MS = 15000;

const toState = (resolved) => ({
  loading: false,
  setup: resolved?.setup || null,
  noSetup: Boolean(resolved?.noSetup || !resolved?.setup),
  hasSetups: Boolean(resolved?.hasSetups),
  setupsCount: resolved?.setupsCount ?? (resolved?.hasSetups ? 1 : 0),
  archivedCount: resolved?.archivedCount ?? 0,
  activatableCount: resolved?.activatableCount ?? 0,
  error: '',
});

const ActiveSetupRoute = ({ children }) => {
  const user = useContext(AuthContext)?.user;
  const [state, setState] = useState(() => {
    const cached = getCachedActiveSetup();
    return cached
      ? toState(cached)
      : { loading: true, setup: null, noSetup: false, hasSetups: false, setupsCount: 0, archivedCount: 0, activatableCount: 0, error: '' };
  });

  const aliveRef = useRef(true);
  const setupRef = useRef(state.setup);
  const staleInvalidatedRef = useRef(false);
  setupRef.current = state.setup;

  useEffect(() => {
    aliveRef.current = true;
    if (!setupRef.current) {
      hydrateActiveSetup().then((persisted) => {
        if (aliveRef.current && persisted?.setup && !setupRef.current && !staleInvalidatedRef.current) {
          setState(toState(persisted));
        }
      });
    }
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async ({ force = false } = {}) => {
    const freshCached = !force ? getCachedActiveSetup(REVALIDATE_MS) : null;
    if (freshCached?.setup && setupRef.current?._id === freshCached.setup._id) {
      return freshCached.setup;
    }

    try {
      const resolved = await resolveActiveSetup();
      if (!aliveRef.current) return null;
      staleInvalidatedRef.current = false;
      setState(toState(resolved));
      return resolved.setup;
    } catch (e) {
      if (!aliveRef.current) return null;
      // Keep cached setup visible across transient errors unless setup identity was explicitly invalidated.
      if (setupRef.current && !staleInvalidatedRef.current) return setupRef.current;
      setupRef.current = null;
      setState({
        loading: false,
        setup: null,
        noSetup: false,
        hasSetups: false,
        setupsCount: 0,
        archivedCount: 0,
        activatableCount: 0,
        error: errMsg(e, 'Could not load your setups'),
      });
      return null;
    }
  }, []);

  const forceReload = useCallback(() => load({ force: true }), [load]);

  useEffect(() => {
    return subscribeCacheInvalidation((prefix) => {
      if (prefix === '*' || prefix === 'activeSetup') {
        staleInvalidatedRef.current = true;
        if (aliveRef.current) load({ force: true });
      }
    });
  }, [load]);

  useFocusEffect(
    useCallback(() => scheduleIdle(() => load(), 120), [load])
  );

  usePullToRefresh(forceReload);

  if (state.loading && !state.setup && !state.noSetup) {
    return <PageSpinner label="Opening semester" sub="Checking your active setup…" />;
  }

  if (state.noSetup) {
    return (
      <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 14 }}>
        <NoSetupNavigator
          hasSetups={state.hasSetups}
          setupsCount={state.setupsCount}
          archivedCount={state.archivedCount}
          activatableCount={state.activatableCount}
          contextLabel="This screen"
          showHomeLink
          onRefresh={forceReload}
          refreshing={state.loading}
          user={user}
        />
      </View>
    );
  }

  if (state.error || !state.setup) {
    return (
      <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', padding: 16, gap: 14 }}>
        <Alert type="error">{state.error || 'No active setup.'}</Alert>
        <Button
          onPress={() => {
            setState((s) => ({ ...s, loading: true, error: '' }));
            load({ force: true });
          }}
        >
          Try again
        </Button>
      </View>
    );
  }

  return (
    <OutletDataProvider key={state.setup._id} value={{ setup: state.setup, reload: forceReload }}>
      {children}
    </OutletDataProvider>
  );
};

export default ActiveSetupRoute;

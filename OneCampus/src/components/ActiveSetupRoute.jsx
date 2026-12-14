import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Navigate, OutletDataProvider } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import {
  errMsg,
  getCachedActiveSetup,
  hydrateActiveSetup,
  resolveActiveSetup,
} from '@/api/endpoints';
import { Alert, Button, PageSpinner } from '@/components/Ui';

const REVALIDATE_MS = 15000;

const toState = (resolved) => ({
  loading: false,
  setup: resolved?.setup || null,
  redirect: resolved?.noSetup ? resolved.redirectTo : '',
  error: '',
});

const ActiveSetupRoute = ({ children }) => {
  const [state, setState] = useState(() => {
    const cached = getCachedActiveSetup();
    return cached
      ? toState(cached)
      : { loading: true, setup: null, redirect: '', error: '' };
  });

  const aliveRef = useRef(true);
  const setupRef = useRef(state.setup);
  setupRef.current = state.setup;

  useEffect(() => {
    aliveRef.current = true;
    if (!setupRef.current) {
      hydrateActiveSetup().then((persisted) => {
        if (aliveRef.current && persisted?.setup && !setupRef.current) {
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
      setState(toState(resolved));
      return resolved.setup;
    } catch (e) {
      if (!aliveRef.current) return null;
      // If we already rendered a cached setup, keep it visible instead of blanking the screen on a transient error.
      if (setupRef.current) return setupRef.current;
      setState({
        loading: false,
        setup: null,
        redirect: '',
        error: errMsg(e, 'Could not load your setups'),
      });
      return null;
    }
  }, []);

  const forceReload = useCallback(() => load({ force: true }), [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  usePullToRefresh(forceReload);

  if (state.loading && !state.setup && !state.redirect) {
    return <PageSpinner label="Opening semester" sub="Checking your active setup…" />;
  }
  if (state.redirect) return <Navigate to={state.redirect} replace />;

  if (state.error || !state.setup) {
    return (
      <View style={{ padding: 20, gap: 14 }}>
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
    <OutletDataProvider value={{ setup: state.setup, reload: forceReload }}>
      {children}
    </OutletDataProvider>
  );
};

export default ActiveSetupRoute;

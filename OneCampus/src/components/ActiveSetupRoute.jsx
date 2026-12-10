import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Navigate, OutletDataProvider } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { resolveActiveSetup, errMsg } from '@/api/endpoints';
import { Alert, Button, PageSpinner } from '@/components/Ui';

const ActiveSetupRoute = ({ children }) => {
  const [state, setState] = useState({ loading: true, setup: null, redirect: '', error: '' });

  const load = useCallback(async () => {
    try {
      const resolved = await resolveActiveSetup();
      setState({
        loading: false,
        setup: resolved.setup,
        redirect: resolved.noSetup ? resolved.redirectTo : '',
        error: '',
      });
    } catch (e) {
      setState({
        loading: false,
        setup: null,
        redirect: '',
        error: errMsg(e, 'Could not load your setups'),
      });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  usePullToRefresh(load);

  if (state.loading) {
    return <PageSpinner label="Opening semester" sub="Checking your active setup…" />;
  }
  if (state.redirect) return <Navigate to={state.redirect} replace />;

  if (state.error || !state.setup) {
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <Alert type="error">{state.error || 'No active setup.'}</Alert>
        <Button
          onPress={() => {
            setState((s) => ({ ...s, loading: true }));
            load();
          }}
        >
          Try again
        </Button>
      </View>
    );
  }

  return (
    <OutletDataProvider value={{ setup: state.setup, reload: load }}>
      {children}
    </OutletDataProvider>
  );
};

export default ActiveSetupRoute;

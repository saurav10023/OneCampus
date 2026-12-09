import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Navigate, OutletDataProvider } from '@/lib/router';
import { setupsApi, errMsg } from '@/api/endpoints';
import { Alert, Button, PageSpinner } from '@/components/Ui';

const ActiveSetupRoute = ({ children }) => {
  const [state, setState] = useState({ loading: true, setup: null, redirect: '', error: '' });

  const load = useCallback(async () => {
    try {
      const setup = await setupsApi.active();
      setState({ loading: false, setup, redirect: '', error: '' });
    } catch (e) {
      if (e?.response?.status !== 404) {
        return setState({
          loading: false,
          setup: null,
          redirect: '',
          error: errMsg(e, 'Could not load your setup'),
        });
      }
      try {
        const any = await setupsApi.list();
        setState({
          loading: false,
          setup: null,
          redirect: any.length ? '/setups' : '/onboarding/setup',
          error: '',
        });
      } catch (e2) {
        setState({
          loading: false,
          setup: null,
          redirect: '',
          error: errMsg(e2, 'Could not load your setups'),
        });
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (state.loading) return <PageSpinner />;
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

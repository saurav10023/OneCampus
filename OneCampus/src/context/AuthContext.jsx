import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  loginUser,
  logoutUser,
  fetchCurrentUser,
  getStoredUser,
  clearSession,
  registerUser,
  hydrateSession,
  onSessionExpired,
} from '@/api/axios';
import { warmBackend } from '@/api/warmup';
import { hydrateActiveSetup, resolveActiveSetup } from '@/api/endpoints';
import { hydrateCached } from '@/lib/appCache';
import { hydrateOfflineQueue, flushOfflineQueue } from '@/lib/offlineQueue';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastLoginRestored, setLastLoginRestored] = useState(false);

  const clearUser = useCallback((opts) => {
    clearSession(opts);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const current = await fetchCurrentUser();
      setUser(current || null);
    } catch (error) {
      if (error?.response?.status === 401) {
        clearSession();
        setUser(null);
      } else {
        console.error('Could not refresh user:', error?.response?.status ?? error?.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      await hydrateSession();
      if (!alive) return;
      const cached = getStoredUser();
      if (cached) {
        setUser(cached);
        hydrateActiveSetup().catch(() => {});
        hydrateCached('home:vm').catch(() => {});
        hydrateCached('setups:list:all').catch(() => {});
        hydrateOfflineQueue().catch(() => {});
        refreshUser();
        resolveActiveSetup().catch(() => {});
      } else {
        setLoading(false);
        warmBackend();
      }
    })();

    const unsubscribe = onSessionExpired(clearUser);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [refreshUser, clearUser]);

  const login = useCallback(async (credentials) => {
    const { user: loggedIn, accountRestored } = await loginUser(credentials);
    setLastLoginRestored(accountRestored);
    setUser(loggedIn);
    hydrateOfflineQueue()
      .then(() => flushOfflineQueue())
      .catch(() => {});
    resolveActiveSetup().catch(() => {});
    // Confirm the session token in the background without blocking navigation.
    fetchCurrentUser()
      .then((confirmed) => {
        if (confirmed) setUser(confirmed);
      })
      .catch(() => {});
    return loggedIn;
  }, []);

  const register = useCallback(async (payload) => registerUser(payload), []);

  const logout = useCallback(
    async ({ preserveOfflineData = true } = {}) => {
      try {
        await logoutUser({ preserveOfflineData });
      } catch (error) {
        console.error('Logout error:', error);
      } finally {
        clearUser({ preserveOfflineData });
      }
    },
    [clearUser]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login,
      lastLoginRestored,
      register,
      logout,
      setUser,
      refreshUser,
      loading,
    }),
    [user, login, lastLoginRestored, register, logout, refreshUser, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
};

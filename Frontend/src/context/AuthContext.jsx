import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  loginUser,
  logoutUser,
  fetchCurrentUser,
  getStoredUser,
  clearSession,
  registerUser,
} from "../api/axios";
import { resolveActiveSetup } from "../api/endpoints";

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastLoginRestored, setLastLoginRestored] = useState(false);

  const clearUser = useCallback(() => {
    clearSession();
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
        console.error("Could not refresh user:", error?.response?.status ?? error?.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cached = getStoredUser();

    if (cached) {
      setUser(cached);
      refreshUser();
      resolveActiveSetup().catch(() => {});
    } else {
      setLoading(false);
    }

    window.addEventListener("auth:session-expired", clearUser);

    return () => {
      window.removeEventListener("auth:session-expired", clearUser);
    };
  }, [refreshUser, clearUser]);

  const login = useCallback(async (credentials) => {
    const { user: loggedIn, accountRestored } = await loginUser(credentials);
    setLastLoginRestored(accountRestored);

    try {
      const confirmed = await fetchCurrentUser();
      const finalUser = confirmed || loggedIn;
      setUser(finalUser);
      resolveActiveSetup().catch(() => {});
      return finalUser;
    } catch (error) {
      if (error?.response?.status === 401) {
        clearSession();
        setUser(null);
        throw new Error(
          "You logged in, but the server rejected your session token. " +
            "This is a server setup problem (token not read from the Authorization header, " +
            "or ACCESS_TOKEN_SECRET differs). Please tell the developer."
        );
      }
      setUser(loggedIn);
      return loggedIn;
    }
  }, []);

  const register = useCallback(async (payload) => registerUser(payload), []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      clearUser();
    }
  }, [clearUser]);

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
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
};

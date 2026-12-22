import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getMeApi,
  loginApi,
  logoutApi,
  refreshApi,
  registerApi,
} from '../api/auth.api';
import { setAuthCallbacks } from '../api/axios';
import { clearAccessToken, setAccessToken } from '../api/tokenStore';

export const AuthContext = createContext(null);

export const AUTH_STATUS = {
  INITIALIZING: 'initializing',
  AUTHENTICATED: 'authenticated',
  UNAUTHENTICATED: 'unauthenticated',
};

export function AuthProvider({ children, skipBootstrap = false }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(
    skipBootstrap ? AUTH_STATUS.UNAUTHENTICATED : AUTH_STATUS.INITIALIZING
  );

  const clearSession = useCallback(() => {
    clearAccessToken();
    setUser(null);
    setStatus(AUTH_STATUS.UNAUTHENTICATED);
  }, []);

  useEffect(() => {
    setAuthCallbacks({
      onTokenRefreshed: (refreshedUser) => {
        if (refreshedUser) {
          setUser(refreshedUser);
        }
        setStatus(AUTH_STATUS.AUTHENTICATED);
      },
      onAuthFailure: () => {
        clearSession();
      },
    });

    return () => {
      setAuthCallbacks({});
    };
  }, [clearSession]);

  useEffect(() => {
    if (skipBootstrap) return;

    let cancelled = false;

    async function bootstrapSession() {
      try {
        const refreshed = await refreshApi();
        if (cancelled) return;
        setAccessToken(refreshed.accessToken);
        const me = await getMeApi();
        if (cancelled) return;
        setUser(me.user || refreshed.user);
        setStatus(AUTH_STATUS.AUTHENTICATED);
      } catch {
        if (!cancelled) {
          clearSession();
        }
      }
    }

    bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, [skipBootstrap, clearSession]);

  const login = useCallback(async (credentials) => {
    const data = await loginApi(credentials);
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus(AUTH_STATUS.AUTHENTICATED);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerApi(payload);
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus(AUTH_STATUS.AUTHENTICATED);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isInitializing: status === AUTH_STATUS.INITIALIZING,
      isAuthenticated: status === AUTH_STATUS.AUTHENTICATED,
      login,
      register,
      logout,
      clearSession,
      updateUser,
    }),
    [user, status, login, register, logout, clearSession, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authService from '../services/authService';
import {
  clearStoredAuthToken,
  setStoredAuthToken,
  setUnauthorizedHandler,
} from '../services/api';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [authNotice, setAuthNotice] = useState('');
  const navigate = useNavigate();
  const initializingRef = useRef(true);
  const sessionVersionRef = useRef(0);

  useEffect(() => {
    initializingRef.current = initializing;
  }, [initializing]);

  const forceLogout = useCallback(
    (message = '', shouldRedirect = true) => {
      sessionVersionRef.current += 1;
      clearStoredAuthToken();
      setUser(null);
      if (message) {
        setAuthNotice(message);
      }
      if (shouldRedirect) {
        navigate('/login', { replace: true });
      }
    },
    [navigate]
  );

  useEffect(() => {
    setUnauthorizedHandler(({ code, message, url }) => {
      const isInitialCheck = initializingRef.current && url?.includes('/auth/me');
      if (isInitialCheck) {
        setUser(null);
        return;
      }

      const showNotice = code === 'ACCOUNT_BLOCKED' || code === 'ACCOUNT_DELETED' || code === 'INVALID_TOKEN';
      forceLogout(showNotice ? message : 'Please log in to continue.', true);
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [forceLogout]);

  const refreshSession = useCallback(async () => {
    const requestVersion = sessionVersionRef.current;
    try {
      const data = await authService.fetchCurrentUser();
      if (requestVersion !== sessionVersionRef.current) {
        return null;
      }
      setUser(data.user);
      return data.user;
    } catch {
      // Ignore stale /auth/me failures if login/logout occurred while this request was in flight
      if (requestVersion !== sessionVersionRef.current) {
        return null;
      }
      clearStoredAuthToken();
      setUser(null);
      return null;
    } finally {
      setInitializing(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (credentials) => {
    const data = await authService.loginUser(credentials);
    const loginVersion = ++sessionVersionRef.current;
    if (data?.token) {
      setStoredAuthToken(data.token);
    }
    try {
      const sessionData = await authService.fetchCurrentUser({
        skipUnauthorizedHandler: true,
      });
      if (loginVersion !== sessionVersionRef.current) {
        return { ...data, user: sessionData?.user || data.user };
      }
      const verifiedUser = sessionData?.user || data.user;
      setUser(verifiedUser);
      setAuthNotice('');
      return { ...data, user: verifiedUser };
    } catch (err) {
      if (loginVersion === sessionVersionRef.current) {
        clearStoredAuthToken();
        setUser(null);
      }
      if (err?.response?.status === 401) {
        const code = err?.response?.data?.code;
        if (code === 'ACCOUNT_BLOCKED' || code === 'ACCOUNT_DELETED') {
          throw err;
        }
        const sessionError = new Error(
          err?.response?.data?.message ||
            'Login succeeded, but your session could not be verified. Please try again.'
        );
        sessionError.code = code || 'SESSION_VERIFICATION_FAILED';
        sessionError.response = err.response;
        throw sessionError;
      }
      throw err;
    }
  }, []);

  const register = useCallback(async (payload) => {
    return authService.registerUser(payload);
  }, []);

  const logout = useCallback(async () => {
    sessionVersionRef.current += 1;
    try {
      await authService.logoutUser();
    } catch {
      // Clear local session even if server request fails
    } finally {
      clearStoredAuthToken();
      setUser(null);
      setAuthNotice('');
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice('');
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      initializing,
      authNotice,
      clearAuthNotice,
      login,
      register,
      logout,
      forceLogout,
      refreshSession,
      setUser,
    }),
    [
      user,
      initializing,
      authNotice,
      clearAuthNotice,
      login,
      register,
      logout,
      forceLogout,
      refreshSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

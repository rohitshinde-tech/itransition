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

  useEffect(() => {
    initializingRef.current = initializing;
  }, [initializing]);

  const forceLogout = useCallback(
    (message = '', shouldRedirect = true) => {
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
    try {
      const data = await authService.fetchCurrentUser();
      setUser(data.user);
      return data.user;
    } catch {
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
    if (data?.token) {
      setStoredAuthToken(data.token);
    }
    try {
      const sessionData = await authService.fetchCurrentUser({
        skipUnauthorizedHandler: true,
      });
      const verifiedUser = sessionData?.user || data.user;
      setUser(verifiedUser);
      setAuthNotice('');
      return { ...data, user: verifiedUser };
    } catch (err) {
      clearStoredAuthToken();
      setUser(null);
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

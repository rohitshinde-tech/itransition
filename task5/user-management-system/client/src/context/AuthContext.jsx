import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authService from '../services/authService';
import { setUnauthorizedHandler } from '../services/api';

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
    try {
      const sessionData = await authService.fetchCurrentUser({
        skipUnauthorizedHandler: true,
      });
      const verifiedUser = sessionData?.user || data.user;
      setUser(verifiedUser);
      setAuthNotice('');
      return { ...data, user: verifiedUser };
    } catch (err) {
      setUser(null);
      if (err?.response?.status === 401) {
        const code = err?.response?.data?.code;
        if (code === 'ACCOUNT_BLOCKED' || code === 'ACCOUNT_DELETED') {
          throw err;
        }
        const cookieError = new Error(
          'Login succeeded, but your browser did not keep the session cookie. Allow cookies for this site or configure a same-origin /api proxy and try again.'
        );
        cookieError.code = 'SESSION_COOKIE_BLOCKED';
        cookieError.response = err.response;
        throw cookieError;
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

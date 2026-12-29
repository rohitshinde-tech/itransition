import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import ProtectedRoute from '../components/ProtectedRoute';
import LoginPage from '../pages/LoginPage';
import DashboardPage from '../pages/DashboardPage';
import { useAuth } from '../hooks/useAuth';
import * as authService from '../services/authService';
import api, { clearStoredAuthToken, getStoredAuthToken, setStoredAuthToken } from '../services/api';

const MOCK_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Alice Dev',
  email: 'alice@example.com',
  status: 'ACTIVE',
};

function ProtectedDashboardStub() {
  const { user, logout } = useAuth();
  return (
    <div>
      <h1>Users Table</h1>
      <span data-testid="current-user">{user?.email}</span>
      <button type="button" onClick={logout}>
        Logout
      </button>
    </div>
  );
}

function renderApp(initialEntries = ['/login']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <ProtectedDashboardStub />
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('AuthProvider session verification, Bearer fallback & redirect flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearStoredAuthToken();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearStoredAuthToken();
  });

  test('logs in, stores JWT, attaches Authorization header, verifies /api/auth/me, and clears on logout', async () => {
    const fetchMeSpy = vi
      .spyOn(authService, 'fetchCurrentUser')
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'AUTH_REQUIRED' } } })
      .mockResolvedValueOnce({ success: true, user: MOCK_USER });
    vi.spyOn(authService, 'loginUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
      token: 'jwt-test-token-123',
    });
    const logoutSpy = vi.spyOn(authService, 'logoutUser').mockResolvedValue({ success: true });

    renderApp(['/login']);

    await screen.findByRole('button', { name: /^login$/i });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    expect(await screen.findByText(/users table/i)).toBeInTheDocument();
    expect(screen.getByTestId('current-user')).toHaveTextContent('alice@example.com');
    expect(getStoredAuthToken()).toBe('jwt-test-token-123');
    expect(fetchMeSpy).toHaveBeenLastCalledWith({ skipUnauthorizedHandler: true });

    // Confirm request interceptor attaches Authorization: Bearer <token>
    const requestHandler = api.interceptors.request.handlers[0].fulfilled;
    const reqConfig = requestHandler({ headers: {} });
    expect(reqConfig.headers.Authorization).toBe('Bearer jwt-test-token-123');

    fireEvent.click(screen.getByRole('button', { name: /logout/i }));
    expect(await screen.findByRole('button', { name: /^login$/i })).toBeInTheDocument();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(getStoredAuthToken()).toBe('');
  });

  test('stays on login and clears token if /api/auth/me fails after login', async () => {
    vi.spyOn(authService, 'fetchCurrentUser')
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'AUTH_REQUIRED' } } })
      .mockRejectedValueOnce({
        response: {
          status: 401,
          data: {
            code: 'AUTH_REQUIRED',
            message: 'Authentication required. Please log in to continue.',
          },
        },
      });
    vi.spyOn(authService, 'loginUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
      token: 'jwt-stale-token',
    });

    renderApp(['/login']);

    await screen.findByRole('button', { name: /^login$/i });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    expect(
      await screen.findByText(/authentication required\. please log in to continue/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/users table/i)).not.toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('');
  });

  test('keeps user authenticated on dashboard refresh when /api/auth/me returns 200', async () => {
    setStoredAuthToken('jwt-persisted-token');
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
    });

    renderApp(['/dashboard']);

    expect(await screen.findByText(/users table/i)).toBeInTheDocument();
    expect(screen.getByTestId('current-user')).toHaveTextContent('alice@example.com');
    expect(getStoredAuthToken()).toBe('jwt-persisted-token');
  });

  test('redirects blocked user to login and clears stored token on 401 ACCOUNT_BLOCKED', async () => {
    setStoredAuthToken('jwt-blocked-token');
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
    });

    renderApp(['/dashboard']);
    expect(await screen.findByText(/users table/i)).toBeInTheDocument();

    const rejectedHandler = api.interceptors.response.handlers[0].rejected;
    await act(async () => {
      await expect(
        rejectedHandler({
          config: {
            url: '/users',
            headers: { Authorization: 'Bearer jwt-blocked-token' },
          },
          response: {
            status: 401,
            data: {
              code: 'ACCOUNT_BLOCKED',
              message: 'Your account has been blocked. Contact an administrator for assistance.',
            },
          },
        })
      ).rejects.toBeDefined();
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^login$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/your account has been blocked/i)).toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('');
  });

  test('ignores stale 401 responses sent with an older/empty Authorization header', async () => {
    setStoredAuthToken('jwt-fresh-token');
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
    });

    renderApp(['/dashboard']);
    expect(await screen.findByText(/users table/i)).toBeInTheDocument();

    const rejectedHandler = api.interceptors.response.handlers[0].rejected;
    await act(async () => {
      await expect(
        rejectedHandler({
          config: { url: '/users', headers: { Authorization: 'Bearer jwt-old-token' } },
          response: { status: 401, data: { code: 'AUTH_REQUIRED' } },
        })
      ).rejects.toBeDefined();
    });

    expect(screen.getByText(/users table/i)).toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('jwt-fresh-token');
  });

  test('sets Authorization header using AxiosHeaders-compatible set/get API', () => {
    setStoredAuthToken('jwt-axios-header-token');
    const store = new Map([['Content-Type', 'application/json']]);
    const axiosLikeHeaders = {
      get: (k) => store.get(k),
      set: (k, v) => store.set(k, v),
    };
    const requestHandler = api.interceptors.request.handlers[0].fulfilled;
    requestHandler({ headers: axiosLikeHeaders });
    expect(store.get('Authorization')).toBe('Bearer jwt-axios-header-token');
  });

  test('preserves ACCOUNT_BLOCKED error if user is blocked right after login', async () => {
    vi.spyOn(authService, 'fetchCurrentUser')
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'AUTH_REQUIRED' } } })
      .mockRejectedValueOnce({
        response: {
          status: 401,
          data: {
            code: 'ACCOUNT_BLOCKED',
            message: 'Your account has been blocked.',
          },
        },
      });
    vi.spyOn(authService, 'loginUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
      token: 'jwt-blocked-token',
    });

    renderApp(['/login']);

    await screen.findByRole('button', { name: /^login$/i });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    expect(await screen.findByText(/your account has been blocked/i)).toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('');
  });
});

describe('Real DashboardPage + Axios adapter end-to-end auth flow', () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    clearStoredAuthToken();
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    vi.restoreAllMocks();
    clearStoredAuthToken();
  });

  function renderRealApp(initialEntries = ['/login']) {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );
  }

  test('login -> /api/auth/me -> real DashboardPage GET /api/users sends Bearer token + withCredentials', async () => {
    const capturedRequests = [];
    let loggedIn = false;

    api.defaults.adapter = async (config) => {
      const authHeader =
        typeof config.headers?.get === 'function'
          ? config.headers.get('Authorization')
          : config.headers?.Authorization;
      capturedRequests.push({
        method: config.method,
        url: config.url,
        params: config.params,
        withCredentials: config.withCredentials,
        authorization: authHeader || '',
      });

      const makeRes = (status, data) => ({
        status,
        statusText: status === 200 ? 'OK' : 'Unauthorized',
        headers: { 'content-type': 'application/json' },
        config,
        data,
      });

      if (config.url === '/auth/login') {
        loggedIn = true;
        return makeRes(200, { success: true, user: MOCK_USER, token: 'jwt-real-flow-token' });
      }
      if (config.url === '/auth/me') {
        if (!loggedIn || authHeader !== 'Bearer jwt-real-flow-token') {
          const err = new Error('Unauthorized');
          err.config = config;
          err.response = makeRes(401, {
            success: false,
            code: 'AUTH_REQUIRED',
            message: 'Authentication required. Please log in to continue.',
          });
          throw err;
        }
        return makeRes(200, { success: true, user: MOCK_USER });
      }
      if (config.url === '/users') {
        if (authHeader !== 'Bearer jwt-real-flow-token') {
          const err = new Error('Unauthorized');
          err.config = config;
          err.response = makeRes(401, {
            success: false,
            code: 'AUTH_REQUIRED',
            message: 'Authentication required. Please log in to continue.',
          });
          throw err;
        }
        return makeRes(200, {
          success: true,
          users: [
            MOCK_USER,
            {
              id: '22222222-2222-4222-8222-222222222222',
              name: 'Bob Member',
              email: 'bob@example.com',
              status: 'ACTIVE',
              lastLoginAt: '2026-12-29T10:00:00.000Z',
              createdAt: '2026-12-01T10:00:00.000Z',
            },
          ],
          summary: { total: 2, active: 2, blocked: 0, unverified: 0 },
        });
      }
      if (config.url === '/auth/logout') {
        loggedIn = false;
        return makeRes(200, { success: true, message: 'Logged out.' });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    };

    const view = renderRealApp(['/login']);
    await screen.findByRole('button', { name: /^login$/i });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    expect(await screen.findByText('Bob Member')).toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('jwt-real-flow-token');

    const usersReq = capturedRequests.find((r) => r.url === '/users');
    expect(usersReq).toMatchObject({
      method: 'get',
      url: '/users',
      params: { sortBy: 'lastLoginAt', sortOrder: 'desc' },
      withCredentials: true,
      authorization: 'Bearer jwt-real-flow-token',
    });

    // Simulate page refresh on /dashboard
    view.unmount();
    renderRealApp(['/dashboard']);
    expect(await screen.findByText('Bob Member')).toBeInTheDocument();

    // Logout clears token and redirects to /login
    fireEvent.click(screen.getByRole('button', { name: /logout/i }));
    expect(await screen.findByRole('button', { name: /^login$/i })).toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('');
  });

  test('redirects deleted account on GET /api/users to login with clear message', async () => {
    setStoredAuthToken('jwt-deleted-token');
    api.defaults.adapter = async (config) => {
      const makeRes = (status, data) => ({
        status,
        statusText: status === 200 ? 'OK' : 'Unauthorized',
        headers: { 'content-type': 'application/json' },
        config,
        data,
      });
      if (config.url === '/auth/me') {
        return makeRes(200, { success: true, user: MOCK_USER });
      }
      if (config.url === '/users') {
        const err = new Error('Unauthorized');
        err.config = config;
        err.response = makeRes(401, {
          success: false,
          code: 'ACCOUNT_DELETED',
          message: 'Your account no longer exists. Please register or log in with another account.',
        });
        throw err;
      }
      throw new Error(`Unexpected request: ${config.url}`);
    };

    renderRealApp(['/dashboard']);
    expect(await screen.findByText(/your account no longer exists/i)).toBeInTheDocument();
    expect(getStoredAuthToken()).toBe('');
  });
});

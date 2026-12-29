import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import ProtectedRoute from '../components/ProtectedRoute';
import LoginPage from '../pages/LoginPage';
import { useAuth } from '../hooks/useAuth';
import * as authService from '../services/authService';
import api from '../services/api';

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

describe('AuthProvider session verification & redirect flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('logs in, verifies session via /api/auth/me, renders users table, and logs out', async () => {
    const fetchMeSpy = vi
      .spyOn(authService, 'fetchCurrentUser')
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'AUTH_REQUIRED' } } })
      .mockResolvedValueOnce({ success: true, user: MOCK_USER });
    vi.spyOn(authService, 'loginUser').mockResolvedValue({ success: true, user: MOCK_USER });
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
    expect(fetchMeSpy).toHaveBeenLastCalledWith({ skipUnauthorizedHandler: true });

    fireEvent.click(screen.getByRole('button', { name: /logout/i }));
    expect(await screen.findByRole('button', { name: /^login$/i })).toBeInTheDocument();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  test('stays on login with clear error if browser does not retain session cookie after login', async () => {
    vi.spyOn(authService, 'fetchCurrentUser')
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'AUTH_REQUIRED' } } })
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'AUTH_REQUIRED' } } });
    vi.spyOn(authService, 'loginUser').mockResolvedValue({ success: true, user: MOCK_USER });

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
      await screen.findByText(/did not keep the session cookie/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/users table/i)).not.toBeInTheDocument();
  });

  test('keeps user authenticated on dashboard refresh when /api/auth/me returns 200', async () => {
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
    });

    renderApp(['/dashboard']);

    expect(await screen.findByText(/users table/i)).toBeInTheDocument();
    expect(screen.getByTestId('current-user')).toHaveTextContent('alice@example.com');
  });

  test('redirects blocked user to login with notice when protected request returns 401 ACCOUNT_BLOCKED', async () => {
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue({
      success: true,
      user: MOCK_USER,
    });

    renderApp(['/dashboard']);
    expect(await screen.findByText(/users table/i)).toBeInTheDocument();

    const rejectedHandler = api.interceptors.response.handlers[0].rejected;
    await expect(
      rejectedHandler({
        config: { url: '/users' },
        response: {
          status: 401,
          data: {
            code: 'ACCOUNT_BLOCKED',
            message: 'Your account has been blocked. Contact an administrator for assistance.',
          },
        },
      })
    ).rejects.toBeDefined();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^login$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/your account has been blocked/i)).toBeInTheDocument();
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
    vi.spyOn(authService, 'loginUser').mockResolvedValue({ success: true, user: MOCK_USER });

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
    expect(screen.queryByText(/did not keep the session cookie/i)).not.toBeInTheDocument();
  });
});

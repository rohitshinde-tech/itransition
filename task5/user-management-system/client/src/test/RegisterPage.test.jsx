import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test, vi, beforeEach } from 'vitest';
import RegisterPage from '../pages/RegisterPage';
import { AuthContext } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';

function renderRegisterPage(registerMock) {
  const authValue = {
    user: null,
    isAuthenticated: false,
    initializing: false,
    register: registerMock,
  };

  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthContext.Provider value={authValue}>
          <RegisterPage />
        </AuthContext.Provider>
      </ToastProvider>
    </MemoryRouter>
  );
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Rohit Shinde' } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'rohit@example.com' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'a' } });
  fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'a' } });
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('shows success state when API returns valid { success, message, user } response', async () => {
    const registerMock = vi.fn().mockResolvedValue({
      success: true,
      message: 'Registration successful! You can log in immediately.',
      user: {
        id: '123',
        name: 'Rohit Shinde',
        email: 'rohit@example.com',
        status: 'UNVERIFIED',
      },
      devVerificationUrl: 'http://localhost:5173/verify-email?token=abc',
    });

    renderRegisterPage(registerMock);
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    await waitFor(() => {
      expect(screen.getByText(/rohit@example\.com/i)).toBeInTheDocument();
    });
    expect(registerMock).toHaveBeenCalledWith({
      name: 'Rohit Shinde',
      email: 'rohit@example.com',
      password: 'a',
      confirmPassword: 'a',
    });
    expect(screen.getByRole('link', { name: /verify email now/i })).toHaveAttribute(
      'href',
      'http://localhost:5173/verify-email?token=abc'
    );
  });

  test('handles HTML / missing user response gracefully without crashing on .email', async () => {
    const registerMock = vi.fn().mockResolvedValue('<!doctype html><html></html>');

    renderRegisterPage(registerMock);
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/registration response was incomplete/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/cannot read properties of undefined/i)).not.toBeInTheDocument();
    // Form stays intact so user can retry
    expect(screen.getByLabelText(/email address/i)).toHaveValue('rohit@example.com');
  });

  test('displays server error for duplicate email without crashing', async () => {
    const registerMock = vi.fn().mockRejectedValue({
      response: {
        status: 409,
        data: { message: 'An account with this email address already exists.' },
      },
    });

    renderRegisterPage(registerMock);
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/an account with this email address already exists/i)
      ).toBeInTheDocument();
    });
  });

  test('shows validation errors for missing fields and invalid email', async () => {
    const registerMock = vi.fn();

    renderRegisterPage(registerMock);
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    expect(await screen.findByText(/full name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/email address is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'invalid' } });
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));
    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
  });

  test('shows warning when account is created but verification email fails to send', async () => {
    const registerMock = vi.fn().mockResolvedValue({
      success: true,
      emailSent: false,
      emailStatus: 'failed',
      emailErrorCode: 'ETIMEDOUT',
      message:
        'Registration successful! You can log in immediately, but we could not send the verification email right now.',
      user: {
        id: '123',
        name: 'Rohit Shinde',
        email: 'rohit@example.com',
        status: 'UNVERIFIED',
      },
    });

    renderRegisterPage(registerMock);
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    expect(await screen.findByText(/verification email not delivered/i)).toBeInTheDocument();
    expect(screen.getByText(/ETIMEDOUT/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Unverified/i).length).toBeGreaterThanOrEqual(1);
  });
});

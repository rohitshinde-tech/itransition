import { describe, expect, test, vi, afterEach } from 'vitest';
import api, { resolveApiBaseUrl } from '../services/api';
import {
  registerUser,
  loginUser,
  logoutUser,
  fetchCurrentUser,
  verifyEmailToken,
} from '../services/authService';

describe('resolveApiBaseUrl', () => {
  test('defaults to /api when unset, empty, or root slash', () => {
    expect(resolveApiBaseUrl(undefined)).toBe('/api');
    expect(resolveApiBaseUrl('')).toBe('/api');
    expect(resolveApiBaseUrl('   ')).toBe('/api');
    expect(resolveApiBaseUrl('/')).toBe('/api');
  });

  test('appends /api when production URL omits the prefix', () => {
    expect(resolveApiBaseUrl('https://ums-backend.onrender.com')).toBe(
      'https://ums-backend.onrender.com/api'
    );
    expect(resolveApiBaseUrl('https://ums-backend.onrender.com/')).toBe(
      'https://ums-backend.onrender.com/api'
    );
  });

  test('preserves /api without duplicating it and trims trailing slashes', () => {
    expect(resolveApiBaseUrl('/api')).toBe('/api');
    expect(resolveApiBaseUrl('/api/')).toBe('/api');
    expect(resolveApiBaseUrl('https://ums-backend.onrender.com/api')).toBe(
      'https://ums-backend.onrender.com/api'
    );
    expect(resolveApiBaseUrl('https://ums-backend.onrender.com/api///')).toBe(
      'https://ums-backend.onrender.com/api'
    );
  });

  test('axios client always configures /api baseURL with credentials', () => {
    expect(api.defaults.baseURL).toMatch(/\/api$/i);
    expect(api.defaults.withCredentials).toBe(true);
  });
});

describe('authService API paths', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('sends auth requests to /auth/* paths under the /api baseURL', async () => {
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true } });

    const payload = {
      name: 'Rohit Shinde',
      email: 'rohit@example.com',
      password: 'secret',
      confirmPassword: 'secret',
    };

    await registerUser(payload);
    expect(postSpy).toHaveBeenCalledWith('/auth/register', payload);
    expect(api.getUri({ url: '/auth/register' })).toMatch(/\/api\/auth\/register$/);

    await loginUser({ email: 'rohit@example.com', password: 'secret' });
    expect(postSpy).toHaveBeenCalledWith('/auth/login', {
      email: 'rohit@example.com',
      password: 'secret',
    });

    await logoutUser();
    expect(postSpy).toHaveBeenCalledWith('/auth/logout');

    await verifyEmailToken('tok-1234567890123456');
    expect(postSpy).toHaveBeenCalledWith('/auth/verify-email', { token: 'tok-1234567890123456' });

    await fetchCurrentUser();
    expect(getSpy).toHaveBeenCalledWith('/auth/me', {});
  });
});

describe('api response interceptor', () => {
  const fulfilledHandler = api.interceptors.response.handlers[0].fulfilled;

  test('passes through valid JSON API responses', () => {
    const response = {
      status: 201,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      data: { success: true, user: { email: 'a@b.com' } },
    };

    expect(fulfilledHandler(response)).toBe(response);
  });

  test('rejects HTTP 200 text/html SPA fallback responses cleanly', async () => {
    const response = {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      data: '<!doctype html><html><body>SPA</body></html>',
    };

    await expect(fulfilledHandler(response)).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
      message: expect.stringMatching(/VITE_API_BASE_URL/i),
    });
  });

  test('rejects HTML string response even without content-type header', async () => {
    const response = {
      status: 200,
      headers: {},
      data: '  <!DOCTYPE html><html></html>',
    };

    await expect(fulfilledHandler(response)).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
    });
  });
});

import { describe, expect, test } from 'vitest';
import api from '../services/api';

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

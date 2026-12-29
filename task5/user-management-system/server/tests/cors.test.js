const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');

const PROD_ORIGIN = 'https://user-management-system-frontend-nd32.onrender.com';

describe('CORS configuration', () => {
  const originalOrigins = env.clientOrigins;

  afterEach(() => {
    env.clientOrigins = originalOrigins;
  });

  test('allows OPTIONS preflight from production Render frontend origin without returning 403', async () => {
    const res = await request(app)
      .options('/api/auth/register')
      .set('Origin', PROD_ORIGIN)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type, Authorization');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(PROD_ORIGIN);
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
    expect(res.headers['access-control-allow-credentials']).toBe('true');

    const allowedMethods = String(res.headers['access-control-allow-methods'] || '');
    ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].forEach((method) => {
      expect(allowedMethods).toContain(method);
    });

    const allowedHeaders = String(res.headers['access-control-allow-headers'] || '').toLowerCase();
    expect(allowedHeaders).toContain('content-type');
    expect(allowedHeaders).toContain('authorization');
  });

  test('allows OPTIONS preflight from localhost development origins', async () => {
    for (const devOrigin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
      const res = await request(app)
        .options('/api/auth/register')
        .set('Origin', devOrigin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(devOrigin);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    }
  });

  test('includes CORS headers on actual POST /api/auth/register response for allowed origin', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', PROD_ORIGIN)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.headers['access-control-allow-origin']).toBe(PROD_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  test('normalizes trailing slashes in configured CLIENT_ORIGIN entries', async () => {
    env.clientOrigins = ['https://preview.example.com/'];

    const res = await request(app)
      .options('/api/auth/register')
      .set('Origin', 'https://preview.example.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://preview.example.com');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  test('rejects disallowed origins with 403 CORS_FORBIDDEN', async () => {
    const res = await request(app)
      .options('/api/auth/register')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CORS_FORBIDDEN');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('never allows wildcard origin together with credentials', async () => {
    env.clientOrigins = ['*'];

    const res = await request(app)
      .options('/api/auth/register')
      .set('Origin', 'https://unlisted.example.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
  });

  test('allows non-browser requests without an Origin header', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

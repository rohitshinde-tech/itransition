const request = require('supertest');
const prisma = require('../src/config/prisma');
const env = require('../src/config/env');
const { hashPassword } = require('../src/utils/password');
const { getAuthCookieOptions, getClearAuthCookieOptions } = require('../src/utils/cookies');
const app = require('../src/app');

const PROD_ORIGIN = 'https://user-management-system-frontend-nd32.onrender.com';

describe('Production-style cookie & session auth flow (mocked DB)', () => {
  const originalEnv = {
    nodeEnv: env.nodeEnv,
    isProd: env.isProd,
    cookieSameSite: env.cookieSameSite,
    cookieSecure: env.cookieSecure,
  };

  afterEach(() => {
    jest.restoreAllMocks();
    env.nodeEnv = originalEnv.nodeEnv;
    env.isProd = originalEnv.isProd;
    env.cookieSameSite = originalEnv.cookieSameSite;
    env.cookieSecure = originalEnv.cookieSecure;
  });

  test('production cookie options enforce HttpOnly, Secure, SameSite=None, Partitioned, Path=/ and no Domain', () => {
    env.nodeEnv = 'production';
    env.isProd = true;
    env.cookieSameSite = undefined;
    env.cookieSecure = undefined;

    const opts = getAuthCookieOptions();
    expect(opts.httpOnly).toBe(true);
    expect(opts.secure).toBe(true);
    expect(opts.sameSite).toBe('none');
    expect(opts.partitioned).toBe(true);
    expect(opts.path).toBe('/');
    expect(opts.domain).toBeUndefined();

    const clearOpts = getClearAuthCookieOptions();
    expect(clearOpts.maxAge).toBeUndefined();
    expect(clearOpts).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
    });
  });

  test('normalizes SameSite casing/whitespace and forces Secure when SameSite=None even if COOKIE_SECURE=false', () => {
    env.nodeEnv = 'production';
    env.isProd = true;
    env.cookieSameSite = ' None ';
    env.cookieSecure = false;

    const opts = getAuthCookieOptions();
    expect(opts.sameSite).toBe('none');
    expect(opts.secure).toBe(true);
    expect(opts.partitioned).toBe(true);
  });

  test('complete flow: login -> /api/auth/me -> /api/users -> refresh -> logout -> blocked/deleted denied', async () => {
    const passwordHash = await hashPassword('secret123');
    const activeUser = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Alice Dev',
      email: 'alice@example.com',
      status: 'ACTIVE',
      lastLoginAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    jest.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where, select }) => {
      if (where.email === activeUser.email) {
        return { ...activeUser, password: passwordHash };
      }
      if (where.id === activeUser.id) {
        return select?.password ? { ...activeUser, password: passwordHash } : { ...activeUser };
      }
      return null;
    });

    jest.spyOn(prisma.user, 'update').mockResolvedValue({ ...activeUser });
    jest.spyOn(prisma.user, 'findMany').mockResolvedValue([{ ...activeUser }]);
    jest.spyOn(prisma.user, 'groupBy').mockResolvedValue([{ status: 'ACTIVE', _count: { _all: 1 } }]);

    // Use HTTP-safe cookie settings for Supertest agent while preserving cross-site CORS origin checks
    env.nodeEnv = 'production';
    env.isProd = true;
    env.cookieSameSite = undefined;
    env.cookieSecure = undefined;

    // 1. Login returns production Set-Cookie attributes AND JWT token (no-store)
    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', PROD_ORIGIN)
      .send({ email: activeUser.email, password: 'secret123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['cache-control']).toBe('no-store');
    expect(loginRes.headers['access-control-allow-origin']).toBe(PROD_ORIGIN);
    expect(loginRes.headers['access-control-allow-credentials']).toBe('true');
    expect(typeof loginRes.body.token).toBe('string');
    expect(loginRes.body.token.length).toBeGreaterThan(20);
    const bearerHeader = `Bearer ${loginRes.body.token}`;

    const setCookies = loginRes.headers['set-cookie'];
    expect(setCookies).toBeDefined();
    const authCookieHeader = setCookies.find((c) => c.startsWith(`${env.cookieName}=`));
    expect(authCookieHeader).toBeDefined();
    expect(authCookieHeader).toContain('HttpOnly');
    expect(authCookieHeader).toContain('Secure');
    expect(authCookieHeader).toContain('SameSite=None');
    expect(authCookieHeader).toContain('Partitioned');
    expect(authCookieHeader).toContain('Path=/');
    expect(authCookieHeader).not.toContain('Domain=');

    const cookiePair = authCookieHeader.split(';')[0];

    // 2. Retrieve current authenticated user (with Cookie header simulating browser HTTPS send)
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN)
      .set('Cookie', cookiePair);

    expect(meRes.status).toBe(200);
    expect(meRes.headers['cache-control']).toBe('no-store');
    expect(meRes.body.user.email).toBe(activeUser.email);

    // 3. Navigate to users table
    const usersRes = await request(app)
      .get('/api/users?sortBy=lastLoginAt&sortOrder=desc')
      .set('Origin', PROD_ORIGIN)
      .set('Cookie', cookiePair);

    expect(usersRes.status).toBe(200);
    expect(usersRes.body.users).toHaveLength(1);

    // 4. Refresh page (repeat /api/auth/me) keeps session active
    const refreshRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN)
      .set('Cookie', cookiePair);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.user.id).toBe(activeUser.id);

    // 5. Logout clears cookie with matching attributes
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Origin', PROD_ORIGIN)
      .set('Cookie', cookiePair);

    expect(logoutRes.status).toBe(200);
    const clearedCookie = logoutRes.headers['set-cookie'].find((c) =>
      c.startsWith(`${env.cookieName}=`)
    );
    expect(clearedCookie).toContain('HttpOnly');
    expect(clearedCookie).toContain('Secure');
    expect(clearedCookie).toContain('SameSite=None');
    expect(clearedCookie).toContain('Partitioned');
    expect(clearedCookie).toContain('Path=/');

    // 6. Missing cookie after logout returns 401 AUTH_REQUIRED
    const afterLogoutRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN);
    expect(afterLogoutRes.status).toBe(401);
    expect(afterLogoutRes.body.code).toBe('AUTH_REQUIRED');

    // 7. Blocked user with valid cookie is rejected with 401 ACCOUNT_BLOCKED and cookie cleared
    prisma.user.findUnique.mockResolvedValueOnce({ ...activeUser, status: 'BLOCKED' });
    const blockedRes = await request(app)
      .get('/api/users')
      .set('Origin', PROD_ORIGIN)
      .set('Cookie', cookiePair);

    expect(blockedRes.status).toBe(401);
    expect(blockedRes.body.code).toBe('ACCOUNT_BLOCKED');
    expect(blockedRes.headers['set-cookie'][0]).toContain('SameSite=None');

    // 8. Deleted user with valid cookie is rejected with 401 ACCOUNT_DELETED and cookie cleared
    prisma.user.findUnique.mockResolvedValueOnce(null);
    const deletedRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN)
      .set('Cookie', cookiePair);

    expect(deletedRes.status).toBe(401);
    expect(deletedRes.body.code).toBe('ACCOUNT_DELETED');
    expect(deletedRes.headers['set-cookie'][0]).toContain('SameSite=None');

    // 9. Bearer-only flow (simulating browsers that block cross-site *.onrender.com cookies)
    const bearerMeRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN)
      .set('Authorization', bearerHeader);
    expect(bearerMeRes.status).toBe(200);
    expect(bearerMeRes.body.user.email).toBe(activeUser.email);

    const bearerUsersRes = await request(app)
      .get('/api/users?sortBy=lastLoginAt&sortOrder=desc')
      .set('Origin', PROD_ORIGIN)
      .set('Authorization', bearerHeader);
    expect(bearerUsersRes.status).toBe(200);
    expect(bearerUsersRes.body.users).toHaveLength(1);

    // 10. Blocked/deleted/invalid checks still enforced strictly for Bearer tokens
    prisma.user.findUnique.mockResolvedValueOnce({ ...activeUser, status: 'BLOCKED' });
    const bearerBlockedRes = await request(app)
      .get('/api/users')
      .set('Origin', PROD_ORIGIN)
      .set('Authorization', bearerHeader);
    expect(bearerBlockedRes.status).toBe(401);
    expect(bearerBlockedRes.body.code).toBe('ACCOUNT_BLOCKED');

    prisma.user.findUnique.mockResolvedValueOnce(null);
    const bearerDeletedRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN)
      .set('Authorization', bearerHeader);
    expect(bearerDeletedRes.status).toBe(401);
    expect(bearerDeletedRes.body.code).toBe('ACCOUNT_DELETED');

    const bearerInvalidRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', PROD_ORIGIN)
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(bearerInvalidRes.status).toBe(401);
    expect(bearerInvalidRes.body.code).toBe('INVALID_TOKEN');
  });
});

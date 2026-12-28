const request = require('supertest');
const app = require('../src/app');
const { generateVerificationToken } = require('../src/utils/token');
const {
  prisma,
  makeTestEmail,
  cleanupTestUsers,
  disconnectDb,
} = require('./helpers/testDb');

describe('Authentication & Email Verification API', () => {
  beforeEach(async () => {
    await cleanupTestUsers();
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await disconnectDb();
  });

  test('1. Successful registration creates UNVERIFIED user and allows 1-char password', async () => {
    const email = makeTestEmail('reg_ok');
    const res = await request(app).post('/api/auth/register').send({
      name: 'Rohit Sharma',
      email,
      password: 'a',
      confirmPassword: 'a',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.user).toMatchObject({
      name: 'Rohit Sharma',
      email: email.toLowerCase(),
      status: 'UNVERIFIED',
    });
    expect(res.body.user.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.emailVerificationToken).toBeUndefined();
  });

  test('2. Duplicate email registration returns 409', async () => {
    const email = makeTestEmail('dup');
    const first = await request(app).post('/api/auth/register').send({
      name: 'First User',
      email,
      password: 'secret',
      confirmPassword: 'secret',
    });
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/auth/register').send({
      name: 'Second User',
      email,
      password: 'secret',
      confirmPassword: 'secret',
    });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('DUPLICATE_EMAIL');
  });

  test('3. Case-insensitive email uniqueness is enforced', async () => {
    const baseEmail = makeTestEmail('case');
    const upperEmail = baseEmail.toUpperCase();

    const first = await request(app).post('/api/auth/register').send({
      name: 'Case User One',
      email: upperEmail,
      password: 'p',
      confirmPassword: 'p',
    });
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/auth/register').send({
      name: 'Case User Two',
      email: baseEmail.toLowerCase(),
      password: 'p',
      confirmPassword: 'p',
    });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('DUPLICATE_EMAIL');
  });

  test('4. Login with correct credentials succeeds and sets HTTP-only cookie', async () => {
    const email = makeTestEmail('login_ok');
    await request(app).post('/api/auth/register').send({
      name: 'Login User',
      email,
      password: 'mypassword',
      confirmPassword: 'mypassword',
    });

    const res = await request(app).post('/api/auth/login').send({
      email,
      password: 'mypassword',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.lastLoginAt).toBeTruthy();
    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies.some((c) => c.includes('HttpOnly'))).toBe(true);
  });

  test('5. Login with incorrect credentials fails with 401', async () => {
    const email = makeTestEmail('login_bad');
    await request(app).post('/api/auth/register').send({
      name: 'Bad Login User',
      email,
      password: 'correct',
      confirmPassword: 'correct',
    });

    const res = await request(app).post('/api/auth/login').send({
      email,
      password: 'wrong',
    });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  test('6. Blocked user login is rejected with 403', async () => {
    const email = makeTestEmail('login_blocked');
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Blocked User',
      email,
      password: 'secret',
      confirmPassword: 'secret',
    });

    await prisma.user.update({
      where: { id: reg.body.user.id },
      data: { status: 'BLOCKED' },
    });

    const res = await request(app).post('/api/auth/login').send({
      email,
      password: 'secret',
    });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_BLOCKED');
  });

  test('7. Unverified user can log in immediately', async () => {
    const email = makeTestEmail('login_unverified');
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Unverified User',
      email,
      password: 'x',
      confirmPassword: 'x',
    });
    expect(reg.body.user.status).toBe('UNVERIFIED');

    const res = await request(app).post('/api/auth/login').send({
      email,
      password: 'x',
    });

    expect(res.status).toBe(200);
    expect(res.body.user.status).toBe('UNVERIFIED');
  });

  test('8. Protected endpoint rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_REQUIRED');
  });

  test('16. Email verification activates UNVERIFIED account and never activates BLOCKED account', async () => {
    // Part A: UNVERIFIED -> ACTIVE
    const email = makeTestEmail('verify_ok');
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Verify Me',
      email,
      password: 'p',
      confirmPassword: 'p',
    });

    const { rawToken, hashedToken, expiresAt } = generateVerificationToken();
    await prisma.user.update({
      where: { id: reg.body.user.id },
      data: {
        emailVerificationToken: hashedToken,
        emailVerificationExpires: expiresAt,
      },
    });

    const verifyRes = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.user.status).toBe('ACTIVE');

    // Part B: Reusing consumed token fails
    const reuseRes = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(reuseRes.status).toBe(400);

    // Part C: BLOCKED user stays BLOCKED on verification attempt
    const blockedEmail = makeTestEmail('verify_blocked');
    const blockedReg = await request(app).post('/api/auth/register').send({
      name: 'Blocked Verify',
      email: blockedEmail,
      password: 'p',
      confirmPassword: 'p',
    });
    const blockedTok = generateVerificationToken();
    await prisma.user.update({
      where: { id: blockedReg.body.user.id },
      data: {
        status: 'BLOCKED',
        emailVerificationToken: blockedTok.hashedToken,
        emailVerificationExpires: blockedTok.expiresAt,
      },
    });

    const blockedRes = await request(app).get('/api/auth/verify-email').query({ token: blockedTok.rawToken });
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe('ACCOUNT_BLOCKED');

    const dbUser = await prisma.user.findUnique({ where: { id: blockedReg.body.user.id } });
    expect(dbUser.status).toBe('BLOCKED');

    // Part D: Expired token fails cleanly
    const expEmail = makeTestEmail('verify_exp');
    const expReg = await request(app).post('/api/auth/register').send({
      name: 'Expired Verify',
      email: expEmail,
      password: 'p',
      confirmPassword: 'p',
    });
    const expTok = generateVerificationToken();
    await prisma.user.update({
      where: { id: expReg.body.user.id },
      data: {
        emailVerificationToken: expTok.hashedToken,
        emailVerificationExpires: new Date(Date.now() - 60 * 1000),
      },
    });

    const expRes = await request(app).post('/api/auth/verify-email').send({ token: expTok.rawToken });
    expect(expRes.status).toBe(400);
    expect(expRes.body.code).toBe('EXPIRED_VERIFICATION_TOKEN');
  });
});

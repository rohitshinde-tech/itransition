const request = require('supertest');

jest.mock('../src/config/mailer', () => ({
  isSmtpConfigured: jest.fn(),
  getTransporter: jest.fn(),
}));

const prisma = require('../src/config/prisma');
const mailer = require('../src/config/mailer');
const env = require('../src/config/env');
const emailService = require('../src/services/emailService');
const { validateRegisterInput } = require('../src/validators/authValidators');
const app = require('../src/app');

describe('Registration Flow (unit / mocked DB & SMTP)', () => {
  const originalIsProd = env.isProd;
  const originalNodeEnv = env.nodeEnv;
  const originalLogDev = env.logDevVerificationLinks;

  beforeEach(() => {
    jest.clearAllMocks();
    mailer.isSmtpConfigured.mockReturnValue(false);
    mailer.getTransporter.mockReturnValue({
      sendMail: jest.fn().mockResolvedValue({ messageId: 'mock-msg-id' }),
    });
  });

  afterEach(async () => {
    // Drain any queued setImmediate verification emails before restoring env/mocks
    await new Promise((resolve) => setImmediate(resolve));
    jest.restoreAllMocks();
    env.isProd = originalIsProd;
    env.nodeEnv = originalNodeEnv;
    env.logDevVerificationLinks = originalLogDev;
  });

  test('1. Valid registration creates UNVERIFIED user and returns consistent { success, message, user } payload', async () => {
    const createSpy = jest.spyOn(prisma.user, 'create').mockImplementation(async ({ data, select }) => {
      expect(data.status).toBe('UNVERIFIED');
      expect(data.email).toBe('rohit@example.com');
      expect(data.name).toBe('Rohit Shinde');
      expect(data.password).not.toBe('a');
      expect(select.password).toBeUndefined();
      return {
        id: data.id,
        name: data.name,
        email: data.email,
        status: data.status,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });
    const sendMail = jest.fn().mockResolvedValue({ messageId: 'smtp-msg-1' });
    mailer.isSmtpConfigured.mockReturnValue(true);
    mailer.getTransporter.mockReturnValue({ sendMail });

    const res = await request(app).post('/api/auth/register').send({
      name: '  Rohit Shinde  ',
      email: '  Rohit@Example.com  ',
      password: 'a',
      confirmPassword: 'a',
    });

    await new Promise((resolve) => setImmediate(resolve));

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/verification email has been sent/i);
    expect(res.body.user).toMatchObject({
      name: 'Rohit Shinde',
      email: 'rohit@example.com',
      status: 'UNVERIFIED',
    });
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.devVerificationUrl).toBeUndefined();
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rohit@example.com',
      })
    );
  });

  test('2. Duplicate email registration returns 409 DUPLICATE_EMAIL', async () => {
    const dupErr = new Error('Unique constraint failed on the constraint: `User_email_key`');
    dupErr.code = 'P2002';
    jest.spyOn(prisma.user, 'create').mockRejectedValue(dupErr);

    const res = await request(app).post('/api/auth/register').send({
      name: 'Existing User',
      email: 'existing@example.com',
      password: 'secret',
      confirmPassword: 'secret',
    });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      success: false,
      code: 'DUPLICATE_EMAIL',
    });
  });

  test('3. Missing email returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'No Email User',
      password: 'secret',
      confirmPassword: 'secret',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.email).toBeDefined();
  });

  test('4. Missing name returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'noname@example.com',
      password: 'secret',
      confirmPassword: 'secret',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.name).toBeDefined();
  });

  test('5. Missing password returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'No Pass User',
      email: 'nopass@example.com',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.password).toBeDefined();
  });

  test('6. Invalid email format returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Bad Email',
      email: 'not-an-email',
      password: 'secret',
      confirmPassword: 'secret',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.email).toBeDefined();
  });

  test('7. Null or non-object input fails validation cleanly without crashing', async () => {
    expect(() => validateRegisterInput(null)).toThrow(/validation failed/i);

    const arrayRes = await request(app)
      .post('/api/auth/register')
      .send([]);
    expect(arrayRes.status).toBe(400);
    expect(arrayRes.body.code).toBe('VALIDATION_ERROR');
    expect(arrayRes.body.errors.name).toBeDefined();
    expect(arrayRes.body.errors.email).toBeDefined();
    expect(arrayRes.body.errors.password).toBeDefined();

    const nullRes = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('null');
    expect(nullRes.status).toBe(400);
    expect(nullRes.body.code).toBe('INVALID_JSON');
  });

  test('8. SMTP configured sends verification email asynchronously via transporter', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: 'smtp-msg-2' });
    mailer.isSmtpConfigured.mockReturnValue(true);
    mailer.getTransporter.mockReturnValue({ sendMail });

    const info = await emailService.sendVerificationEmail({
      email: 'alice@example.com',
      name: 'Alice',
      token: 'raw-token-123456',
    });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'alice@example.com',
      })
    );
    expect(info.deliveredViaSmtp).toBe(true);
    expect(info.verificationUrl).toBeUndefined();
  });

  test('9. SMTP not configured in development returns and logs verification link (and never logs in production)', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: 'json-msg-1' });
    mailer.isSmtpConfigured.mockReturnValue(false);
    mailer.getTransporter.mockReturnValue({ sendMail });
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});

    // Development mode
    env.isProd = false;
    env.nodeEnv = 'development';
    env.logDevVerificationLinks = true;

    const devInfo = await emailService.sendVerificationEmail({
      email: 'dev@example.com',
      name: 'Dev User',
      token: 'dev-token-123456',
    });

    expect(devInfo.deliveredViaSmtp).toBe(false);
    expect(devInfo.verificationUrl).toContain('/verify-email?token=dev-token-123456');
    expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('[DEV EMAIL]'));

    // Production mode must NOT log verification links even if LOG_DEV_VERIFICATION_LINKS is true
    infoSpy.mockClear();
    env.isProd = true;
    env.nodeEnv = 'production';
    env.logDevVerificationLinks = true;

    await emailService.sendVerificationEmail({
      email: 'prod@example.com',
      name: 'Prod User',
      token: 'secret-prod-token',
    });

    expect(infoSpy).not.toHaveBeenCalled();
  });

  test('10. Registration without SMTP in development includes devVerificationUrl and accurate message', async () => {
    jest.spyOn(prisma.user, 'create').mockImplementation(async ({ data }) => ({
      id: data.id,
      name: data.name,
      email: data.email,
      status: data.status,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    mailer.isSmtpConfigured.mockReturnValue(false);

    env.isProd = false;
    env.nodeEnv = 'development';
    env.logDevVerificationLinks = true;

    const res = await request(app).post('/api/auth/register').send({
      name: 'Dev Signup',
      email: 'devsignup@example.com',
      password: 'x',
      confirmPassword: 'x',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Registration successful! You can log in immediately.');
    expect(res.body.user.email).toBe('devsignup@example.com');
    expect(res.body.devVerificationUrl).toContain('/verify-email?token=');
  });

  test('11. sendVerificationEmail guards against missing payload', async () => {
    await expect(emailService.sendVerificationEmail(undefined)).rejects.toThrow(
      /requires email and token/i
    );
  });

  test('12. Registration does NOT report email sent when SMTP delivery fails and keeps user UNVERIFIED', async () => {
    jest.spyOn(prisma.user, 'create').mockImplementation(async ({ data }) => ({
      id: data.id,
      name: data.name,
      email: data.email,
      status: data.status,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    const smtpTimeoutErr = new Error('Connection timeout');
    smtpTimeoutErr.code = 'ETIMEDOUT';
    mailer.isSmtpConfigured.mockReturnValue(true);
    mailer.getTransporter.mockReturnValue({
      sendMail: jest.fn().mockRejectedValue(smtpTimeoutErr),
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Timeout User',
      email: 'timeout@example.com',
      password: 'secret',
      confirmPassword: 'secret',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.user.status).toBe('UNVERIFIED');
    expect(res.body.emailSent).toBe(false);
    expect(res.body.emailStatus).toBe('failed');
    expect(res.body.emailErrorCode).toBe('ETIMEDOUT');
    expect(res.body.message).not.toMatch(/email has been sent/i);
    expect(res.body.message).toMatch(/could not send the verification email/i);
  });

  test('13. Registration sends via Resend HTTPS API when RESEND_API_KEY is configured and keeps user UNVERIFIED', async () => {
    const { Resend } = require('resend');
    const originalResend = env.resend ? { ...env.resend } : undefined;
    env.resend = {
      apiKey: 're_test_reg_key',
      from: 'User Management System <onboarding@resend.dev>',
    };
    mailer.isSmtpConfigured.mockReturnValue(false);

    jest.spyOn(prisma.user, 'create').mockImplementation(async ({ data }) => ({
      id: data.id,
      name: data.name,
      email: data.email,
      status: data.status,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    const sendSpy = jest
      .spyOn(Resend.prototype, 'post')
      .mockResolvedValue({ data: { id: 'resend-reg-001' }, error: null });

    try {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Resend User',
        email: 'resenduser@example.com',
        password: 'secret',
        confirmPassword: 'secret',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.status).toBe('UNVERIFIED');
      expect(res.body.emailSent).toBe(true);
      expect(res.body.emailStatus).toBe('sent');
      expect(res.body.message).toMatch(/verification email has been sent/i);
      expect(sendSpy).toHaveBeenCalledWith(
        '/emails',
        expect.objectContaining({
          from: 'User Management System <onboarding@resend.dev>',
          to: ['resenduser@example.com'],
        }),
        expect.anything()
      );
    } finally {
      env.resend = originalResend || { apiKey: '', from: '' };
    }
  });
});

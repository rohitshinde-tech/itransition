const nodemailer = require('nodemailer');
const { Resend } = require('resend');
const env = require('../src/config/env');
const mailer = require('../src/config/mailer');
const {
  buildVerificationUrl,
  sendVerificationEmail,
  queueVerificationEmail,
  sanitizeEmailError,
} = require('../src/services/emailService');

function loadFreshEnv(overrides) {
  const saved = {};
  const keys = [
    'NODE_ENV',
    'CLIENT_ORIGIN',
    'CLIENT_APP_URL',
    'RESEND_API_KEY',
    'EMAIL_FROM',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_SECURE',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM',
  ];
  for (const key of keys) {
    saved[key] = process.env[key];
    if (key in overrides) {
      if (overrides[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = overrides[key];
      }
    }
  }

  jest.resetModules();
  // Prevent dotenv from re-reading local server/.env over our explicit test overrides
  jest.doMock('dotenv', () => ({ config: jest.fn() }));
  const freshEnv = require('../src/config/env');

  for (const key of keys) {
    if (saved[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = saved[key];
    }
  }
  jest.dontMock('dotenv');
  return freshEnv;
}

describe('Resend, SMTP & emailService configuration and error handling', () => {
  const originalSmtp = { ...env.smtp };
  const originalResend = env.resend ? { ...env.resend } : undefined;
  const originalEmailFrom = env.emailFrom;
  const originalClientAppUrl = env.clientAppUrl;
  const originalNodeEnv = env.nodeEnv;

  afterEach(() => {
    jest.restoreAllMocks();
    mailer.resetTransporter();
    env.smtp = { ...originalSmtp };
    env.resend = originalResend ? { ...originalResend } : { apiKey: '', from: '' };
    env.emailFrom = originalEmailFrom;
    env.clientAppUrl = originalClientAppUrl;
    env.nodeEnv = originalNodeEnv;
  });

  test('strips spaces from Gmail App Password, trims SMTP values, and replaces placeholder SMTP_FROM', () => {
    const freshEnv = loadFreshEnv({
      NODE_ENV: 'production',
      CLIENT_APP_URL: 'https://user-management-system-frontend-nd32.onrender.com/',
      SMTP_HOST: ' smtp.gmail.com ',
      SMTP_PORT: '587',
      SMTP_SECURE: 'true', // deliberately mismatched for port 587
      SMTP_USER: ' myaccount@gmail.com ',
      SMTP_PASS: ' abcd efgh ijkl mnop ',
      SMTP_FROM: 'User Management System <noreply@example.com>',
    });

    expect(freshEnv.smtp.host).toBe('smtp.gmail.com');
    expect(freshEnv.smtp.port).toBe(587);
    expect(freshEnv.smtp.secure).toBe(false);
    expect(freshEnv.smtp.user).toBe('myaccount@gmail.com');
    expect(freshEnv.smtp.pass).toBe('abcdefghijklmnop');
    expect(freshEnv.smtp.from).toBe('User Management System <myaccount@gmail.com>');
    expect(freshEnv.clientAppUrl).toBe('https://user-management-system-frontend-nd32.onrender.com');
  });

  test('enforces secure=true on SMTP port 465 even if SMTP_SECURE=false', () => {
    const freshEnv = loadFreshEnv({
      NODE_ENV: 'production',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'false',
      SMTP_USER: 'sender@gmail.com',
      SMTP_PASS: 'abcdefghijklmnop',
      SMTP_FROM: 'My App <sender@gmail.com>',
    });

    expect(freshEnv.smtp.port).toBe(465);
    expect(freshEnv.smtp.secure).toBe(true);
    expect(freshEnv.smtp.from).toBe('My App <sender@gmail.com>');
  });

  test('buildVerificationUrl uses deployed frontend URL without double slashes', () => {
    env.clientAppUrl = 'https://user-management-system-frontend-nd32.onrender.com/';
    const url = buildVerificationUrl('tok+123');
    expect(url).toBe(
      'https://user-management-system-frontend-nd32.onrender.com/verify-email?token=tok%2B123'
    );
  });

  test('mailer configures timeouts, IPv4 family, and requireTLS on STARTTLS port 587', () => {
    env.smtp = {
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      user: 'sender@gmail.com',
      pass: 'abcdefghijklmnop',
      from: 'User Management System <sender@gmail.com>',
    };

    const createTransportSpy = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ verify: jest.fn().mockResolvedValue(true) });

    mailer.resetTransporter();
    mailer.getTransporter();

    expect(createTransportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        requireTLS: true,
        family: 4,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      })
    );
  });

  test('verifySmtpConnection reports unconfigured cleanly and verifies when configured', async () => {
    env.smtp = { host: '', port: 587, secure: false, user: '', pass: '', from: '' };
    expect(await mailer.verifySmtpConnection()).toEqual({
      ok: false,
      reason: 'SMTP_NOT_CONFIGURED',
    });

    env.smtp = {
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      user: 'sender@gmail.com',
      pass: 'abcdefghijklmnop',
      from: 'sender@gmail.com',
    };
    const verify = jest.fn().mockResolvedValue(true);
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({ verify });
    mailer.resetTransporter();

    expect(await mailer.verifySmtpConnection()).toEqual({ ok: true });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  test('sanitizeEmailError redacts SMTP password and verification tokens and adds actionable hints', () => {
    env.smtp.pass = 'supersecretapppass';

    const authErr = new Error(
      'Invalid login with supersecretapppass on https://x.test/verify-email?token=raw-secret-token-123'
    );
    authErr.code = 'EAUTH';
    authErr.responseCode = 535;
    authErr.command = 'AUTH PLAIN';

    const sanitizedAuth = sanitizeEmailError(authErr);
    expect(sanitizedAuth.code).toBe('EAUTH');
    expect(sanitizedAuth.responseCode).toBe(535);
    expect(sanitizedAuth.command).toBe('AUTH PLAIN');
    expect(sanitizedAuth.message).not.toContain('supersecretapppass');
    expect(sanitizedAuth.message).not.toContain('raw-secret-token-123');
    expect(sanitizedAuth.message).toContain('[REDACTED]');
    expect(sanitizedAuth.hint).toMatch(/App Password/i);

    const timeoutErr = new Error('Connection timeout');
    timeoutErr.code = 'ETIMEDOUT';
    expect(sanitizeEmailError(timeoutErr).hint).toMatch(/Render Free tier/i);
  });

  test('sendVerificationEmail logs success without token and queueVerificationEmail logs sanitized failure', async () => {
    env.nodeEnv = 'production';
    env.smtp = {
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      user: 'sender@gmail.com',
      pass: 'supersecretapppass',
      from: 'User Management System <sender@gmail.com>',
    };

    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sendMail = jest.fn().mockResolvedValueOnce({ messageId: 'msg-ok-1' });
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail });
    mailer.resetTransporter();

    const okResult = await sendVerificationEmail({
      email: 'alice@example.com',
      name: 'Alice',
      token: 'secret-verify-token-999',
    });
    expect(okResult.deliveredViaSmtp).toBe(true);
    expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('msg-ok-1'));
    expect(infoSpy.mock.calls.flat().join(' ')).not.toContain('secret-verify-token-999');

    const failErr = new Error('Auth failed for supersecretapppass');
    failErr.code = 'EAUTH';
    sendMail.mockRejectedValueOnce(failErr);

    queueVerificationEmail({
      email: 'bob@example.com',
      name: 'Bob',
      token: 'secret-verify-token-888',
    });
    await new Promise((resolve) => setImmediate(resolve));

    expect(errSpy).toHaveBeenCalledWith(
      '[Email Error] Failed to send verification email:',
      expect.objectContaining({
        code: 'EAUTH',
        hint: expect.stringMatching(/App Password/i),
      })
    );
    expect(JSON.stringify(errSpy.mock.calls)).not.toContain('supersecretapppass');
    expect(JSON.stringify(errSpy.mock.calls)).not.toContain('secret-verify-token-888');
  });

  test('loads RESEND_API_KEY and EMAIL_FROM securely with safe default sender', () => {
    const freshWithCustom = loadFreshEnv({
      NODE_ENV: 'production',
      RESEND_API_KEY: ' "re_test_123456" ',
      EMAIL_FROM: ' "User Management <verify@example.org>" ',
    });
    expect(freshWithCustom.resend.apiKey).toBe('re_test_123456');
    expect(freshWithCustom.resend.from).toBe('User Management <verify@example.org>');
    expect(freshWithCustom.emailFrom).toBe('User Management <verify@example.org>');

    const freshWithDefault = loadFreshEnv({
      NODE_ENV: 'production',
      RESEND_API_KEY: 're_test_default',
      EMAIL_FROM: undefined,
      SMTP_FROM: 'User Management System <noreply@example.com>',
    });
    expect(freshWithDefault.resend.from).toBe(
      'User Management System <onboarding@resend.dev>'
    );
  });

  test('sends verification email via official Resend SDK preserving template and deployed URL', async () => {
    env.nodeEnv = 'production';
    env.clientAppUrl = 'https://user-management-system-frontend-nd32.onrender.com';
    env.resend = {
      apiKey: 're_live_secret_key_xyz',
      from: 'User Management System <onboarding@resend.dev>',
    };
    env.emailFrom = env.resend.from;

    const sendMock = jest.fn().mockResolvedValue({
      data: { id: 'resend-msg-001' },
      error: null,
    });
    jest.spyOn(mailer, 'getResendClient').mockReturnValue({ emails: { send: sendMock } });
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});

    const result = await sendVerificationEmail({
      email: 'pavel@example.com',
      name: 'Pavel',
      token: 'raw-resend-token-456',
    });

    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'User Management System <onboarding@resend.dev>',
        to: ['pavel@example.com'],
        subject: 'Verify your email address — User Management System',
        html: expect.stringContaining(
          'https://user-management-system-frontend-nd32.onrender.com/verify-email?token=raw-resend-token-456'
        ),
        text: expect.stringContaining(
          'https://user-management-system-frontend-nd32.onrender.com/verify-email?token=raw-resend-token-456'
        ),
      })
    );
    expect(result).toEqual({
      messageId: 'resend-msg-001',
      deliveredViaResend: true,
      deliveredViaSmtp: false,
      provider: 'resend',
    });
    expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('resend-msg-001'));
    expect(JSON.stringify(infoSpy.mock.calls)).not.toContain('raw-resend-token-456');
    expect(JSON.stringify(infoSpy.mock.calls)).not.toContain('re_live_secret_key_xyz');
    expect(mailer.getEmailHealthStatus()).toEqual({
      configured: true,
      provider: 'resend',
      transport: 'https',
      status: 'ready',
    });
  });

  test('redacts Resend API key and tokens when Resend returns an error', async () => {
    env.resend = {
      apiKey: 're_super_secret_abc123',
      from: 'User Management System <onboarding@resend.dev>',
    };

    const sendMock = jest.fn().mockResolvedValue({
      data: null,
      error: {
        name: 'validation_error',
        statusCode: 403,
        message:
          'You can only send testing emails to your own email address (key re_super_secret_abc123, https://x.test?token=tok-secret)',
      },
    });
    jest.spyOn(mailer, 'getResendClient').mockReturnValue({ emails: { send: sendMock } });

    let caught;
    try {
      await sendVerificationEmail({
        email: 'other@example.com',
        name: 'Other',
        token: 'tok-secret',
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeDefined();
    expect(caught.code).toBe('validation_error');
    const sanitized = sanitizeEmailError(caught);
    expect(sanitized.responseCode).toBe(403);
    expect(sanitized.message).not.toContain('re_super_secret_abc123');
    expect(sanitized.message).not.toContain('tok-secret');
    expect(sanitized.hint).toMatch(/RESEND_API_KEY/i);
    expect(Resend).toBeDefined();
  });
});

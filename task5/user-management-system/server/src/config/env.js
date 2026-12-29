const dotenv = require('dotenv');

dotenv.config();

function parseBoolean(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

function parseNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

const VALID_SAME_SITE_VALUES = new Set(['lax', 'strict', 'none']);

function parseSameSite(value) {
  if (value === undefined || value === null) return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return undefined;
  return VALID_SAME_SITE_VALUES.has(normalized) ? normalized : undefined;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const DEFAULT_PRODUCTION_FRONTEND_ORIGIN =
  'https://user-management-system-frontend-nd32.onrender.com';
const DEFAULT_DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function normalizeOrigin(origin) {
  if (typeof origin !== 'string') return '';
  return origin.trim().replace(/\/+$/, '');
}

function parseOrigins(rawOrigins) {
  if (!rawOrigins) return [];
  return String(rawOrigins)
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => origin && origin !== '*');
}

const configuredOrigins = parseOrigins(process.env.CLIENT_ORIGIN);
const configuredAppOrigin = normalizeOrigin(process.env.CLIENT_APP_URL);

const clientOrigins = Array.from(
  new Set([
    ...configuredOrigins,
    DEFAULT_PRODUCTION_FRONTEND_ORIGIN,
    ...DEFAULT_DEV_ORIGINS,
    ...(configuredAppOrigin && configuredAppOrigin !== '*' ? [configuredAppOrigin] : []),
  ])
);

function normalizeEnvString(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim().replace(/^["']|["']$/g, '').trim();
}

const smtpHost = normalizeEnvString(process.env.SMTP_HOST);
const smtpPort = parseNumber(process.env.SMTP_PORT, 587);
const smtpUser = normalizeEnvString(process.env.SMTP_USER);
const rawSmtpPass = normalizeEnvString(process.env.SMTP_PASS);
// Google displays 16-char Gmail App Passwords with spaces; strip them for Gmail SMTP auth
const isGmailHost = /gmail\.com$/i.test(smtpHost);
const smtpPass = isGmailHost ? rawSmtpPass.replace(/\s+/g, '') : rawSmtpPass;
// Port 465 uses implicit TLS (secure: true); ports 587 and 2525 use STARTTLS (secure: false)
const smtpSecure =
  smtpPort === 465
    ? true
    : smtpPort === 587 || smtpPort === 2525
      ? false
      : parseBoolean(process.env.SMTP_SECURE, false);
const rawSmtpFrom = normalizeEnvString(process.env.SMTP_FROM);
const isPlaceholderFrom = /@example\.com\s*>?$/i.test(rawSmtpFrom);
const smtpFrom =
  rawSmtpFrom && (!isPlaceholderFrom || !smtpUser)
    ? rawSmtpFrom
    : smtpUser
      ? `User Management System <${smtpUser}>`
      : 'User Management System <noreply@example.com>';

const resendApiKey = normalizeEnvString(process.env.RESEND_API_KEY);
const rawEmailFrom = normalizeEnvString(process.env.EMAIL_FROM);
const emailFrom =
  rawEmailFrom ||
  (rawSmtpFrom && !isPlaceholderFrom ? rawSmtpFrom : '') ||
  (resendApiKey ? 'User Management System <onboarding@resend.dev>' : smtpFrom);

const env = {
  nodeEnv,
  isProd,
  port: parseNumber(process.env.PORT, 5000),
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (isProd ? '' : 'dev-only-jwt-secret-change-me-in-production-32chars'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'auth_token',
  cookieMaxAgeMs: parseNumber(process.env.COOKIE_MAX_AGE_MS, 7 * 24 * 60 * 60 * 1000),
  cookieSameSite: parseSameSite(process.env.COOKIE_SAME_SITE),
  cookieSecure:
    process.env.COOKIE_SECURE !== undefined
      ? parseBoolean(process.env.COOKIE_SECURE, isProd)
      : undefined,
  clientOrigins,
  clientAppUrl:
    configuredAppOrigin ||
    configuredOrigins[0] ||
    (isProd ? DEFAULT_PRODUCTION_FRONTEND_ORIGIN : 'http://localhost:5173'),
  emailVerificationExpiresHours: parseNumber(process.env.EMAIL_VERIFICATION_EXPIRES_HOURS, 24),
  emailFrom,
  resend: {
    apiKey: resendApiKey,
    from: emailFrom,
  },
  smtp: {
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    user: smtpUser,
    pass: smtpPass,
    from: smtpFrom,
  },
  authRateLimitMax: parseNumber(process.env.AUTH_RATE_LIMIT_MAX, 30),
  authRateLimitWindowMs: parseNumber(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  logDevVerificationLinks: parseBoolean(process.env.LOG_DEV_VERIFICATION_LINKS, !isProd),
};

function validateEnv() {
  if (env.isProd) {
    if (!env.jwtSecret || env.jwtSecret.length < 16) {
      throw new Error('JWT_SECRET must be set and at least 16 characters long in production.');
    }
    if (!env.databaseUrl) {
      throw new Error('DATABASE_URL must be set in production.');
    }
  }
}

module.exports = env;
module.exports.validateEnv = validateEnv;

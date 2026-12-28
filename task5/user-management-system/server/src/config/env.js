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

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const rawOrigins = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const clientOrigins = rawOrigins
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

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
  cookieSameSite: process.env.COOKIE_SAME_SITE || undefined,
  cookieSecure:
    process.env.COOKIE_SECURE !== undefined
      ? parseBoolean(process.env.COOKIE_SECURE, isProd)
      : undefined,
  clientOrigins,
  clientAppUrl: process.env.CLIENT_APP_URL || clientOrigins[0] || 'http://localhost:5173',
  emailVerificationExpiresHours: parseNumber(process.env.EMAIL_VERIFICATION_EXPIRES_HOURS, 24),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseNumber(process.env.SMTP_PORT, 587),
    secure: parseBoolean(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'User Management System <noreply@example.com>',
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

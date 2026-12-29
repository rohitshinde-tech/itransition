const env = require('../config/env');

const VALID_SAME_SITE_VALUES = new Set(['lax', 'strict', 'none']);

function getAuthCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  const rawSameSite =
    typeof env.cookieSameSite === 'string'
      ? env.cookieSameSite.trim().toLowerCase()
      : undefined;
  const sameSite = VALID_SAME_SITE_VALUES.has(rawSameSite)
    ? rawSameSite
    : isProd
      ? 'none'
      : 'lax';

  // Browsers always reject SameSite=None cookies unless Secure=true
  const secure =
    sameSite === 'none'
      ? true
      : env.cookieSecure !== undefined
        ? Boolean(env.cookieSecure)
        : isProd;

  const options = {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: env.cookieMaxAgeMs,
  };

  // Enable CHIPS (partitioned cookies) for cross-site HTTPS cookies (e.g. separate *.onrender.com services)
  if (sameSite === 'none' && secure) {
    options.partitioned = true;
  }

  return options;
}

function getClearAuthCookieOptions() {
  const { maxAge, ...options } = getAuthCookieOptions();
  return options;
}

function setAuthCookie(res, token) {
  res.cookie(env.cookieName, token, getAuthCookieOptions());
}

function clearAuthCookie(res) {
  res.clearCookie(env.cookieName, getClearAuthCookieOptions());
}

module.exports = {
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  setAuthCookie,
  clearAuthCookie,
};

const env = require('../config/env');

function getAuthCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  const sameSite = env.cookieSameSite || (isProd ? 'none' : 'lax');
  const secure = env.cookieSecure !== undefined ? env.cookieSecure : isProd || sameSite === 'none';

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: env.cookieMaxAgeMs,
  };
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

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn,
      issuer: 'user-management-system',
      audience: 'user-management-client',
    }
  );
}

function verifyAuthToken(token) {
  return jwt.verify(token, env.jwtSecret, {
    issuer: 'user-management-system',
    audience: 'user-management-client',
  });
}

function generateVerificationToken() {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + env.emailVerificationExpiresHours * 60 * 60 * 1000);
  return { rawToken, hashedToken, expiresAt };
}

function hashVerificationToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

module.exports = {
  signAuthToken,
  verifyAuthToken,
  generateVerificationToken,
  hashVerificationToken,
};

const nodemailer = require('nodemailer');
const env = require('./env');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  if (!isSmtpConfigured()) {
    // Development fallback: JSON transport avoids network failures when SMTP credentials are absent.
    cachedTransporter = nodemailer.createTransport({
      jsonTransport: true,
    });
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });

  return cachedTransporter;
}

module.exports = {
  isSmtpConfigured,
  getTransporter,
};

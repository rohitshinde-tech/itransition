const nodemailer = require('nodemailer');
const env = require('./env');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function resetTransporter() {
  cachedTransporter = null;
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

  const transportOptions = {
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
    // Fail fast with clear timeout errors if outbound SMTP ports are blocked
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    // Prefer IPv4 DNS resolution in cloud containers without IPv6 egress
    family: 4,
  };

  if (!env.smtp.secure && (env.smtp.port === 587 || env.smtp.port === 2525)) {
    transportOptions.requireTLS = true;
  }

  cachedTransporter = nodemailer.createTransport(transportOptions);

  return cachedTransporter;
}

async function verifySmtpConnection() {
  if (!isSmtpConfigured()) {
    return { ok: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const transporter = getTransporter();
  await transporter.verify();
  return { ok: true };
}

module.exports = {
  isSmtpConfigured,
  getTransporter,
  verifySmtpConnection,
  resetTransporter,
};

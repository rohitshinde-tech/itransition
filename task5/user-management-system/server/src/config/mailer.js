const nodemailer = require('nodemailer');
const { Resend } = require('resend');
const env = require('./env');

let cachedTransporter = null;
let cachedResendClient = null;
let lastVerifyStatus = {
  state: 'unverified',
  checkedAt: null,
  errorCode: null,
  errorHint: null,
};

function isResendConfigured() {
  return Boolean(env.resend?.apiKey);
}

function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function getEmailProvider() {
  if (isResendConfigured()) return 'resend';
  if (isSmtpConfigured()) return 'smtp';
  return 'none';
}

function resetResendClient() {
  cachedResendClient = null;
}

function getResendClient() {
  if (!isResendConfigured()) {
    return null;
  }
  if (!cachedResendClient) {
    cachedResendClient = new Resend(env.resend.apiKey);
  }
  return cachedResendClient;
}

function resetTransporter() {
  cachedTransporter = null;
  cachedResendClient = null;
  lastVerifyStatus = {
    state: 'unverified',
    checkedAt: null,
    errorCode: null,
    errorHint: null,
  };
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
    // Fail fast (below the frontend's 15s Axios timeout) if outbound SMTP ports are blocked
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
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
    lastVerifyStatus = {
      state: 'not_configured',
      checkedAt: new Date().toISOString(),
      errorCode: null,
      errorHint: null,
    };
    return { ok: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const transporter = getTransporter();
  try {
    await transporter.verify();
    lastVerifyStatus = {
      state: 'verified',
      checkedAt: new Date().toISOString(),
      errorCode: null,
      errorHint: null,
    };
    return { ok: true };
  } catch (error) {
    const code = error?.code || (error?.responseCode ? String(error.responseCode) : 'SMTP_VERIFY_FAILED');
    let errorHint = null;
    if (code === 'EAUTH' || error?.responseCode === 535 || error?.responseCode === 534) {
      errorHint = 'Gmail requires 2-Step Verification and a 16-character App Password.';
    } else if (code === 'ETIMEDOUT' || code === 'ECONNECTION' || code === 'ENETUNREACH') {
      errorHint = 'Outbound SMTP port blocked/timed out (Render Free tier blocks ports 25, 465, and 587).';
    }
    lastVerifyStatus = {
      state: 'failed',
      checkedAt: new Date().toISOString(),
      errorCode: code,
      errorHint,
    };
    throw error;
  }
}

function getSmtpHealthStatus() {
  const configured = isSmtpConfigured();
  return {
    configured,
    status: configured ? lastVerifyStatus.state : 'not_configured',
    ...(lastVerifyStatus.checkedAt ? { checkedAt: lastVerifyStatus.checkedAt } : {}),
    ...(configured && lastVerifyStatus.errorCode ? { errorCode: lastVerifyStatus.errorCode } : {}),
    ...(configured && lastVerifyStatus.errorHint ? { hint: lastVerifyStatus.errorHint } : {}),
  };
}

function getEmailHealthStatus() {
  if (isResendConfigured()) {
    return {
      configured: true,
      provider: 'resend',
      transport: 'https',
      status: 'ready',
    };
  }

  return {
    provider: isSmtpConfigured() ? 'smtp' : 'none',
    transport: isSmtpConfigured() ? 'smtp' : 'none',
    ...getSmtpHealthStatus(),
  };
}

module.exports = {
  isResendConfigured,
  getResendClient,
  resetResendClient,
  isSmtpConfigured,
  getEmailProvider,
  getTransporter,
  verifySmtpConnection,
  getSmtpHealthStatus,
  getEmailHealthStatus,
  resetTransporter,
};

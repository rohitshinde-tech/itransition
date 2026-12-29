const env = require('../config/env');
const { getTransporter, isSmtpConfigured } = require('../config/mailer');

function sanitizeSecretText(text) {
  let sanitized = String(text || '');
  if (env.smtp.pass) {
    sanitized = sanitized.split(env.smtp.pass).join('[REDACTED]');
    const encodedPass = encodeURIComponent(env.smtp.pass);
    if (encodedPass !== env.smtp.pass) {
      sanitized = sanitized.split(encodedPass).join('[REDACTED]');
    }
  }
  sanitized = sanitized.replace(/([?&]token=)[^&\s"']+/gi, '$1[REDACTED]');
  return sanitized;
}

function sanitizeEmailError(error) {
  const code = error?.code || undefined;
  const responseCode = error?.responseCode || undefined;
  const command = error?.command || undefined;
  const message = sanitizeSecretText(error?.message || 'Unknown email error');

  let hint;
  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    hint =
      'SMTP authentication failed. For Gmail, enable 2-Step Verification and use a 16-character App Password as SMTP_PASS.';
  } else if (code === 'ETIMEDOUT' || code === 'ECONNECTION' || code === 'ENETUNREACH') {
    hint =
      'SMTP connection failed/timed out. Note: Render Free tier blocks outbound SMTP ports 25, 465, and 587; use a paid Render instance or an HTTPS email API (port 443).';
  } else if (code === 'ESOCKET' || /wrong version number|ssl|tls/i.test(message)) {
    hint =
      'SMTP TLS handshake failed. Use SMTP_PORT=465 with SMTP_SECURE=true, or SMTP_PORT=587 with SMTP_SECURE=false.';
  }

  return {
    ...(code ? { code } : {}),
    ...(responseCode ? { responseCode } : {}),
    ...(command ? { command } : {}),
    message,
    ...(hint ? { hint } : {}),
  };
}

function buildVerificationUrl(rawToken) {
  const baseUrl = env.clientAppUrl.replace(/\/+$/, '');
  return `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendVerificationEmail(payload) {
  if (!payload || !payload.email || !payload.token) {
    throw new Error('Verification email requires email and token.');
  }

  const { email, name = 'User', token } = payload;
  const verificationUrl = buildVerificationUrl(token);
  const safeName = escapeHtml(name);
  const expiresHours = env.emailVerificationExpiresHours;

  const mailOptions = {
    from: env.smtp.from,
    to: email,
    subject: 'Verify your email address — User Management System',
    text: [
      `Hello ${name},`,
      '',
      'Thank you for registering with the User Management System.',
      `Please verify your email address by visiting the link below (expires in ${expiresHours} hours):`,
      verificationUrl,
      '',
      'Note: You can log in immediately even before verifying your email.',
      'If you did not create this account, please ignore this email.',
    ].join('\n'),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 8px; background: #ffffff; color: #1f2937;">
        <h2 style="margin-top: 0; color: #0d6efd;">Verify your email address</h2>
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Thank you for registering with the User Management System. Click the button below to confirm your email address and activate your account status.</p>
        <p style="margin: 24px 0;">
          <a href="${verificationUrl}" style="display: inline-block; background: #0d6efd; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 600;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size: 13px; color: #6b7280;">This link will expire in ${expiresHours} hours. If the button does not work, copy and paste this link into your browser:</p>
        <p style="font-size: 13px; word-break: break-all; color: #374151;">${escapeHtml(verificationUrl)}</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
        <p style="font-size: 12px; color: #9ca3af; margin-bottom: 0;">You can still log in while your account is unverified. If you did not create this account, you can safely ignore this message.</p>
      </div>
    `,
  };

  const smtpConfigured = isSmtpConfigured();

  if (!smtpConfigured && env.isProd && env.nodeEnv !== 'test') {
    console.error(
      '[Email Error] SMTP is not configured in production (SMTP_HOST, SMTP_USER, SMTP_PASS required). Verification email was not sent.'
    );
  }

  const transporter = getTransporter();
  const info = await transporter.sendMail(mailOptions);

  if (smtpConfigured && env.nodeEnv !== 'test') {
    console.info(
      `[Email Sent] Verification email sent to ${email} (messageId: ${info.messageId || 'n/a'}).`
    );
  } else if (!smtpConfigured && env.logDevVerificationLinks && !env.isProd && env.nodeEnv !== 'test') {
    console.info(`[DEV EMAIL] SMTP not configured. Verification link for ${email}: ${verificationUrl}`);
  }

  return {
    messageId: info.messageId,
    verificationUrl: !smtpConfigured ? verificationUrl : undefined,
    deliveredViaSmtp: smtpConfigured,
  };
}

function queueVerificationEmail(payload) {
  setImmediate(() => {
    sendVerificationEmail(payload).catch((error) => {
      if (env.nodeEnv !== 'test') {
        const details = sanitizeEmailError(error);
        console.error('[Email Error] Failed to send verification email:', details);
      }
    });
  });
}

module.exports = {
  buildVerificationUrl,
  sendVerificationEmail,
  queueVerificationEmail,
  sanitizeEmailError,
};

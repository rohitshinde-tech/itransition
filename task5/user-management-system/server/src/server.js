const app = require('./app');
const env = require('./config/env');
const { validateEnv } = require('./config/env');
const prisma = require('./config/prisma');
const {
  isResendConfigured,
  isSmtpConfigured,
  verifySmtpConnection,
} = require('./config/mailer');
const { sanitizeEmailError } = require('./services/emailService');
const { getAuthCookieOptions } = require('./utils/cookies');

async function startServer() {
  try {
    validateEnv();

    try {
      await prisma.$connect();
      console.log('Database connection established.');
    } catch (dbError) {
      console.error('Warning: Could not connect to MySQL at startup:', dbError.message);
      console.error('Check DATABASE_URL and ensure MySQL 8 is running.');
    }

    if (!isResendConfigured() && !isSmtpConfigured()) {
      if (env.isProd) {
        console.error(
          '[Email Warning] No email provider configured in production. Set RESEND_API_KEY and EMAIL_FROM (recommended for Render Free tier) or SMTP_HOST/SMTP_USER/SMTP_PASS.'
        );
      } else {
        console.info(
          'No email provider configured (RESEND_API_KEY or SMTP_*). Running in email dev mode (verification links will be logged).'
        );
      }
    }

    const server = app.listen(env.port, () => {
      const cookieOpts = getAuthCookieOptions();
      console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
      console.log(`Allowed CORS origins: ${env.clientOrigins.join(', ')}`);
      console.log(`Verification link base URL (CLIENT_APP_URL): ${env.clientAppUrl}`);
      if (isResendConfigured()) {
        console.info(
          `Email provider: Resend HTTPS API (apiKeySet=true, from=${env.resend.from})`
        );
      } else {
        console.log(
          `SMTP config: host=${env.smtp.host || '(unset)'}, port=${env.smtp.port}, secure=${env.smtp.secure}, userSet=${Boolean(env.smtp.user)}, passSet=${Boolean(env.smtp.pass)}, from=${env.smtp.from}`
        );
      }
      if (env.isProd && /localhost|127\.0\.0\.1/i.test(env.clientAppUrl)) {
        console.warn(
          `Warning: CLIENT_APP_URL is "${env.clientAppUrl}" in production. Verification emails will link to localhost!`
        );
      }
      console.log(
        `Auth cookie options: httpOnly=${cookieOpts.httpOnly}, secure=${cookieOpts.secure}, sameSite=${cookieOpts.sameSite}, partitioned=${Boolean(cookieOpts.partitioned)}, path=${cookieOpts.path}`
      );
      if (env.isProd && cookieOpts.sameSite !== 'none') {
        console.warn(
          `Warning: COOKIE_SAME_SITE is "${cookieOpts.sameSite}" in production. Cross-origin frontends require "none".`
        );
      }

      if (!isResendConfigured() && isSmtpConfigured()) {
        verifySmtpConnection()
          .then(() => {
            console.info(
              `[SMTP] Connection verified successfully (${env.smtp.host}:${env.smtp.port}, secure=${env.smtp.secure}).`
            );
          })
          .catch((smtpError) => {
            console.error('[SMTP Verify Error]', sanitizeEmailError(smtpError));
          });
      }
    });

    const shutdown = async (signal) => {
      console.log(`\n${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

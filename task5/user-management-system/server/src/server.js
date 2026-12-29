const app = require('./app');
const env = require('./config/env');
const { validateEnv } = require('./config/env');
const prisma = require('./config/prisma');
const { isSmtpConfigured } = require('./config/mailer');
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

    if (!isSmtpConfigured()) {
      console.info(
        'SMTP credentials not configured. Running in email dev mode (verification links will be logged).'
      );
    }

    const server = app.listen(env.port, () => {
      const cookieOpts = getAuthCookieOptions();
      console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
      console.log(`Allowed CORS origins: ${env.clientOrigins.join(', ')}`);
      console.log(
        `Auth cookie options: httpOnly=${cookieOpts.httpOnly}, secure=${cookieOpts.secure}, sameSite=${cookieOpts.sameSite}, partitioned=${Boolean(cookieOpts.partitioned)}, path=${cookieOpts.path}`
      );
      if (env.isProd && cookieOpts.sameSite !== 'none') {
        console.warn(
          `Warning: COOKIE_SAME_SITE is "${cookieOpts.sameSite}" in production. Cross-origin frontends require "none".`
        );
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

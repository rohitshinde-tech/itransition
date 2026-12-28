const app = require('./app');
const env = require('./config/env');
const { validateEnv } = require('./config/env');
const prisma = require('./config/prisma');
const { isSmtpConfigured } = require('./config/mailer');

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
      console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
      console.log(`Allowed CORS origins: ${env.clientOrigins.join(', ')}`);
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

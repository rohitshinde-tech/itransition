import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export function sanitizeDatabaseError(error) {
  const raw = typeof error === 'string' ? error : error?.message || 'Unable to connect to MySQL database.';
  return raw.replace(/mysql:\/\/[^\s'"]+/gi, 'mysql://[REDACTED]');
}

export function describePrismaError(error) {
  const code = error?.code;
  switch (code) {
    case 'P1000':
      return 'Database authentication failed (P1000). Check DATABASE_URL credentials.';
    case 'P1001':
      return 'Cannot reach the MySQL/TiDB Cloud database server (P1001). Check host, port, and network/SSL settings.';
    case 'P1002':
      return 'Database connection timed out (P1002). Check database availability and SSL settings.';
    case 'P1003':
      return 'Database does not exist (P1003). Check the database name in DATABASE_URL.';
    case 'P1011':
      return 'TLS/SSL connection error with database (P1011). For TiDB Cloud, ensure ?sslaccept=strict is set.';
    case 'P1012':
      return 'Invalid DATABASE_URL or Prisma configuration (P1012).';
    case 'P2021':
      return 'Database tables are missing (P2021). Run Prisma schema push/migrations against this database.';
    default:
      return sanitizeDatabaseError(error);
  }
}

export async function checkDatabaseHealth() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      code: error?.code || undefined,
      error: describePrismaError(error),
    };
  }
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
}

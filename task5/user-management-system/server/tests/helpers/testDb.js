const prisma = require('../../src/config/prisma');

const TEST_EMAIL_PREFIX = 'test_ums_';

function makeTestEmail(label) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return `${TEST_EMAIL_PREFIX}${label}_${unique}@example.com`;
}

async function cleanupTestUsers() {
  await prisma.user.deleteMany({
    where: {
      email: {
        startsWith: TEST_EMAIL_PREFIX,
      },
    },
  });
}

async function disconnectDb() {
  await prisma.$disconnect();
}

module.exports = {
  prisma,
  TEST_EMAIL_PREFIX,
  makeTestEmail,
  cleanupTestUsers,
  disconnectDb,
};

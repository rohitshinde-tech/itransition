const { getUniqIdValue } = require('../src/utils/getUniqIdValue');
const { hashPassword } = require('../src/utils/password');
const { isUniqueConstraintError } = require('../src/utils/prismaError');
const {
  prisma,
  makeTestEmail,
  cleanupTestUsers,
  disconnectDb,
} = require('./helpers/testDb');

describe('MySQL Database-Level Unique Index & Concurrency', () => {
  beforeEach(async () => {
    await cleanupTestUsers();
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await disconnectDb();
  });

  test('MySQL User table has separate PRIMARY KEY and UNIQUE INDEX on email', async () => {
    const indexes = await prisma.$queryRaw`SHOW INDEX FROM \`User\``;

    const primaryKeyCols = indexes
      .filter((row) => row.Key_name === 'PRIMARY' && Number(row.Non_unique) === 0)
      .map((row) => row.Column_name);

    const uniqueEmailIndex = indexes.find(
      (row) => row.Key_name !== 'PRIMARY' && row.Column_name === 'email' && Number(row.Non_unique) === 0
    );

    expect(primaryKeyCols).toEqual(['id']);
    expect(uniqueEmailIndex).toBeDefined();
    expect(uniqueEmailIndex.Key_name).toBe('User_email_key');
  });

  test('Email column uses a case-insensitive collation', async () => {
    const columns = await prisma.$queryRaw`
      SELECT COLUMN_NAME, COLLATION_NAME
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'User'
        AND COLUMN_NAME = 'email'
    `;

    expect(columns.length).toBe(1);
    expect(columns[0].COLLATION_NAME).toMatch(/_ci$/i);
  });

  test('Concurrent inserts with different email casing allow only one row', async () => {
    const baseEmail = makeTestEmail('race');
    const variants = [
      baseEmail.toLowerCase(),
      baseEmail.toUpperCase(),
      `TEST_UMS_${baseEmail.slice('test_ums_'.length)}`,
    ];
    const hashedPassword = await hashPassword('p');

    const results = await Promise.allSettled(
      variants.map((email) =>
        prisma.user.create({
          data: {
            id: getUniqIdValue(),
            name: 'Race Tester',
            email,
            password: hashedPassword,
            status: 'UNVERIFIED',
          },
        })
      )
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(2);
    for (const r of rejected) {
      expect(isUniqueConstraintError(r.reason)).toBe(true);
    }
  });
});

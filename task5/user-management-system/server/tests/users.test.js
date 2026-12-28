const request = require('supertest');
const app = require('../src/app');
const {
  prisma,
  makeTestEmail,
  cleanupTestUsers,
  disconnectDb,
} = require('./helpers/testDb');

async function createAndLoginUser(label, status = 'UNVERIFIED') {
  const agent = request.agent(app);
  const email = makeTestEmail(label);
  const password = 'p';

  const reg = await agent.post('/api/auth/register').send({
    name: `User ${label}`,
    email,
    password,
    confirmPassword: password,
  });

  if (status !== 'UNVERIFIED') {
    await prisma.user.update({
      where: { id: reg.body.user.id },
      data: { status },
    });
  }

  let loginRes = null;
  if (status !== 'BLOCKED') {
    loginRes = await agent.post('/api/auth/login').send({ email, password });
  }

  return {
    agent,
    email,
    password,
    user: loginRes?.body?.user || reg.body.user,
  };
}

describe('User Management & Auth Middleware API', () => {
  beforeEach(async () => {
    await cleanupTestUsers();
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await disconnectDb();
  });

  test('9. Access is rejected immediately after a logged-in user is blocked by another user', async () => {
    const admin = await createAndLoginUser('admin', 'ACTIVE');
    const victim = await createAndLoginUser('victim', 'ACTIVE');

    // Victim works initially
    const before = await victim.agent.get('/api/users');
    expect(before.status).toBe(200);

    // Admin blocks victim
    const blockRes = await admin.agent
      .patch('/api/users/block')
      .send({ userIds: [victim.user.id] });
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.count).toBe(1);

    // Victim's next protected request must fail with 401
    const after = await victim.agent.get('/api/users');
    expect(after.status).toBe(401);
    expect(after.body.code).toBe('ACCOUNT_BLOCKED');
  });

  test('10. Access is rejected immediately after a logged-in user is deleted by another user', async () => {
    const admin = await createAndLoginUser('admin_del', 'ACTIVE');
    const victim = await createAndLoginUser('victim_del', 'ACTIVE');

    const before = await victim.agent.get('/api/auth/me');
    expect(before.status).toBe(200);

    const delRes = await admin.agent
      .delete('/api/users')
      .send({ userIds: [victim.user.id] });
    expect(delRes.status).toBe(200);
    expect(delRes.body.count).toBe(1);

    const after = await victim.agent.get('/api/users');
    expect(after.status).toBe(401);
    expect(after.body.code).toBe('ACCOUNT_DELETED');
  });

  test('12 & 13. Bulk block and bulk unblock work properly and never activate UNVERIFIED users', async () => {
    const admin = await createAndLoginUser('bulk_admin', 'ACTIVE');
    const targetA = await createAndLoginUser('bulk_a', 'ACTIVE');
    const targetB = await createAndLoginUser('bulk_b', 'ACTIVE');
    const unverified = await createAndLoginUser('bulk_unv', 'UNVERIFIED');

    // Bulk block A and B
    const blockRes = await admin.agent
      .patch('/api/users/block')
      .send({ userIds: [targetA.user.id, targetB.user.id] });
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.count).toBe(2);

    // Attempt bulk unblock on A, B (BLOCKED) and unverified (UNVERIFIED)
    const unblockRes = await admin.agent
      .patch('/api/users/unblock')
      .send({ userIds: [targetA.user.id, targetB.user.id, unverified.user.id] });
    expect(unblockRes.status).toBe(200);
    expect(unblockRes.body.count).toBe(2);
    expect(unblockRes.body.skippedCount).toBe(1);

    const refreshed = await prisma.user.findMany({
      where: { id: { in: [targetA.user.id, targetB.user.id, unverified.user.id] } },
    });
    const byId = Object.fromEntries(refreshed.map((u) => [u.id, u.status]));
    expect(byId[targetA.user.id]).toBe('ACTIVE');
    expect(byId[targetB.user.id]).toBe('ACTIVE');
    expect(byId[unverified.user.id]).toBe('UNVERIFIED');
  });

  test('14. Bulk deletion permanently deletes users and allows re-registration with same email', async () => {
    const admin = await createAndLoginUser('del_admin', 'ACTIVE');
    const user1 = await createAndLoginUser('del_u1', 'ACTIVE');
    const user2 = await createAndLoginUser('del_u2', 'UNVERIFIED');

    const delRes = await admin.agent
      .delete('/api/users')
      .send({ userIds: [user1.user.id, user2.user.id] });
    expect(delRes.status).toBe(200);
    expect(delRes.body.count).toBe(2);

    const check = await prisma.user.findUnique({ where: { id: user1.user.id } });
    expect(check).toBeNull();

    // Re-registering deleted user's email succeeds
    const reReg = await request(app).post('/api/auth/register').send({
      name: 'Re-registered User',
      email: user1.email,
      password: 'new',
      confirmPassword: 'new',
    });
    expect(reReg.status).toBe(201);
  });

  test('15. Delete unverified removes only UNVERIFIED accounts and returns count', async () => {
    const admin = await createAndLoginUser('du_admin', 'ACTIVE');
    await createAndLoginUser('du_unv1', 'UNVERIFIED');
    await createAndLoginUser('du_unv2', 'UNVERIFIED');
    const blocked = await createAndLoginUser('du_blk', 'BLOCKED');

    const res = await admin.agent.delete('/api/users/unverified');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);

    const remainingBlocked = await prisma.user.findUnique({ where: { id: blocked.user.id } });
    const remainingAdmin = await prisma.user.findUnique({ where: { id: admin.user.id } });
    expect(remainingBlocked).not.toBeNull();
    expect(remainingAdmin).not.toBeNull();
  });

  test('17. Self-blocking blocks the user and invalidates session', async () => {
    const selfUser = await createAndLoginUser('self_block', 'ACTIVE');

    const res = await selfUser.agent
      .patch('/api/users/block')
      .send({ userIds: [selfUser.user.id] });
    expect(res.status).toBe(200);
    expect(res.body.selfAffected).toBe(true);

    const nextReq = await selfUser.agent.get('/api/users');
    expect(nextReq.status).toBe(401);

    const loginAgain = await request(app).post('/api/auth/login').send({
      email: selfUser.email,
      password: selfUser.password,
    });
    expect(loginAgain.status).toBe(403);
  });

  test('18. Self-deletion permanently deletes the user and invalidates session', async () => {
    const selfUser = await createAndLoginUser('self_del', 'ACTIVE');

    const res = await selfUser.agent
      .delete('/api/users')
      .send({ userIds: [selfUser.user.id] });
    expect(res.status).toBe(200);
    expect(res.body.selfAffected).toBe(true);

    const dbRecord = await prisma.user.findUnique({ where: { id: selfUser.user.id } });
    expect(dbRecord).toBeNull();

    const nextReq = await selfUser.agent.get('/api/users');
    expect(nextReq.status).toBe(401);
  });
});

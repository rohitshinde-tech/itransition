const prisma = require('../config/prisma');
const { PUBLIC_USER_SELECT } = require('./authService');

async function getUserSummaryCounts() {
  const grouped = await prisma.user.groupBy({
    by: ['status'],
    _count: { _all: true },
  });

  const summary = {
    total: 0,
    active: 0,
    blocked: 0,
    unverified: 0,
  };

  for (const row of grouped) {
    const count = row._count._all;
    summary.total += count;
    if (row.status === 'ACTIVE') summary.active = count;
    if (row.status === 'BLOCKED') summary.blocked = count;
    if (row.status === 'UNVERIFIED') summary.unverified = count;
  }

  return summary;
}

async function listUsers({ search, sortBy, sortOrder }) {
  const where = search
    ? {
        OR: [
          { name: { contains: search } },
          { email: { contains: search } },
        ],
      }
    : undefined;

  const orderBy =
    sortBy === 'lastLoginAt'
      ? [{ lastLoginAt: sortOrder }, { createdAt: 'desc' }]
      : [{ [sortBy]: sortOrder }, { lastLoginAt: 'desc' }];

  const [users, summary] = await Promise.all([
    prisma.user.findMany({
      where,
      select: PUBLIC_USER_SELECT,
      orderBy,
    }),
    getUserSummaryCounts(),
  ]);

  return { users, summary };
}

async function blockUsers(userIds, currentUserId) {
  const result = await prisma.user.updateMany({
    where: {
      id: { in: userIds },
    },
    data: {
      status: 'BLOCKED',
    },
  });

  return {
    count: result.count,
    selfAffected: Boolean(currentUserId && userIds.includes(currentUserId)),
  };
}

async function unblockUsers(userIds) {
  // Only BLOCKED accounts are changed to ACTIVE; UNVERIFIED accounts remain UNVERIFIED.
  const result = await prisma.user.updateMany({
    where: {
      id: { in: userIds },
      status: 'BLOCKED',
    },
    data: {
      status: 'ACTIVE',
    },
  });

  return {
    count: result.count,
    requestedCount: userIds.length,
    skippedCount: Math.max(0, userIds.length - result.count),
  };
}

async function deleteUsers(userIds, currentUserId) {
  const result = await prisma.user.deleteMany({
    where: {
      id: { in: userIds },
    },
  });

  return {
    count: result.count,
    selfAffected: Boolean(currentUserId && userIds.includes(currentUserId)),
  };
}

async function deleteUnverifiedUsers(currentUserId) {
  const currentUserRecord = currentUserId
    ? await prisma.user.findUnique({
        where: { id: currentUserId },
        select: { status: true },
      })
    : null;

  const result = await prisma.user.deleteMany({
    where: {
      status: 'UNVERIFIED',
    },
  });

  return {
    count: result.count,
    selfAffected: currentUserRecord?.status === 'UNVERIFIED',
  };
}

module.exports = {
  getUserSummaryCounts,
  listUsers,
  blockUsers,
  unblockUsers,
  deleteUsers,
  deleteUnverifiedUsers,
};

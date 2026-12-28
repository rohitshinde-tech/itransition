const userService = require('../services/userService');
const {
  validateUserIds,
  validateListUsersQuery,
} = require('../validators/userValidators');
const { clearAuthCookie } = require('../utils/cookies');

async function listUsers(req, res, next) {
  try {
    const query = validateListUsersQuery(req.query);
    const { users, summary } = await userService.listUsers(query);

    return res.status(200).json({
      success: true,
      users,
      summary,
    });
  } catch (error) {
    return next(error);
  }
}

async function blockUsers(req, res, next) {
  try {
    const userIds = validateUserIds(req.body);
    const result = await userService.blockUsers(userIds, req.user.id);

    if (result.selfAffected) {
      clearAuthCookie(res);
    }

    const message =
      result.count === 1
        ? '1 user has been blocked.'
        : `${result.count} users have been blocked.`;

    return res.status(200).json({
      success: true,
      message: result.selfAffected
        ? `${message} Your own account was blocked, so you have been logged out.`
        : message,
      count: result.count,
      selfAffected: result.selfAffected,
    });
  } catch (error) {
    return next(error);
  }
}

async function unblockUsers(req, res, next) {
  try {
    const userIds = validateUserIds(req.body);
    const result = await userService.unblockUsers(userIds);

    let message;
    if (result.count === 0) {
      message = 'No blocked users were updated. Unverified accounts cannot be activated here.';
    } else if (result.skippedCount > 0) {
      message = `${result.count} blocked ${result.count === 1 ? 'user' : 'users'} unblocked. ${result.skippedCount} non-blocked ${result.skippedCount === 1 ? 'account was' : 'accounts were'} left unchanged.`;
    } else {
      message = `${result.count} ${result.count === 1 ? 'user has' : 'users have'} been unblocked.`;
    }

    return res.status(200).json({
      success: true,
      message,
      count: result.count,
      skippedCount: result.skippedCount,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteUsers(req, res, next) {
  try {
    const userIds = validateUserIds(req.body);
    const result = await userService.deleteUsers(userIds, req.user.id);

    if (result.selfAffected) {
      clearAuthCookie(res);
    }

    const message =
      result.count === 1
        ? '1 user has been permanently deleted.'
        : `${result.count} users have been permanently deleted.`;

    return res.status(200).json({
      success: true,
      message: result.selfAffected
        ? `${message} Your own account was deleted, so you have been logged out.`
        : message,
      count: result.count,
      selfAffected: result.selfAffected,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteUnverifiedUsers(req, res, next) {
  try {
    const result = await userService.deleteUnverifiedUsers(req.user.id);

    if (result.selfAffected) {
      clearAuthCookie(res);
    }

    const message =
      result.count === 0
        ? 'No unverified users found to delete.'
        : result.count === 1
        ? '1 unverified user has been permanently deleted.'
        : `${result.count} unverified users have been permanently deleted.`;

    return res.status(200).json({
      success: true,
      message: result.selfAffected
        ? `${message} Your own unverified account was deleted, so you have been logged out.`
        : message,
      count: result.count,
      selfAffected: result.selfAffected,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listUsers,
  blockUsers,
  unblockUsers,
  deleteUsers,
  deleteUnverifiedUsers,
};

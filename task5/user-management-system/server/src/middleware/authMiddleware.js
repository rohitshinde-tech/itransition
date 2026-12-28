const prisma = require('../config/prisma');
const env = require('../config/env');
const { verifyAuthToken } = require('../utils/token');
const { clearAuthCookie } = require('../utils/cookies');

async function authMiddleware(req, res, next) {
  try {
    const token = req.cookies?.[env.cookieName];

    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        message: 'Authentication required. Please log in to continue.',
      });
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch (error) {
      clearAuthCookie(res);
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Your session has expired or is invalid. Please log in again.',
      });
    }

    const userId = payload?.sub;
    if (!userId || typeof userId !== 'string') {
      clearAuthCookie(res);
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid authentication session. Please log in again.',
      });
    }

    // Always verify live user state in MySQL on every protected request
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      clearAuthCookie(res);
      return res.status(401).json({
        success: false,
        code: 'ACCOUNT_DELETED',
        message: 'Your account no longer exists. Please register or log in with another account.',
      });
    }

    if (user.status === 'BLOCKED') {
      clearAuthCookie(res);
      return res.status(401).json({
        success: false,
        code: 'ACCOUNT_BLOCKED',
        message: 'Your account has been blocked. Contact an administrator for assistance.',
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = authMiddleware;

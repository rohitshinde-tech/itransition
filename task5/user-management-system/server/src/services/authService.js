const prisma = require('../config/prisma');
const env = require('../config/env');
const { isSmtpConfigured } = require('../config/mailer');
const { getUniqIdValue } = require('../utils/getUniqIdValue');
const { hashPassword, verifyPassword } = require('../utils/password');
const {
  signAuthToken,
  generateVerificationToken,
  hashVerificationToken,
} = require('../utils/token');
const { AppError } = require('../utils/errors');
const { isUniqueConstraintError } = require('../utils/prismaError');
const { queueVerificationEmail, buildVerificationUrl } = require('./emailService');

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};

async function registerUser({ name, email, password }) {
  const hashedPassword = await hashPassword(password);
  const { rawToken, hashedToken, expiresAt } = generateVerificationToken();

  let user;
  try {
    user = await prisma.user.create({
      data: {
        id: getUniqIdValue(),
        name,
        email,
        password: hashedPassword,
        status: 'UNVERIFIED',
        emailVerificationToken: hashedToken,
        emailVerificationExpires: expiresAt,
      },
      select: PUBLIC_USER_SELECT,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        'An account with this email address already exists.',
        409,
        'DUPLICATE_EMAIL'
      );
    }
    throw error;
  }

  if (!user || !user.email) {
    throw new AppError('Failed to create user account.', 500, 'USER_CREATE_FAILED');
  }

  const smtpConfigured = isSmtpConfigured();

  // Send confirmation email asynchronously so registration returns immediately
  queueVerificationEmail({
    email: user.email,
    name: user.name,
    token: rawToken,
  });

  const result = {
    user,
    emailSentAsync: smtpConfigured,
  };

  // In local development when SMTP is absent, surface the verification URL for easy manual testing
  if (!smtpConfigured && env.logDevVerificationLinks && !env.isProd) {
    result.devVerificationUrl = buildVerificationUrl(rawToken);
  }

  return result;
}

async function loginUser({ email, password }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      ...PUBLIC_USER_SELECT,
      password: true,
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await verifyPassword(password, user.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status === 'BLOCKED') {
    throw new AppError(
      'Your account has been blocked. Please contact an administrator.',
      403,
      'ACCOUNT_BLOCKED'
    );
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
    select: PUBLIC_USER_SELECT,
  });

  const token = signAuthToken(updatedUser);

  return {
    user: updatedUser,
    token,
  };
}

async function verifyEmailToken(rawToken) {
  const hashedToken = hashVerificationToken(rawToken);

  const user = await prisma.user.findFirst({
    where: { emailVerificationToken: hashedToken },
    select: {
      ...PUBLIC_USER_SELECT,
      emailVerificationExpires: true,
    },
  });

  if (!user) {
    throw new AppError(
      'This verification link is invalid or has already been used.',
      400,
      'INVALID_VERIFICATION_TOKEN'
    );
  }

  if (user.emailVerificationExpires && user.emailVerificationExpires < new Date()) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationToken: null,
        emailVerificationExpires: null,
      },
    });
    throw new AppError(
      'This verification link has expired. Please contact an administrator or register again.',
      400,
      'EXPIRED_VERIFICATION_TOKEN'
    );
  }

  // Never change BLOCKED to ACTIVE during email verification
  if (user.status === 'BLOCKED') {
    throw new AppError(
      'Blocked accounts cannot be activated via email verification.',
      403,
      'ACCOUNT_BLOCKED'
    );
  }

  if (user.status === 'ACTIVE') {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationToken: null,
        emailVerificationExpires: null,
      },
    });
    const { emailVerificationExpires, ...safeUser } = user;
    return {
      user: safeUser,
      alreadyVerified: true,
      message: 'Your email address is already verified.',
    };
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      status: 'ACTIVE',
      emailVerificationToken: null,
      emailVerificationExpires: null,
    },
    select: PUBLIC_USER_SELECT,
  });

  return {
    user: updatedUser,
    alreadyVerified: false,
    message: 'Email verified successfully. Your account is now active.',
  };
}

module.exports = {
  PUBLIC_USER_SELECT,
  registerUser,
  loginUser,
  verifyEmailToken,
};

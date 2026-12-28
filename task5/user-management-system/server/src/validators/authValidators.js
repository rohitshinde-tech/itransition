const { AppError } = require('../utils/errors');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateRegisterInput(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const confirmPassword =
    input.confirmPassword !== undefined ? String(input.confirmPassword) : undefined;

  if (!name) {
    errors.name = 'Full name is required.';
  } else if (name.length > 100) {
    errors.name = 'Full name must be 100 characters or fewer.';
  }

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (email.length > 255) {
    errors.email = 'Email address must be 255 characters or fewer.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password || password.length < 1) {
    errors.password = 'Password is required.';
  } else if (password.length > 255) {
    errors.password = 'Password must be 255 characters or fewer.';
  }

  if (confirmPassword !== undefined && confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(errors).length > 0) {
    throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);
  }

  return { name, email, password };
}

function validateLoginInput(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password || password.length < 1) {
    errors.password = 'Password is required.';
  }

  if (Object.keys(errors).length > 0) {
    throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);
  }

  return { email, password };
}

function validateVerifyTokenInput(token) {
  const cleaned = typeof token === 'string' ? token.trim() : '';
  if (!cleaned || cleaned.length < 16 || cleaned.length > 256) {
    throw new AppError('Invalid verification token.', 400, 'INVALID_VERIFICATION_TOKEN');
  }
  return cleaned;
}

module.exports = {
  EMAIL_REGEX,
  validateRegisterInput,
  validateLoginInput,
  validateVerifyTokenInput,
};

const authService = require('../services/authService');
const {
  validateRegisterInput,
  validateLoginInput,
  validateVerifyTokenInput,
} = require('../validators/authValidators');
const { setAuthCookie, clearAuthCookie } = require('../utils/cookies');

async function register(req, res, next) {
  try {
    const validated = validateRegisterInput(req.body);
    const result = await authService.registerUser(validated);

    const payload = {
      success: true,
      message: result.emailSentAsync
        ? 'Registration successful! A verification email has been sent. You can log in immediately.'
        : 'Registration successful! You can log in immediately.',
      user: result.user,
    };

    if (result.devVerificationUrl) {
      payload.devVerificationUrl = result.devVerificationUrl;
    }

    return res.status(201).json(payload);
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const validated = validateLoginInput(req.body);
    const { user, token } = await authService.loginUser(validated);

    setAuthCookie(res, token);
    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      user,
      token,
    });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res) {
  clearAuthCookie(res);
  res.set('Cache-Control', 'no-store');
  return res.status(200).json({
    success: true,
    message: 'You have been logged out successfully.',
  });
}

async function getCurrentUser(req, res) {
  res.set('Cache-Control', 'no-store');
  return res.status(200).json({
    success: true,
    user: req.user,
  });
}

async function verifyEmail(req, res, next) {
  try {
    const rawToken = req.query.token || req.body?.token;
    const token = validateVerifyTokenInput(rawToken);
    const result = await authService.verifyEmailToken(token);

    return res.status(200).json({
      success: true,
      message: result.message,
      alreadyVerified: result.alreadyVerified,
      user: result.user,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  login,
  logout,
  getCurrentUser,
  verifyEmail,
};

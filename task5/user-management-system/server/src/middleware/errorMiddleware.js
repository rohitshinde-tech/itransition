const env = require('../config/env');
const { isUniqueConstraintError } = require('../utils/prismaError');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // CORS origin rejection
  if (err && typeof err.message === 'string' && err.message.startsWith('CORS policy')) {
    return res.status(403).json({
      success: false,
      code: 'CORS_FORBIDDEN',
      message: 'Origin is not allowed by CORS policy.',
    });
  }

  // Invalid JSON body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_JSON',
      message: 'Invalid JSON request body.',
    });
  }

  // Database unique constraint safety net
  if (isUniqueConstraintError(err)) {
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_EMAIL',
      message: 'An account with this email address already exists.',
    });
  }

  // Operational AppError
  if (err && err.isOperational) {
    const payload = {
      success: false,
      code: err.code || 'ERROR',
      message: err.message,
    };
    if (err.details) {
      payload.errors = err.details;
    }
    return res.status(err.statusCode || 500).json(payload);
  }

  // Unexpected errors: log server-side, return safe message
  if (env.nodeEnv !== 'test') {
    console.error('[Unhandled Error]', err);
  }

  return res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred. Please try again later.',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

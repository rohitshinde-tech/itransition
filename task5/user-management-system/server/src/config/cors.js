const env = require('./env');

function normalizeOrigin(origin) {
  if (typeof origin !== 'string') return '';
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

function isOriginAllowed(origin) {
  const normalized = normalizeOrigin(origin);
  if (!normalized || normalized === '*') {
    return false;
  }

  const allowedOrigins = new Set(
    (env.clientOrigins || [])
      .map(normalizeOrigin)
      .filter((entry) => entry && entry !== '*')
  );

  return allowedOrigins.has(normalized);
}

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (curl, Postman, health checks, server-to-server)
    if (!origin) {
      return callback(null, true);
    }

    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS policy does not allow origin: ${origin}`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Set-Cookie'],
  optionsSuccessStatus: 204,
};

module.exports = corsOptions;
module.exports.isOriginAllowed = isOriginAllowed;
module.exports.normalizeOrigin = normalizeOrigin;

const env = require('./env');

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (curl, Postman, health checks, server-to-server)
    if (!origin) {
      return callback(null, true);
    }

    if (env.clientOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS policy does not allow origin: ${origin}`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Set-Cookie'],
};

module.exports = corsOptions;

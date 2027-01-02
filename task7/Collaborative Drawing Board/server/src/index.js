import http from 'http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { config, normalizeOrigin } from './config.js';
import { checkDatabaseHealth, disconnectDatabase } from './db.js';
import { createBoardsRouter } from './routes/boards.js';
import { registerSocketHandlers } from './socket/handlers.js';

const app = express();
const httpServer = http.createServer(app);

app.set('trust proxy', 1);

function isOriginAllowed(origin) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (config.clientOrigins.includes('*')) return true;
  if (config.clientOrigins.includes(normalized)) return true;
  // Allow localhost variants during local development
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized);
}

function corsOriginHandler(origin, callback) {
  if (isOriginAllowed(origin)) return callback(null, true);
  console.warn(
    `[CORS] Rejected origin: "${origin}". Allowed CLIENT_ORIGIN values:`,
    config.clientOrigins
  );
  const error = new Error(`Origin ${origin} is not allowed by CORS.`);
  error.status = 403;
  error.code = 'CORS_ORIGIN_DENIED';
  return callback(error);
}

app.use(
  cors({
    origin: corsOriginHandler,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '5mb' }));

const io = new Server(httpServer, {
  cors: {
    origin: corsOriginHandler,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  maxHttpBufferSize: 5 * 1024 * 1024,
});

io.engine.on('connection_error', (err) => {
  console.warn('[Socket.IO] connection_error:', {
    code: err.code,
    message: err.message,
    origin: err.req?.headers?.origin,
  });
});

async function handleHealthCheck(_req, res) {
  const db = await checkDatabaseHealth();
  const status = db.ok ? 200 : 503;
  res.status(status).json({
    status: db.ok ? 'ok' : 'degraded',
    database: db.ok ? 'connected' : 'disconnected',
    code: db.ok ? undefined : db.code,
    error: db.ok ? undefined : db.error,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

app.get('/', (_req, res) => {
  res.json({
    service: 'SketchSync Collaborative Drawing Board API',
    status: 'running',
    health: '/health',
    boards: '/api/boards',
  });
});

app.get('/health', handleHealthCheck);

const { getOnlineCountByBoard } = registerSocketHandlers(io);

app.use('/api', createBoardsRouter(getOnlineCountByBoard, handleHealthCheck));

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.', code: 'NOT_FOUND' });
});

// Top-level error handler (catches CORS errors and malformed JSON)
app.use((error, _req, res, _next) => {
  if (error?.code === 'CORS_ORIGIN_DENIED') {
    return res.status(403).json({
      error: error.message,
      code: 'CORS_ORIGIN_DENIED',
    });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON request body.',
      code: 'INVALID_JSON',
    });
  }
  console.error('Unhandled server error:', error);
  return res.status(error?.status || 500).json({
    error: error?.message || 'An unexpected server error occurred.',
    code: error?.code || 'INTERNAL_ERROR',
  });
});

httpServer.listen(config.port, '0.0.0.0', async () => {
  console.log(
    `CollabBoard server listening on http://0.0.0.0:${config.port} (NODE_ENV=${config.nodeEnv})`
  );
  console.log('Allowed CLIENT_ORIGIN values:', config.clientOrigins);
  if (!config.databaseUrl) {
    console.error('WARNING: DATABASE_URL is not set.');
  }
  const dbHealth = await checkDatabaseHealth();
  if (dbHealth.ok) {
    console.log('MySQL/TiDB Cloud database connection established.');
  } else {
    console.error(
      'WARNING: Could not connect to database on startup:',
      dbHealth.error
    );
    console.error(
      'Check DATABASE_URL (and ?sslaccept=strict for TiDB Cloud) in environment variables.'
    );
  }
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  io.close();
  httpServer.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

import http from 'http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { config } from './config.js';
import { checkDatabaseHealth, disconnectDatabase } from './db.js';
import { createBoardsRouter } from './routes/boards.js';
import { registerSocketHandlers } from './socket/handlers.js';

const app = express();
const httpServer = http.createServer(app);

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (config.clientOrigins.includes('*')) return true;
  if (config.clientOrigins.includes(origin)) return true;
  // Allow localhost variants during local development
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));

const io = new Server(httpServer, {
  cors: {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  maxHttpBufferSize: 5 * 1024 * 1024,
});

const { getOnlineCountByBoard } = registerSocketHandlers(io);

app.use('/api', createBoardsRouter(getOnlineCountByBoard));

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

httpServer.listen(config.port, async () => {
  console.log(`CollabBoard server listening on http://localhost:${config.port}`);
  const dbHealth = await checkDatabaseHealth();
  if (dbHealth.ok) {
    console.log('MySQL database connection established.');
  } else {
    console.error('WARNING: Could not connect to MySQL on startup:', dbHealth.error);
    console.error('Check server/.env DATABASE_URL and ensure MySQL is running.');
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

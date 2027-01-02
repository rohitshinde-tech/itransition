import { Router } from 'express';
import { checkDatabaseHealth, describePrismaError } from '../db.js';
import {
  createBoard,
  getBoardWithActions,
  listBoards,
  ServiceError,
} from '../services/boardService.js';

export function createBoardsRouter(getOnlineCountByBoard, healthHandler) {
  const router = Router();

  const defaultHealthHandler = async (_req, res) => {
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
  };

  router.get('/health', healthHandler || defaultHealthHandler);

  router.get('/boards', async (_req, res, next) => {
    try {
      const boards = await listBoards();
      const onlineCounts = getOnlineCountByBoard ? getOnlineCountByBoard() : {};
      res.json({
        boards: boards.map((b) => ({
          ...b,
          onlineUsers: onlineCounts[b.id] || 0,
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/boards', async (req, res, next) => {
    try {
      const board = await createBoard({
        name: req.body?.name,
        createdBy: req.body?.createdBy,
      });
      res.status(201).json({ board });
    } catch (error) {
      next(error);
    }
  });

  router.get('/boards/:boardId', async (req, res, next) => {
    try {
      const data = await getBoardWithActions(req.params.boardId);
      const onlineCounts = getOnlineCountByBoard ? getOnlineCountByBoard() : {};
      res.json({
        ...data,
        onlineUsers: onlineCounts[req.params.boardId] || 0,
      });
    } catch (error) {
      next(error);
    }
  });

  router.use((error, _req, res, _next) => {
    if (error instanceof ServiceError) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
      });
    }
    if (
      error?.code?.startsWith?.('P') ||
      error?.name === 'PrismaClientInitializationError'
    ) {
      console.error('Prisma error:', error.code || error.name, error.message);
      return res.status(503).json({
        error: describePrismaError(error),
        code: error.code || 'DATABASE_ERROR',
      });
    }
    console.error('Unhandled API error:', error);
    return res.status(500).json({
      error: 'An unexpected server error occurred.',
      code: 'INTERNAL_ERROR',
    });
  });

  return router;
}

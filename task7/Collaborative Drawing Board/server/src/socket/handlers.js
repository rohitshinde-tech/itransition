import { describePrismaError } from '../db.js';
import {
  applyDrawingAction,
  getBoardWithActions,
  redoUserAction,
  ServiceError,
  undoUserAction,
} from '../services/boardService.js';
import { isValidId, normalizeNickname } from '../utils/validation.js';

const USER_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#059669',
  '#dc2626',
  '#ea580c',
  '#0891b2',
  '#be185d',
  '#4f46e5',
  '#ca8a04',
  '#0d9488',
];

function colorForUserId(userId) {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return USER_COLORS[hash % USER_COLORS.length];
}

function formatSocketError(error) {
  if (error instanceof ServiceError) {
    return { message: error.message, code: error.code };
  }
  if (
    error?.code?.startsWith?.('P') ||
    error?.name === 'PrismaClientInitializationError'
  ) {
    console.error('Prisma socket error:', error.code || error.name, error.message);
    return {
      message: describePrismaError(error),
      code: error.code || 'DATABASE_ERROR',
    };
  }
  console.error('Socket handler error:', error);
  return {
    message: 'An unexpected error occurred while syncing with the board.',
    code: 'INTERNAL_ERROR',
  };
}

export function registerSocketHandlers(io) {
  // boardId -> Map<socketId, { userId, userName, color, joinedAt }>
  const boardPresence = new Map();

  function getRoomUsers(boardId) {
    const members = boardPresence.get(boardId);
    if (!members) return [];
    const byUser = new Map();
    for (const member of members.values()) {
      if (!byUser.has(member.userId)) {
        byUser.set(member.userId, {
          userId: member.userId,
          userName: member.userName,
          color: member.color,
          joinedAt: member.joinedAt,
        });
      }
    }
    return Array.from(byUser.values());
  }

  function getOnlineCountByBoard() {
    const counts = {};
    for (const [boardId] of boardPresence.entries()) {
      counts[boardId] = getRoomUsers(boardId).length;
    }
    return counts;
  }

  function broadcastUsers(boardId) {
    io.to(boardId).emit('board:users', {
      boardId,
      users: getRoomUsers(boardId),
    });
  }

  function leaveCurrentBoard(socket) {
    const previousBoardId = socket.data.boardId;
    if (!previousBoardId) return;

    socket.leave(previousBoardId);
    const members = boardPresence.get(previousBoardId);
    if (members) {
      members.delete(socket.id);
      if (members.size === 0) {
        boardPresence.delete(previousBoardId);
      }
    }

    socket.data.boardId = null;
    socket.data.boardReady = false;
    broadcastUsers(previousBoardId);
  }

  io.on('connection', (socket) => {
    socket.data.boardId = null;
    socket.data.userId = null;
    socket.data.userName = null;
    socket.data.boardReady = false;

    socket.on('board:join', async (payload, callback) => {
      const ack = typeof callback === 'function' ? callback : () => {};
      try {
        const { boardId, userId, userName } = payload || {};

        if (!isValidId(boardId)) {
          return ack({ ok: false, error: 'Invalid board ID.', code: 'INVALID_BOARD_ID' });
        }
        if (!isValidId(userId)) {
          return ack({ ok: false, error: 'Invalid user ID.', code: 'INVALID_USER_ID' });
        }
        const nickCheck = normalizeNickname(userName);
        if (!nickCheck.valid) {
          return ack({ ok: false, error: nickCheck.error, code: 'INVALID_NICKNAME' });
        }

        // Leave previous board if switching boards
        if (socket.data.boardId && socket.data.boardId !== boardId) {
          leaveCurrentBoard(socket);
        }

        // Load full board state from database BEFORE accepting drawing actions
        const { board, actions } = await getBoardWithActions(boardId);

        socket.data.boardId = boardId;
        socket.data.userId = userId;
        socket.data.userName = nickCheck.value;
        socket.data.boardReady = true;

        socket.join(boardId);

        if (!boardPresence.has(boardId)) {
          boardPresence.set(boardId, new Map());
        }
        boardPresence.get(boardId).set(socket.id, {
          userId,
          userName: nickCheck.value,
          color: colorForUserId(userId),
          joinedAt: new Date().toISOString(),
        });

        const users = getRoomUsers(boardId);
        socket.emit('board:init', { board, actions, users });
        broadcastUsers(boardId);

        return ack({ ok: true, board, actions, users });
      } catch (error) {
        const err = formatSocketError(error);
        socket.emit('board:error', err);
        return ack({ ok: false, error: err.message, code: err.code });
      }
    });

    socket.on('board:leave', (_payload, callback) => {
      const ack = typeof callback === 'function' ? callback : () => {};
      leaveCurrentBoard(socket);
      return ack({ ok: true });
    });

    socket.on('action:draw', async (payload, callback) => {
      const ack = typeof callback === 'function' ? callback : () => {};
      try {
        const boardId = socket.data.boardId;
        if (!boardId || !socket.data.boardReady) {
          return ack({
            ok: false,
            error: 'Please wait until the board finishes loading before drawing.',
            code: 'BOARD_NOT_READY',
          });
        }

        const result = await applyDrawingAction({
          boardId,
          userId: socket.data.userId,
          userName: socket.data.userName,
          actionInput: payload?.action,
        });

        if (!result.duplicate) {
          io.to(boardId).emit('action:created', {
            boardId,
            action: result.action,
            clearedRedoUserId: result.clearedRedoUserId,
          });
        }

        return ack({
          ok: true,
          duplicate: result.duplicate,
          action: result.action,
        });
      } catch (error) {
        const err = formatSocketError(error);
        return ack({ ok: false, error: err.message, code: err.code });
      }
    });

    socket.on('action:undo', async (_payload, callback) => {
      const ack = typeof callback === 'function' ? callback : () => {};
      try {
        const boardId = socket.data.boardId;
        if (!boardId || !socket.data.boardReady) {
          return ack({
            ok: false,
            error: 'Board is still syncing. Please try again in a moment.',
            code: 'BOARD_NOT_READY',
          });
        }

        const result = await undoUserAction({
          boardId,
          userId: socket.data.userId,
        });

        if (!result.changed) {
          return ack({ ok: true, changed: false, message: result.message });
        }

        io.to(boardId).emit('action:updated', {
          boardId,
          action: result.action,
          operation: 'undo',
          performedBy: {
            userId: socket.data.userId,
            userName: socket.data.userName,
          },
        });

        return ack({
          ok: true,
          changed: true,
          action: result.action,
          preservedModifications: result.preservedModifications,
        });
      } catch (error) {
        const err = formatSocketError(error);
        return ack({ ok: false, error: err.message, code: err.code });
      }
    });

    socket.on('action:redo', async (_payload, callback) => {
      const ack = typeof callback === 'function' ? callback : () => {};
      try {
        const boardId = socket.data.boardId;
        if (!boardId || !socket.data.boardReady) {
          return ack({
            ok: false,
            error: 'Board is still syncing. Please try again in a moment.',
            code: 'BOARD_NOT_READY',
          });
        }

        const result = await redoUserAction({
          boardId,
          userId: socket.data.userId,
        });

        if (!result.changed) {
          return ack({ ok: true, changed: false, message: result.message });
        }

        io.to(boardId).emit('action:updated', {
          boardId,
          action: result.action,
          operation: 'redo',
          performedBy: {
            userId: socket.data.userId,
            userName: socket.data.userName,
          },
        });

        return ack({
          ok: true,
          changed: true,
          action: result.action,
        });
      } catch (error) {
        const err = formatSocketError(error);
        return ack({ ok: false, error: err.message, code: err.code });
      }
    });

    socket.on('disconnect', () => {
      leaveCurrentBoard(socket);
    });
  });

  return { getOnlineCountByBoard };
}

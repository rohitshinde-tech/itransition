import { prisma } from '../db.js';
import {
  ACTION_TYPES,
  formatActionTitle,
  reconstructBoardElements,
  serializeAction,
  validateIncomingAction,
} from '../engine/boardEngine.js';
import { isValidId, normalizeBoardName, normalizeNickname } from '../utils/validation.js';

export class ServiceError extends Error {
  constructor(message, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.code = code;
  }
}

export async function listBoards() {
  const boards = await prisma.board.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          actions: {
            where: { isUndone: false },
          },
        },
      },
    },
  });

  return boards.map((board) => ({
    id: board.id,
    name: board.name,
    createdBy: board.createdBy,
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
    activeActionCount: board._count.actions,
  }));
}

export async function createBoard({ name, createdBy }) {
  const nameCheck = normalizeBoardName(name);
  if (!nameCheck.valid) {
    throw new ServiceError(nameCheck.error, 400, 'INVALID_BOARD_NAME');
  }

  let creator = 'Anonymous';
  if (createdBy !== undefined && createdBy !== null && String(createdBy).trim() !== '') {
    const nickCheck = normalizeNickname(createdBy);
    if (nickCheck.valid) creator = nickCheck.value;
  }

  const board = await prisma.board.create({
    data: {
      name: nameCheck.value,
      createdBy: creator,
    },
  });

  return {
    id: board.id,
    name: board.name,
    createdBy: board.createdBy,
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
    activeActionCount: 0,
  };
}

export async function getBoardWithActions(boardId) {
  if (!isValidId(boardId)) {
    throw new ServiceError('Invalid board ID.', 400, 'INVALID_BOARD_ID');
  }

  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: {
      actions: {
        orderBy: { seq: 'asc' },
      },
    },
  });

  if (!board) {
    throw new ServiceError('Board not found.', 404, 'BOARD_NOT_FOUND');
  }

  return {
    board: {
      id: board.id,
      name: board.name,
      createdBy: board.createdBy,
      lastSeq: board.lastSeq,
      createdAt: board.createdAt.toISOString(),
      updatedAt: board.updatedAt.toISOString(),
    },
    actions: board.actions.map(serializeAction),
  };
}

export async function applyDrawingAction({ boardId, userId, userName, actionInput }) {
  if (!isValidId(boardId)) {
    throw new ServiceError('Invalid board ID.', 400, 'INVALID_BOARD_ID');
  }
  if (!isValidId(userId)) {
    throw new ServiceError('Invalid user ID.', 400, 'INVALID_USER_ID');
  }
  const nickCheck = normalizeNickname(userName);
  if (!nickCheck.valid) {
    throw new ServiceError(nickCheck.error, 400, 'INVALID_NICKNAME');
  }

  const validated = validateIncomingAction(actionInput);
  if (!validated.valid) {
    throw new ServiceError(validated.error, 400, 'INVALID_ACTION');
  }

  const actionSpec = validated.action;

  return prisma.$transaction(
    async (tx) => {
      // Check for existing board and acquire row lock via atomic update when creating
      const boardExists = await tx.board.findUnique({
        where: { id: boardId },
        select: { id: true },
      });
      if (!boardExists) {
        throw new ServiceError('Board not found.', 404, 'BOARD_NOT_FOUND');
      }

      // Idempotency check: prevent duplicate drawing actions
      const existing = await tx.drawingAction.findUnique({
        where: { id: actionSpec.id },
      });
      if (existing) {
        if (existing.boardId !== boardId) {
          throw new ServiceError('Action ID conflict across boards.', 409, 'ACTION_CONFLICT');
        }
        return {
          duplicate: true,
          action: serializeAction(existing),
          clearedRedoUserId: null,
        };
      }

      // Lock board row by incrementing sequence first
      const updatedBoard = await tx.board.update({
        where: { id: boardId },
        data: { lastSeq: { increment: 1 } },
        select: { lastSeq: true },
      });

      const currentActions = await tx.drawingAction.findMany({
        where: { boardId },
        orderBy: { seq: 'asc' },
      });

      const elements = reconstructBoardElements(currentActions);
      let finalPayload = { ...actionSpec.payload };
      let finalTitle = actionSpec.title;

      if (actionSpec.type === ACTION_TYPES.CLEAR_OWN) {
        const ownElementIds = elements
          .filter((el) => el.ownerId === userId)
          .map((el) => el.id);

        if (ownElementIds.length === 0) {
          throw new ServiceError('You have no elements on this board to clear.', 400, 'NOTHING_TO_CLEAR');
        }

        finalPayload = { targetElementIds: ownElementIds };
        finalTitle = formatActionTitle(ACTION_TYPES.CLEAR_OWN, finalPayload);
      } else if (actionSpec.type === ACTION_TYPES.MOVE_ELEMENT || actionSpec.type === ACTION_TYPES.MODIFY_ELEMENT) {
        const target = elements.find((el) => el.id === actionSpec.elementId);
        if (!target) {
          throw new ServiceError('Target element no longer exists on this board.', 404, 'ELEMENT_NOT_FOUND');
        }
        finalPayload = {
          ...finalPayload,
          targetKind: target.kind,
          targetOwnerId: target.ownerId,
          targetOwnerName: target.ownerName,
        };
        finalTitle = formatActionTitle(actionSpec.type, finalPayload);
      } else if (actionSpec.type === ACTION_TYPES.DELETE_ELEMENT) {
        const target = elements.find((el) => el.id === actionSpec.elementId);
        if (!target) {
          throw new ServiceError('Target element no longer exists on this board.', 404, 'ELEMENT_NOT_FOUND');
        }
        if (target.ownerId !== userId) {
          throw new ServiceError('You can only delete your own drawing elements.', 403, 'FORBIDDEN_DELETE');
        }
        finalPayload = {
          ...finalPayload,
          targetKind: target.kind,
          targetOwnerId: target.ownerId,
        };
        finalTitle = formatActionTitle(ACTION_TYPES.DELETE_ELEMENT, finalPayload);
      }

      // Performing a new action clears ONLY the current user's redo stack on this board
      const deletedRedo = await tx.drawingAction.deleteMany({
        where: {
          boardId,
          userId,
          isUndone: true,
        },
      });

      const created = await tx.drawingAction.create({
        data: {
          id: actionSpec.id,
          boardId,
          userId,
          userName: nickCheck.value,
          seq: updatedBoard.lastSeq,
          type: actionSpec.type,
          elementId: actionSpec.elementId,
          title: finalTitle,
          payload: finalPayload,
          isUndone: false,
          undoneSeq: null,
        },
      });

      return {
        duplicate: false,
        action: serializeAction(created),
        clearedRedoCount: deletedRedo.count,
        clearedRedoUserId: deletedRedo.count > 0 ? userId : null,
      };
    },
    { timeout: 10000 }
  );
}

export async function undoUserAction({ boardId, userId }) {
  if (!isValidId(boardId)) {
    throw new ServiceError('Invalid board ID.', 400, 'INVALID_BOARD_ID');
  }
  if (!isValidId(userId)) {
    throw new ServiceError('Invalid user ID.', 400, 'INVALID_USER_ID');
  }

  return prisma.$transaction(
    async (tx) => {
      const boardExists = await tx.board.findUnique({
        where: { id: boardId },
        select: { id: true },
      });
      if (!boardExists) {
        throw new ServiceError('Board not found.', 404, 'BOARD_NOT_FOUND');
      }

      // Acquire per-board row lock via monotonic undone counter
      const updatedBoard = await tx.board.update({
        where: { id: boardId },
        data: { lastUndoneSeq: { increment: 1 } },
        select: { lastUndoneSeq: true },
      });

      // Strictly find ONLY this user's latest active action
      const targetAction = await tx.drawingAction.findFirst({
        where: {
          boardId,
          userId,
          isUndone: false,
        },
        orderBy: { seq: 'desc' },
      });

      if (!targetAction) {
        return {
          changed: false,
          message: 'Nothing to undo.',
        };
      }

      const undoneAction = await tx.drawingAction.update({
        where: { id: targetAction.id },
        data: {
          isUndone: true,
          undoneSeq: updatedBoard.lastUndoneSeq,
        },
      });

      // Detect if another user had active modifications on the same element
      let preservedModifications = [];
      if (
        targetAction.type === ACTION_TYPES.DRAW_STROKE ||
        targetAction.type === ACTION_TYPES.DRAW_RECT ||
        targetAction.type === ACTION_TYPES.DRAW_CIRCLE
      ) {
        const otherActions = await tx.drawingAction.findMany({
          where: {
            boardId,
            elementId: targetAction.elementId,
            userId: { not: userId },
            isUndone: false,
          },
          select: {
            id: true,
            userName: true,
            title: true,
          },
        });
        preservedModifications = otherActions;
      }

      return {
        changed: true,
        action: serializeAction(undoneAction),
        preservedModifications,
      };
    },
    { timeout: 10000 }
  );
}

export async function redoUserAction({ boardId, userId }) {
  if (!isValidId(boardId)) {
    throw new ServiceError('Invalid board ID.', 400, 'INVALID_BOARD_ID');
  }
  if (!isValidId(userId)) {
    throw new ServiceError('Invalid user ID.', 400, 'INVALID_USER_ID');
  }

  return prisma.$transaction(
    async (tx) => {
      const boardExists = await tx.board.findUnique({
        where: { id: boardId },
        select: { id: true },
      });
      if (!boardExists) {
        throw new ServiceError('Board not found.', 404, 'BOARD_NOT_FOUND');
      }

      // Row lock to serialize with concurrent board updates
      await tx.board.update({
        where: { id: boardId },
        data: { updatedAt: new Date() },
        select: { id: true },
      });

      // Strictly find ONLY this user's most recently undone action
      const targetAction = await tx.drawingAction.findFirst({
        where: {
          boardId,
          userId,
          isUndone: true,
        },
        orderBy: [{ undoneSeq: 'desc' }, { seq: 'desc' }],
      });

      if (!targetAction) {
        return {
          changed: false,
          message: 'Nothing to redo.',
        };
      }

      const redoneAction = await tx.drawingAction.update({
        where: { id: targetAction.id },
        data: {
          isUndone: false,
          undoneSeq: null,
        },
      });

      return {
        changed: true,
        action: serializeAction(redoneAction),
      };
    },
    { timeout: 10000 }
  );
}

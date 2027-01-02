import {
  isFiniteNumber,
  isValidHexColor,
  isValidId,
  sanitizeBrushSize,
  clampNumber,
} from '../utils/validation.js';

export const ACTION_TYPES = {
  DRAW_STROKE: 'DRAW_STROKE',
  DRAW_RECT: 'DRAW_RECT',
  DRAW_CIRCLE: 'DRAW_CIRCLE',
  MOVE_ELEMENT: 'MOVE_ELEMENT',
  MODIFY_ELEMENT: 'MODIFY_ELEMENT',
  CLEAR_OWN: 'CLEAR_OWN',
  DELETE_ELEMENT: 'DELETE_ELEMENT',
};

const MAX_POINTS = 5000;
const MAX_COORD = 50000;

export function formatActionTitle(type, payload = {}) {
  switch (type) {
    case ACTION_TYPES.DRAW_STROKE:
      return 'Freehand stroke';
    case ACTION_TYPES.DRAW_RECT:
      return 'Draw rectangle';
    case ACTION_TYPES.DRAW_CIRCLE:
      return 'Draw circle';
    case ACTION_TYPES.MOVE_ELEMENT: {
      const kind = payload.targetKind || 'element';
      return `Move ${kind}`;
    }
    case ACTION_TYPES.MODIFY_ELEMENT: {
      const kind = payload.targetKind || 'element';
      const hasColor = Boolean(payload.changes?.color);
      const hasSize = Boolean(payload.changes?.brushSize);
      if (hasColor && hasSize) return `Restyle ${kind}`;
      if (hasColor) return `Recolor ${kind}`;
      if (hasSize) return `Resize brush on ${kind}`;
      return `Modify ${kind}`;
    }
    case ACTION_TYPES.CLEAR_OWN: {
      const count = Array.isArray(payload.targetElementIds) ? payload.targetElementIds.length : 0;
      return count === 1 ? 'Clear my drawing (1 item)' : `Clear my drawings (${count} items)`;
    }
    case ACTION_TYPES.DELETE_ELEMENT: {
      const kind = payload.targetKind || 'element';
      return `Delete ${kind}`;
    }
    default:
      return 'Drawing action';
  }
}

function roundCoord(value) {
  return Math.round(clampNumber(value, -MAX_COORD, MAX_COORD) * 100) / 100;
}

export function validateIncomingAction(input) {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Action payload must be an object.' };
  }

  const { id, type, elementId, payload } = input;

  if (!isValidId(id)) {
    return { valid: false, error: 'Invalid or missing action ID.' };
  }

  if (!Object.values(ACTION_TYPES).includes(type)) {
    return { valid: false, error: `Unsupported action type: ${String(type)}` };
  }

  if (!isValidId(elementId)) {
    return { valid: false, error: 'Invalid or missing element ID.' };
  }

  if (!payload || typeof payload !== 'object') {
    return { valid: false, error: 'Action details are missing.' };
  }

  switch (type) {
    case ACTION_TYPES.DRAW_STROKE: {
      if (!Array.isArray(payload.points) || payload.points.length < 1 || payload.points.length > MAX_POINTS) {
        return { valid: false, error: 'Stroke must contain between 1 and 5000 points.' };
      }
      const points = [];
      for (const pt of payload.points) {
        if (!pt || !isFiniteNumber(pt.x) || !isFiniteNumber(pt.y)) {
          return { valid: false, error: 'Stroke contains invalid coordinates.' };
        }
        points.push({ x: roundCoord(pt.x), y: roundCoord(pt.y) });
      }
      const color = isValidHexColor(payload.color) ? payload.color.toLowerCase() : null;
      const brushSize = sanitizeBrushSize(payload.brushSize);
      if (!color || brushSize === null) {
        return { valid: false, error: 'Stroke has invalid color or brush size.' };
      }
      const sanitizedPayload = { points, color, brushSize };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    case ACTION_TYPES.DRAW_RECT: {
      const { x, y, width, height } = payload;
      if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(width) || !isFiniteNumber(height)) {
        return { valid: false, error: 'Rectangle has invalid coordinates.' };
      }
      if (Math.abs(width) < 1 && Math.abs(height) < 1) {
        return { valid: false, error: 'Rectangle is too small to draw.' };
      }
      const color = isValidHexColor(payload.color) ? payload.color.toLowerCase() : null;
      const brushSize = sanitizeBrushSize(payload.brushSize);
      if (!color || brushSize === null) {
        return { valid: false, error: 'Rectangle has invalid color or brush size.' };
      }
      const normX = width < 0 ? x + width : x;
      const normY = height < 0 ? y + height : y;
      const sanitizedPayload = {
        x: roundCoord(normX),
        y: roundCoord(normY),
        width: roundCoord(Math.abs(width)),
        height: roundCoord(Math.abs(height)),
        color,
        brushSize,
      };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    case ACTION_TYPES.DRAW_CIRCLE: {
      const { cx, cy, rx, ry } = payload;
      if (!isFiniteNumber(cx) || !isFiniteNumber(cy) || !isFiniteNumber(rx) || !isFiniteNumber(ry)) {
        return { valid: false, error: 'Circle has invalid coordinates.' };
      }
      if (Math.abs(rx) < 1 && Math.abs(ry) < 1) {
        return { valid: false, error: 'Circle is too small to draw.' };
      }
      const color = isValidHexColor(payload.color) ? payload.color.toLowerCase() : null;
      const brushSize = sanitizeBrushSize(payload.brushSize);
      if (!color || brushSize === null) {
        return { valid: false, error: 'Circle has invalid color or brush size.' };
      }
      const sanitizedPayload = {
        cx: roundCoord(cx),
        cy: roundCoord(cy),
        rx: roundCoord(Math.abs(rx)),
        ry: roundCoord(Math.abs(ry)),
        color,
        brushSize,
      };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    case ACTION_TYPES.MOVE_ELEMENT: {
      const { dx, dy } = payload;
      if (!isFiniteNumber(dx) || !isFiniteNumber(dy)) {
        return { valid: false, error: 'Move action has invalid offset.' };
      }
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        return { valid: false, error: 'Move distance is too small.' };
      }
      const sanitizedPayload = {
        dx: roundCoord(dx),
        dy: roundCoord(dy),
        targetKind: typeof payload.targetKind === 'string' ? payload.targetKind.slice(0, 24) : 'element',
      };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    case ACTION_TYPES.MODIFY_ELEMENT: {
      const changes = {};
      if (payload.changes && typeof payload.changes === 'object') {
        if (payload.changes.color !== undefined) {
          if (!isValidHexColor(payload.changes.color)) {
            return { valid: false, error: 'Invalid color in modify action.' };
          }
          changes.color = payload.changes.color.toLowerCase();
        }
        if (payload.changes.brushSize !== undefined) {
          const brushSize = sanitizeBrushSize(payload.changes.brushSize);
          if (brushSize === null) {
            return { valid: false, error: 'Invalid brush size in modify action.' };
          }
          changes.brushSize = brushSize;
        }
      }
      if (Object.keys(changes).length === 0) {
        return { valid: false, error: 'Modify action must include at least one valid property change.' };
      }
      const sanitizedPayload = {
        changes,
        targetKind: typeof payload.targetKind === 'string' ? payload.targetKind.slice(0, 24) : 'element',
      };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    case ACTION_TYPES.CLEAR_OWN: {
      const sanitizedPayload = { targetElementIds: [] };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    case ACTION_TYPES.DELETE_ELEMENT: {
      const sanitizedPayload = {
        targetKind: typeof payload.targetKind === 'string' ? payload.targetKind.slice(0, 24) : 'element',
      };
      return {
        valid: true,
        action: {
          id,
          type,
          elementId,
          title: formatActionTitle(type, sanitizedPayload),
          payload: sanitizedPayload,
        },
      };
    }

    default:
      return { valid: false, error: 'Unsupported drawing action.' };
  }
}

export function reconstructBoardElements(actions) {
  const activeActions = actions
    .filter((action) => !action.isUndone)
    .sort((a, b) => a.seq - b.seq);

  const elementMap = new Map();

  for (const action of activeActions) {
    const payload = action.payload || {};
    switch (action.type) {
      case ACTION_TYPES.DRAW_STROKE: {
        elementMap.set(action.elementId, {
          id: action.elementId,
          kind: 'stroke',
          ownerId: action.userId,
          ownerName: action.userName,
          points: Array.isArray(payload.points) ? payload.points.map((p) => ({ x: p.x, y: p.y })) : [],
          color: payload.color,
          brushSize: payload.brushSize,
          createdSeq: action.seq,
          deleted: false,
        });
        break;
      }

      case ACTION_TYPES.DRAW_RECT: {
        elementMap.set(action.elementId, {
          id: action.elementId,
          kind: 'rectangle',
          ownerId: action.userId,
          ownerName: action.userName,
          x: payload.x,
          y: payload.y,
          width: payload.width,
          height: payload.height,
          color: payload.color,
          brushSize: payload.brushSize,
          createdSeq: action.seq,
          deleted: false,
        });
        break;
      }

      case ACTION_TYPES.DRAW_CIRCLE: {
        elementMap.set(action.elementId, {
          id: action.elementId,
          kind: 'circle',
          ownerId: action.userId,
          ownerName: action.userName,
          cx: payload.cx,
          cy: payload.cy,
          rx: payload.rx,
          ry: payload.ry,
          color: payload.color,
          brushSize: payload.brushSize,
          createdSeq: action.seq,
          deleted: false,
        });
        break;
      }

      case ACTION_TYPES.MOVE_ELEMENT: {
        const el = elementMap.get(action.elementId);
        if (!el) break;
        const dx = payload.dx || 0;
        const dy = payload.dy || 0;
        if (el.kind === 'stroke') {
          el.points = el.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy }));
        } else if (el.kind === 'rectangle') {
          el.x += dx;
          el.y += dy;
        } else if (el.kind === 'circle') {
          el.cx += dx;
          el.cy += dy;
        }
        break;
      }

      case ACTION_TYPES.MODIFY_ELEMENT: {
        const el = elementMap.get(action.elementId);
        if (!el || !payload.changes) break;
        if (payload.changes.color) el.color = payload.changes.color;
        if (payload.changes.brushSize) el.brushSize = payload.changes.brushSize;
        break;
      }

      case ACTION_TYPES.CLEAR_OWN: {
        const ids = Array.isArray(payload.targetElementIds) ? payload.targetElementIds : [];
        for (const targetId of ids) {
          const el = elementMap.get(targetId);
          if (el && el.ownerId === action.userId) {
            el.deleted = true;
          }
        }
        break;
      }

      case ACTION_TYPES.DELETE_ELEMENT: {
        const el = elementMap.get(action.elementId);
        if (el && el.ownerId === action.userId) {
          el.deleted = true;
        }
        break;
      }

      default:
        break;
    }
  }

  return Array.from(elementMap.values()).filter((el) => !el.deleted);
}

export function serializeAction(action) {
  return {
    id: action.id,
    boardId: action.boardId,
    userId: action.userId,
    userName: action.userName,
    seq: action.seq,
    type: action.type,
    elementId: action.elementId,
    title: action.title,
    payload: action.payload,
    isUndone: action.isUndone,
    undoneSeq: action.undoneSeq,
    createdAt: action.createdAt instanceof Date ? action.createdAt.toISOString() : action.createdAt,
  };
}

export function computeUserHistory(actions, userId) {
  const undoStack = actions
    .filter((a) => a.userId === userId && !a.isUndone)
    .sort((a, b) => b.seq - a.seq)
    .map((a) => ({ id: a.id, title: a.title, type: a.type, seq: a.seq }));

  const redoStack = actions
    .filter((a) => a.userId === userId && a.isUndone)
    .sort((a, b) => (b.undoneSeq ?? 0) - (a.undoneSeq ?? 0) || b.seq - a.seq)
    .map((a) => ({ id: a.id, title: a.title, type: a.type, seq: a.seq }));

  return {
    undoCount: undoStack.length,
    redoCount: redoStack.length,
    nextUndo: undoStack[0] || null,
    nextRedo: redoStack[0] || null,
    undoStack,
    redoStack,
  };
}

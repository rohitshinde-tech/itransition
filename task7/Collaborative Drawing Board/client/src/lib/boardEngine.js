export const ACTION_TYPES = {
  DRAW_STROKE: 'DRAW_STROKE',
  DRAW_RECT: 'DRAW_RECT',
  DRAW_CIRCLE: 'DRAW_CIRCLE',
  MOVE_ELEMENT: 'MOVE_ELEMENT',
  MODIFY_ELEMENT: 'MODIFY_ELEMENT',
  CLEAR_OWN: 'CLEAR_OWN',
  DELETE_ELEMENT: 'DELETE_ELEMENT',
};

export function reconstructElements(actions) {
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
          modifiedByOthers: [],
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
          modifiedByOthers: [],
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
          modifiedByOthers: [],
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
        if (action.userId !== el.ownerId && !el.modifiedByOthers.includes(action.userName)) {
          el.modifiedByOthers.push(action.userName);
        }
        break;
      }

      case ACTION_TYPES.MODIFY_ELEMENT: {
        const el = elementMap.get(action.elementId);
        if (!el || !payload.changes) break;
        if (payload.changes.color) el.color = payload.changes.color;
        if (payload.changes.brushSize) el.brushSize = payload.changes.brushSize;
        if (action.userId !== el.ownerId && !el.modifiedByOthers.includes(action.userName)) {
          el.modifiedByOthers.push(action.userName);
        }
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

export function computeUserHistory(actions, userId) {
  const undoStack = actions
    .filter((a) => a.userId === userId && !a.isUndone)
    .sort((a, b) => b.seq - a.seq);

  const redoStack = actions
    .filter((a) => a.userId === userId && a.isUndone)
    .sort((a, b) => (b.undoneSeq ?? 0) - (a.undoneSeq ?? 0) || b.seq - a.seq);

  return {
    undoCount: undoStack.length,
    redoCount: redoStack.length,
    nextUndo: undoStack[0] || null,
    nextRedo: redoStack[0] || null,
    undoStack,
    redoStack,
  };
}

export function getElementBounds(el) {
  if (!el) return null;
  if (el.kind === 'rectangle') {
    return {
      minX: el.x,
      minY: el.y,
      maxX: el.x + el.width,
      maxY: el.y + el.height,
    };
  }
  if (el.kind === 'circle') {
    return {
      minX: el.cx - el.rx,
      minY: el.cy - el.ry,
      maxX: el.cx + el.rx,
      maxY: el.cy + el.ry,
    };
  }
  if (el.kind === 'stroke' && el.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of el.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    return { minX, minY, maxX, maxY };
  }
  return null;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestElements(elements, x, y) {
  // Check top-most (last drawn) elements first
  for (let i = elements.length - 1; i >= 0; i -= 1) {
    const el = elements[i];
    const tolerance = Math.max(10, (el.brushSize || 3) / 2 + 8);

    if (el.kind === 'rectangle') {
      const left = el.x;
      const right = el.x + el.width;
      const top = el.y;
      const bottom = el.y + el.height;
      if (
        x >= left - tolerance &&
        x <= right + tolerance &&
        y >= top - tolerance &&
        y <= bottom + tolerance
      ) {
        return el;
      }
    } else if (el.kind === 'circle') {
      const rx = Math.max(el.rx, 4) + tolerance;
      const ry = Math.max(el.ry, 4) + tolerance;
      const norm = ((x - el.cx) * (x - el.cx)) / (rx * rx) + ((y - el.cy) * (y - el.cy)) / (ry * ry);
      if (norm <= 1.05) {
        return el;
      }
    } else if (el.kind === 'stroke') {
      if (el.points.length === 1) {
        if (Math.hypot(x - el.points[0].x, y - el.points[0].y) <= tolerance) {
          return el;
        }
      } else {
        for (let j = 0; j < el.points.length - 1; j += 1) {
          const p1 = el.points[j];
          const p2 = el.points[j + 1];
          if (distToSegment(x, y, p1.x, p1.y, p2.x, p2.y) <= tolerance) {
            return el;
          }
        }
      }
    }
  }
  return null;
}

export function upsertAction(actions, incoming) {
  const index = actions.findIndex((a) => a.id === incoming.id);
  if (index >= 0) {
    const next = actions.slice();
    next[index] = incoming;
    return next;
  }
  return [...actions, incoming].sort((a, b) => a.seq - b.seq);
}

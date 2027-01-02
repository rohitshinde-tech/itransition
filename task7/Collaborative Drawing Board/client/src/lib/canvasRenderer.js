import { getElementBounds } from './boardEngine.js';

function drawStrokePath(ctx, points, color, brushSize, offsetX = 0, offsetY = 0) {
  if (!points || points.length === 0) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = brushSize;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x + offsetX, points[0].y + offsetY, Math.max(brushSize / 2, 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x + offsetX, points[0].y + offsetY);

  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2 + offsetX;
    const midY = (points[i].y + points[i + 1].y) / 2 + offsetY;
    ctx.quadraticCurveTo(points[i].x + offsetX, points[i].y + offsetY, midX, midY);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x + offsetX, last.y + offsetY);
  ctx.stroke();
  ctx.restore();
}

function drawRectShape(ctx, x, y, width, height, color, brushSize) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = brushSize;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeRect(x, y, width, height);
  ctx.restore();
}

function drawCircleShape(ctx, cx, cy, rx, ry, color, brushSize) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = brushSize;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSelectionHighlight(ctx, el, offsetX = 0, offsetY = 0, currentUserId) {
  const bounds = getElementBounds(el);
  if (!bounds) return;
  const pad = Math.max(8, (el.brushSize || 3) / 2 + 6);
  const x = bounds.minX + offsetX - pad;
  const y = bounds.minY + offsetY - pad;
  const w = bounds.maxX - bounds.minX + pad * 2;
  const h = bounds.maxY - bounds.minY + pad * 2;

  ctx.save();
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);

  // Corner handles
  const handleSize = 6;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 1.5;
  const corners = [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.rect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize);
    ctx.fill();
    ctx.stroke();
  }

  // Owner label pill above selection box
  const isOwner = el.ownerId === currentUserId;
  const label = isOwner ? `By you` : `By ${el.ownerName}`;
  ctx.font = '500 11px Inter, system-ui, sans-serif';
  const textWidth = ctx.measureText(label).width;
  const pillW = textWidth + 14;
  const pillH = 20;
  const pillX = x;
  const pillY = y > 28 ? y - pillH - 6 : y + h + 6;

  ctx.fillStyle = '#4f46e5';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 5);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + 7, pillY + pillH / 2);

  ctx.restore();
}

export function renderBoardCanvas({
  ctx,
  width,
  height,
  elements,
  draftElement,
  selectedElementId,
  dragOffset,
  currentUserId,
}) {
  ctx.clearRect(0, 0, width, height);

  for (const el of elements) {
    const isMoving = el.id === selectedElementId && dragOffset;
    const ox = isMoving ? dragOffset.dx : 0;
    const oy = isMoving ? dragOffset.dy : 0;

    if (el.kind === 'stroke') {
      drawStrokePath(ctx, el.points, el.color, el.brushSize, ox, oy);
    } else if (el.kind === 'rectangle') {
      drawRectShape(ctx, el.x + ox, el.y + oy, el.width, el.height, el.color, el.brushSize);
    } else if (el.kind === 'circle') {
      drawCircleShape(ctx, el.cx + ox, el.cy + oy, el.rx, el.ry, el.color, el.brushSize);
    }
  }

  if (draftElement) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    if (draftElement.kind === 'stroke') {
      drawStrokePath(ctx, draftElement.points, draftElement.color, draftElement.brushSize);
    } else if (draftElement.kind === 'rectangle') {
      drawRectShape(
        ctx,
        draftElement.x,
        draftElement.y,
        draftElement.width,
        draftElement.height,
        draftElement.color,
        draftElement.brushSize
      );
    } else if (draftElement.kind === 'circle') {
      drawCircleShape(
        ctx,
        draftElement.cx,
        draftElement.cy,
        draftElement.rx,
        draftElement.ry,
        draftElement.color,
        draftElement.brushSize
      );
    }
    ctx.restore();
  }

  if (selectedElementId) {
    const selected = elements.find((el) => el.id === selectedElementId);
    if (selected) {
      const ox = dragOffset ? dragOffset.dx : 0;
      const oy = dragOffset ? dragOffset.dy : 0;
      drawSelectionHighlight(ctx, selected, ox, oy, currentUserId);
    }
  }
}

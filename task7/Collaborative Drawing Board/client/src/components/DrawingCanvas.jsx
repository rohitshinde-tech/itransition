import { useCallback, useEffect, useRef, useState } from 'react';
import { ACTION_TYPES, hitTestElements } from '../lib/boardEngine.js';
import { renderBoardCanvas } from '../lib/canvasRenderer.js';
import { generateId } from '../lib/session.js';

function getCursorClass(tool, isDraggingMove, hoveredElement) {
  if (tool === 'select') {
    if (isDraggingMove) return 'cursor-grabbing';
    if (hoveredElement) return 'cursor-grab';
    return 'cursor-default';
  }
  return 'cursor-crosshair';
}

export function DrawingCanvas({
  elements,
  activeTool,
  color,
  brushSize,
  currentUserId,
  selectedElementId,
  onSelectElement,
  onCommitAction,
  disabled,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const interactionRef = useRef(null);

  const [draftElement, setDraftElement] = useState(null);
  const [dragOffset, setDragOffset] = useState(null);
  const [hoveredElementId, setHoveredElementId] = useState(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height, dpr } = sizeRef.current;
    if (width === 0 || height === 0) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderBoardCanvas({
      ctx,
      width,
      height,
      elements,
      draftElement,
      selectedElementId,
      dragOffset,
      currentUserId,
    });
  }, [elements, draftElement, selectedElementId, dragOffset, currentUserId]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height, dpr };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      setCanvasSize({ width, height });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    redraw();
  }, [redraw, canvasSize]);

  const getPointerPosition = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round((event.clientX - rect.left) * 100) / 100,
      y: Math.round((event.clientY - rect.top) * 100) / 100,
    };
  };

  const handlePointerDown = (event) => {
    if (disabled) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    const canvas = canvasRef.current;
    if (canvas?.setPointerCapture) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    }

    const pt = getPointerPosition(event);

    if (activeTool === 'select') {
      const hit = hitTestElements(elements, pt.x, pt.y);
      if (hit) {
        onSelectElement(hit.id);
        interactionRef.current = {
          mode: 'move',
          pointerId: event.pointerId,
          element: hit,
          startX: pt.x,
          startY: pt.y,
          dx: 0,
          dy: 0,
        };
        setDragOffset({ dx: 0, dy: 0 });
      } else {
        onSelectElement(null);
        interactionRef.current = null;
      }
      return;
    }

    onSelectElement(null);

    if (activeTool === 'pencil') {
      const elementId = `el_${generateId()}`;
      const points = [pt];
      interactionRef.current = {
        mode: 'pencil',
        pointerId: event.pointerId,
        elementId,
        points,
        color,
        brushSize,
      };
      setDraftElement({
        kind: 'stroke',
        points,
        color,
        brushSize,
      });
    } else if (activeTool === 'rectangle') {
      const elementId = `el_${generateId()}`;
      interactionRef.current = {
        mode: 'rectangle',
        pointerId: event.pointerId,
        elementId,
        startX: pt.x,
        startY: pt.y,
        color,
        brushSize,
      };
      setDraftElement({
        kind: 'rectangle',
        x: pt.x,
        y: pt.y,
        width: 0,
        height: 0,
        color,
        brushSize,
      });
    } else if (activeTool === 'circle') {
      const elementId = `el_${generateId()}`;
      interactionRef.current = {
        mode: 'circle',
        pointerId: event.pointerId,
        elementId,
        startX: pt.x,
        startY: pt.y,
        color,
        brushSize,
      };
      setDraftElement({
        kind: 'circle',
        cx: pt.x,
        cy: pt.y,
        rx: 0,
        ry: 0,
        color,
        brushSize,
      });
    }
  };

  const handlePointerMove = (event) => {
    const pt = getPointerPosition(event);
    const interaction = interactionRef.current;

    if (!interaction) {
      if (activeTool === 'select' && !disabled) {
        const hit = hitTestElements(elements, pt.x, pt.y);
        setHoveredElementId(hit ? hit.id : null);
      } else if (hoveredElementId !== null) {
        setHoveredElementId(null);
      }
      return;
    }

    if (interaction.pointerId !== event.pointerId) return;

    if (interaction.mode === 'move') {
      const dx = pt.x - interaction.startX;
      const dy = pt.y - interaction.startY;
      interaction.dx = dx;
      interaction.dy = dy;
      setDragOffset({ dx, dy });
    } else if (interaction.mode === 'pencil') {
      const last = interaction.points[interaction.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
        if (interaction.points.length < 5000) {
          interaction.points.push(pt);
          setDraftElement({
            kind: 'stroke',
            points: interaction.points.slice(),
            color: interaction.color,
            brushSize: interaction.brushSize,
          });
        }
      }
    } else if (interaction.mode === 'rectangle') {
      const x = Math.min(interaction.startX, pt.x);
      const y = Math.min(interaction.startY, pt.y);
      const width = Math.abs(pt.x - interaction.startX);
      const height = Math.abs(pt.y - interaction.startY);
      setDraftElement({
        kind: 'rectangle',
        x,
        y,
        width,
        height,
        color: interaction.color,
        brushSize: interaction.brushSize,
      });
    } else if (interaction.mode === 'circle') {
      const cx = (interaction.startX + pt.x) / 2;
      const cy = (interaction.startY + pt.y) / 2;
      let rx = Math.abs(pt.x - interaction.startX) / 2;
      let ry = Math.abs(pt.y - interaction.startY) / 2;
      if (event.shiftKey) {
        const r = Math.max(rx, ry);
        rx = r;
        ry = r;
      }
      setDraftElement({
        kind: 'circle',
        cx,
        cy,
        rx,
        ry,
        color: interaction.color,
        brushSize: interaction.brushSize,
      });
    }
  };

  const finishInteraction = (event) => {
    const interaction = interactionRef.current;
    if (!interaction) return;
    if (event && interaction.pointerId !== event.pointerId) return;

    const canvas = canvasRef.current;
    if (canvas?.releasePointerCapture && event) {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if not captured
      }
    }

    const pt = event ? getPointerPosition(event) : null;
    interactionRef.current = null;
    setDraftElement(null);
    setDragOffset(null);

    if (interaction.mode === 'move') {
      const dx = pt ? pt.x - interaction.startX : interaction.dx;
      const dy = pt ? pt.y - interaction.startY : interaction.dy;
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
        onCommitAction({
          id: `act_${generateId()}`,
          type: ACTION_TYPES.MOVE_ELEMENT,
          elementId: interaction.element.id,
          payload: {
            dx,
            dy,
            targetKind: interaction.element.kind,
          },
        });
      }
    } else if (interaction.mode === 'pencil') {
      if (interaction.points.length >= 1) {
        onCommitAction({
          id: `act_${generateId()}`,
          type: ACTION_TYPES.DRAW_STROKE,
          elementId: interaction.elementId,
          payload: {
            points: interaction.points,
            color: interaction.color,
            brushSize: interaction.brushSize,
          },
        });
      }
    } else if (interaction.mode === 'rectangle' && pt) {
      const x = Math.min(interaction.startX, pt.x);
      const y = Math.min(interaction.startY, pt.y);
      const width = Math.abs(pt.x - interaction.startX);
      const height = Math.abs(pt.y - interaction.startY);
      if (width >= 3 || height >= 3) {
        onCommitAction({
          id: `act_${generateId()}`,
          type: ACTION_TYPES.DRAW_RECT,
          elementId: interaction.elementId,
          payload: {
            x,
            y,
            width,
            height,
            color: interaction.color,
            brushSize: interaction.brushSize,
          },
        });
      }
    } else if (interaction.mode === 'circle' && pt) {
      const cx = (interaction.startX + pt.x) / 2;
      const cy = (interaction.startY + pt.y) / 2;
      let rx = Math.abs(pt.x - interaction.startX) / 2;
      let ry = Math.abs(pt.y - interaction.startY) / 2;
      if (event.shiftKey) {
        const r = Math.max(rx, ry);
        rx = r;
        ry = r;
      }
      if (rx >= 2 || ry >= 2) {
        onCommitAction({
          id: `act_${generateId()}`,
          type: ACTION_TYPES.DRAW_CIRCLE,
          elementId: interaction.elementId,
          payload: {
            cx,
            cy,
            rx,
            ry,
            color: interaction.color,
            brushSize: interaction.brushSize,
          },
        });
      }
    }
  };

  const cursorClass = disabled
    ? 'cursor-wait'
    : getCursorClass(activeTool, Boolean(dragOffset), hoveredElementId);

  return (
    <div ref={containerRef} className="relative flex-1 w-full overflow-hidden canvas-dot-grid">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
        onPointerLeave={() => {
          setHoveredElementId(null);
        }}
        className={`block w-full h-full touch-none select-none ${cursorClass}`}
      />

      {elements.length === 0 && !draftElement && !disabled && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white/85 backdrop-blur-sm px-6 py-4 text-center shadow-sm">
            <p className="text-sm font-medium text-slate-700">This canvas is ready</p>
            <p className="mt-1 text-xs text-slate-500">
              Start drawing with the pencil, rectangle, or circle tool.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { useBoardSocket } from '../hooks/useBoardSocket.js';
import { ACTION_TYPES } from '../lib/boardEngine.js';
import { generateId } from '../lib/session.js';
import { ConfirmModal } from './ConfirmModal.jsx';
import { DrawingCanvas } from './DrawingCanvas.jsx';
import { Toolbar } from './Toolbar.jsx';
import { WorkspaceHeader } from './WorkspaceHeader.jsx';

export function WorkspacePage({ boardId, userId, nickname, onBack, onToast }) {
  const [activeTool, setActiveTool] = useState('pencil');
  const [color, setColor] = useState('#4f46e5');
  const [brushSize, setBrushSize] = useState(4);
  const [selectedElementId, setSelectedElementId] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const {
    connectionStatus,
    board,
    elements,
    users,
    userHistory,
    ownElementCount,
    isBoardReady,
    isSyncingAction,
    loadError,
    emitAction,
    emitUndo,
    emitRedo,
    retryJoin,
  } = useBoardSocket({
    boardId,
    userId,
    userName: nickname,
    onToast,
  });

  const selectedElement = selectedElementId
    ? elements.find((el) => el.id === selectedElementId) || null
    : null;

  // Clear selection if selected element was deleted/undone
  useEffect(() => {
    if (selectedElementId && !elements.some((el) => el.id === selectedElementId)) {
      setSelectedElementId(null);
    }
  }, [elements, selectedElementId]);

  const handleModifySelected = useCallback(
    (changes) => {
      if (!selectedElement) return;
      emitAction({
        id: `act_${generateId()}`,
        type: ACTION_TYPES.MODIFY_ELEMENT,
        elementId: selectedElement.id,
        payload: {
          changes,
          targetKind: selectedElement.kind,
        },
      });
    },
    [selectedElement, emitAction]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!selectedElement) return;
    if (selectedElement.ownerId !== userId) {
      onToast?.({
        type: 'warning',
        message: 'You can only delete your own drawing elements.',
      });
      return;
    }
    emitAction({
      id: `act_${generateId()}`,
      type: ACTION_TYPES.DELETE_ELEMENT,
      elementId: selectedElement.id,
      payload: {
        targetKind: selectedElement.kind,
      },
    });
    setSelectedElementId(null);
  }, [selectedElement, userId, emitAction, onToast]);

  const handleConfirmClearMine = useCallback(() => {
    setShowClearConfirm(false);
    emitAction({
      id: `act_${generateId()}`,
      type: ACTION_TYPES.CLEAR_OWN,
      elementId: `clear_${generateId()}`,
      payload: {},
    });
    setSelectedElementId(null);
  }, [emitAction]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event) => {
      const target = event.target;
      const isInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (isInput) return;

      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        emitUndo();
        return;
      }
      if ((mod && key === 'y') || (mod && key === 'z' && event.shiftKey)) {
        event.preventDefault();
        emitRedo();
        return;
      }
      if (key === 'delete' || key === 'backspace') {
        if (selectedElement && selectedElement.ownerId === userId) {
          event.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (key === 'escape') {
        setSelectedElementId(null);
        return;
      }

      if (!mod && !event.altKey) {
        if (key === 'v') setActiveTool('select');
        else if (key === 'p') setActiveTool('pencil');
        else if (key === 'r') setActiveTool('rectangle');
        else if (key === 'c') setActiveTool('circle');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [emitUndo, emitRedo, selectedElement, userId, handleDeleteSelected]);

  const canvasDisabled = !isBoardReady || connectionStatus !== 'connected';

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-100">
      <WorkspaceHeader
        boardName={board?.name}
        connectionStatus={connectionStatus}
        users={users}
        currentUserId={userId}
        userHistory={userHistory}
        ownElementCount={ownElementCount}
        isBoardReady={isBoardReady}
        isSyncingAction={isSyncingAction}
        onBack={onBack}
        onUndo={emitUndo}
        onRedo={emitRedo}
        onClearMine={() => setShowClearConfirm(true)}
      />

      <Toolbar
        activeTool={activeTool}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          if (tool !== 'select') setSelectedElementId(null);
        }}
        color={color}
        onColorChange={setColor}
        brushSize={brushSize}
        onBrushSizeChange={setBrushSize}
        selectedElement={selectedElement}
        currentUserId={userId}
        onModifySelected={handleModifySelected}
        onDeleteSelected={handleDeleteSelected}
        disabled={canvasDisabled}
      />

      {loadError ? (
        <div className="flex-1 flex items-center justify-center p-6 bg-slate-50">
          <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto h-11 w-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <AlertCircle className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">Unable to open board</h2>
            <p className="mt-1.5 text-sm text-slate-600">{loadError}</p>
            <div className="mt-6 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to boards</span>
              </button>
              <button
                type="button"
                onClick={retryJoin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative flex-1 flex flex-col min-h-0">
          <DrawingCanvas
            elements={elements}
            activeTool={activeTool}
            color={color}
            brushSize={brushSize}
            currentUserId={userId}
            selectedElementId={selectedElementId}
            onSelectElement={setSelectedElementId}
            onCommitAction={emitAction}
            disabled={canvasDisabled}
          />

          {!isBoardReady && (
            <div className="absolute inset-0 bg-white/75 backdrop-blur-[1px] flex items-center justify-center z-10">
              <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm text-sm font-medium text-slate-700">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Loading board state…</span>
              </div>
            </div>
          )}

          {isBoardReady && connectionStatus === 'disconnected' && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-800 shadow-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
                <span>Disconnected — reconnecting and restoring latest board state…</span>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={showClearConfirm}
        title="Clear only your drawings?"
        description={`This will remove your ${ownElementCount} drawing element${
          ownElementCount === 1 ? '' : 's'
        } from this board. Other users' drawings will not be affected, and you can undo this action.`}
        confirmLabel="Clear my drawings"
        destructive
        onConfirm={handleConfirmClearMine}
        onCancel={() => setShowClearConfirm(false)}
      />
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eraser, Redo2, Undo2, Users, Wifi, WifiOff } from 'lucide-react';

const STATUS_CONFIG = {
  connected: {
    label: 'Live',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    icon: Wifi,
  },
  connecting: {
    label: 'Syncing',
    dot: 'bg-amber-500 animate-pulse',
    pill: 'bg-amber-50 text-amber-700 border-amber-200/80',
    icon: Wifi,
  },
  disconnected: {
    label: 'Offline',
    dot: 'bg-red-500',
    pill: 'bg-red-50 text-red-700 border-red-200/80',
    icon: WifiOff,
  },
  error: {
    label: 'Error',
    dot: 'bg-red-500',
    pill: 'bg-red-50 text-red-700 border-red-200/80',
    icon: WifiOff,
  },
};

export function WorkspaceHeader({
  boardName,
  connectionStatus,
  users,
  currentUserId,
  userHistory,
  ownElementCount,
  isBoardReady,
  isSyncingAction,
  onBack,
  onUndo,
  onRedo,
  onClearMine,
}) {
  const [showUsersMenu, setShowUsersMenu] = useState(false);
  const usersRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (usersRef.current && !usersRef.current.contains(event.target)) {
        setShowUsersMenu(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const status = STATUS_CONFIG[connectionStatus] || STATUS_CONFIG.connecting;
  const StatusIcon = status.icon;

  const canUndo = isBoardReady && connectionStatus === 'connected' && userHistory.undoCount > 0 && !isSyncingAction;
  const canRedo = isBoardReady && connectionStatus === 'connected' && userHistory.redoCount > 0 && !isSyncingAction;
  const canClear = isBoardReady && connectionStatus === 'connected' && ownElementCount > 0 && !isSyncingAction;

  const undoTitle = userHistory.nextUndo
    ? `Undo: ${userHistory.nextUndo.title} (Ctrl+Z)`
    : 'Nothing of yours to undo';

  const redoTitle = userHistory.nextRedo
    ? `Redo: ${userHistory.nextRedo.title} (Ctrl+Y)`
    : 'Nothing of yours to redo';

  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
      {/* Left: Back + Board Name + Connection Status */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
          title="Back to boards list"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Boards</span>
        </button>

        <div className="h-5 w-px bg-slate-200 hidden sm:block shrink-0" />

        <div className="flex items-center gap-2 min-w-0">
          <h1
            className="text-sm font-semibold text-slate-900 truncate max-w-[140px] sm:max-w-[240px] md:max-w-[320px]"
            title={boardName || 'Loading board…'}
          >
            {boardName || 'Loading board…'}
          </h1>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium shrink-0 ${status.pill}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
            <StatusIcon className="h-3 w-3 hidden sm:inline" />
            <span>{status.label}</span>
          </span>
        </div>
      </div>

      {/* Center: Individual Undo / Redo */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title={undoTitle}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline max-w-[128px] truncate">
            {userHistory.nextUndo ? userHistory.nextUndo.title : 'Undo'}
          </span>
          {userHistory.undoCount > 0 && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              {userHistory.undoCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title={redoTitle}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Redo2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline max-w-[128px] truncate">
            {userHistory.nextRedo ? userHistory.nextRedo.title : 'Redo'}
          </span>
          {userHistory.redoCount > 0 && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              {userHistory.redoCount}
            </span>
          )}
        </button>

        <div className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={onClearMine}
          disabled={!canClear}
          title={
            ownElementCount > 0
              ? `Clear only your ${ownElementCount} drawing element${ownElementCount === 1 ? '' : 's'} (undoable)`
              : 'You have no elements on this board to clear'
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Eraser className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Clear mine</span>
        </button>
      </div>

      {/* Right: Connected Users */}
      <div className="relative shrink-0" ref={usersRef}>
        <button
          type="button"
          onClick={() => setShowUsersMenu((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 pl-1.5 pr-2.5 py-1 transition-colors cursor-pointer"
          aria-expanded={showUsersMenu}
          title="View connected users"
        >
          <div className="flex -space-x-1.5">
            {users.slice(0, 4).map((user) => (
              <div
                key={user.userId}
                className="h-6 w-6 rounded-full ring-2 ring-white text-[11px] font-semibold text-white flex items-center justify-center uppercase"
                style={{ backgroundColor: user.color || '#4f46e5' }}
                title={user.userId === currentUserId ? `${user.userName} (You)` : user.userName}
              >
                {user.userName.charAt(0)}
              </div>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
            <Users className="h-3.5 w-3.5 text-slate-500" />
            <span>{users.length}</span>
          </span>
        </button>

        {showUsersMenu && (
          <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 py-2 z-50">
            <div className="px-3 pb-2 mb-1 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Connected users</span>
              <span className="text-[11px] text-slate-400">{users.length} online</span>
            </div>
            <ul className="max-h-60 overflow-y-auto px-1.5">
              {users.length === 0 ? (
                <li className="px-2 py-2 text-xs text-slate-500">Connecting…</li>
              ) : (
                users.map((user) => {
                  const isYou = user.userId === currentUserId;
                  return (
                    <li
                      key={user.userId}
                      className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                    >
                      <div
                        className="h-6 w-6 rounded-full text-[11px] font-semibold text-white flex items-center justify-center uppercase shrink-0"
                        style={{ backgroundColor: user.color || '#4f46e5' }}
                      >
                        {user.userName.charAt(0)}
                      </div>
                      <span className="text-xs font-medium text-slate-800 truncate flex-1">
                        {user.userName}
                      </span>
                      {isYou && (
                        <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">
                          You
                        </span>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
    </header>
  );
}

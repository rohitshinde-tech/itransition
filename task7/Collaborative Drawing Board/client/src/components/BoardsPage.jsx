import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  LogOut,
  Plus,
  RefreshCw,
  Shapes,
  Users,
  X,
} from 'lucide-react';
import { createBoardApi, fetchBoards } from '../lib/api.js';
import { Logo } from './Logo.jsx';

function formatDate(isoString) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function BoardsPage({ nickname, onJoinBoard, onChangeNickname, onToast }) {
  const [boards, setBoards] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [boardName, setBoardName] = useState('');
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const loadBoards = useCallback(async ({ silent = false } = {}) => {
    if (silent) setIsRefreshing(true);
    else setIsLoading(true);
    setError('');

    try {
      const data = await fetchBoards();
      setBoards(Array.isArray(data.boards) ? data.boards : []);
    } catch (err) {
      setError(err.message || 'Unable to load boards from the database.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  const handleCreateBoard = async (event) => {
    event.preventDefault();
    const cleaned = boardName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setCreateError('Please enter a board name.');
      return;
    }
    if (cleaned.length > 80) {
      setCreateError('Board name must be 80 characters or fewer.');
      return;
    }

    setCreateError('');
    setIsCreating(true);
    try {
      const { board } = await createBoardApi({ name: cleaned, createdBy: nickname });
      setBoards((prev) => [board, ...prev]);
      setBoardName('');
      setShowCreateModal(false);
      onToast?.({ type: 'success', message: `Created board "${board.name}".` });
      onJoinBoard(board.id);
    } catch (err) {
      setCreateError(err.message || 'Could not create board.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Logo />

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 pl-1.5 pr-3 py-1">
              <div className="h-6 w-6 rounded-full bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center uppercase">
                {nickname.charAt(0)}
              </div>
              <span className="text-xs font-medium text-slate-700 max-w-[140px] truncate">
                {nickname}
              </span>
            </div>

            <button
              type="button"
              onClick={onChangeNickname}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
              title="Change nickname"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Change nickname</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Boards</h1>
            <p className="mt-1 text-sm text-slate-500">
              Select an existing board to collaborate in real time, or start a new canvas.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadBoards({ silent: true })}
              disabled={isRefreshing || isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBoardName('');
                setCreateError('');
                setShowCreateModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create board</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium">Could not load boards</p>
              <p className="text-red-700/90 mt-0.5">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => loadBoards()}
              className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-white p-5 animate-pulse"
              >
                <div className="h-5 w-2/3 rounded bg-slate-200" />
                <div className="mt-3 h-3.5 w-1/2 rounded bg-slate-100" />
                <div className="mt-6 h-9 w-full rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        ) : boards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Shapes className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">No boards yet</h2>
            <p className="mt-1.5 text-sm text-slate-500 max-w-sm mx-auto">
              Create your first collaborative drawing board to start sketching ideas with others.
            </p>
            <button
              type="button"
              onClick={() => {
                setBoardName('');
                setCreateError('');
                setShowCreateModal(true);
              }}
              className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create your first board</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {boards.map((board) => (
              <div
                key={board.id}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-indigo-300 hover:shadow-md hover:shadow-indigo-900/5 transition-all flex flex-col"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-900 line-clamp-2 leading-snug">
                    {board.name}
                  </h2>
                  {board.onlineUsers > 0 && (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {board.onlineUsers} live
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-500 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{formatDate(board.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-3 pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      By {board.createdBy || 'Anonymous'}
                    </span>
                    <span className="text-slate-300">•</span>
                    <span>
                      {board.activeActionCount || 0}{' '}
                      {board.activeActionCount === 1 ? 'action' : 'actions'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJoinBoard(board.id)}
                  className="mt-5 w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 group-hover:bg-indigo-600 group-hover:border-indigo-600 group-hover:text-white transition-colors cursor-pointer"
                >
                  <span>Join board</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-board-title"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-board-title" className="text-base font-semibold text-slate-900">
                  Create a new board
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Give your board a clear name so others can recognize and join it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBoard} className="mt-5 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="board-name-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Board name
                </label>
                <input
                  id="board-name-input"
                  type="text"
                  value={boardName}
                  onChange={(e) => {
                    setBoardName(e.target.value);
                    if (createError) setCreateError('');
                  }}
                  placeholder="e.g. Sprint Architecture Review"
                  maxLength={80}
                  autoFocus
                  className={`w-full rounded-xl border bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:bg-white focus:ring-2 ${
                    createError
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                      : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-100'
                  }`}
                />
                {createError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                    {createError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {isCreating ? 'Creating…' : 'Create & join'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBoardSocket } from '../lib/socket.js';
import { computeUserHistory, reconstructElements, upsertAction } from '../lib/boardEngine.js';

export function useBoardSocket({ boardId, userId, userName, onToast }) {
  const socketRef = useRef(null);
  const onToastRef = useRef(onToast);
  const hadConnectedOnceRef = useRef(false);

  onToastRef.current = onToast;

  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [board, setBoard] = useState(null);
  const [actions, setActions] = useState([]);
  const [users, setUsers] = useState([]);
  const [isBoardReady, setIsBoardReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [isSyncingAction, setIsSyncingAction] = useState(false);

  const joinBoard = useCallback(
    (socket, isReconnect = false) => {
      if (!boardId || !userId || !userName) return;
      setConnectionStatus('connecting');
      socket.emit('board:join', { boardId, userId, userName }, (response) => {
        if (!response?.ok) {
          const message = response?.error || 'Failed to join board.';
          setLoadError(message);
          setIsBoardReady(false);
          setConnectionStatus('error');
          onToastRef.current?.({ type: 'error', message });
          return;
        }
        setLoadError('');
        setBoard(response.board);
        setActions(Array.isArray(response.actions) ? response.actions : []);
        setUsers(Array.isArray(response.users) ? response.users : []);
        setIsBoardReady(true);
        setConnectionStatus('connected');
        if (isReconnect) {
          onToastRef.current?.({
            type: 'success',
            message: 'Reconnected and restored latest board state.',
          });
        }
      });
    },
    [boardId, userId, userName]
  );

  useEffect(() => {
    if (!boardId || !userId || !userName) return undefined;

    hadConnectedOnceRef.current = false;
    setIsBoardReady(false);
    setLoadError('');
    setBoard(null);
    setActions([]);
    setUsers([]);

    const socket = createBoardSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      const isReconnect = hadConnectedOnceRef.current;
      hadConnectedOnceRef.current = true;
      setLoadError('');
      joinBoard(socket, isReconnect);
    };

    const handleDisconnect = (reason) => {
      setConnectionStatus('disconnected');
      if (reason !== 'io client disconnect') {
        onToastRef.current?.({
          type: 'warning',
          message: 'Connection lost. Reconnecting to board…',
        });
      }
    };

    const handleConnectError = (err) => {
      const detail = err?.message || 'Unable to connect to real-time server.';
      console.error('[Socket] connect_error:', detail);
      setConnectionStatus('disconnected');
      if (!hadConnectedOnceRef.current) {
        setLoadError(
          `Unable to connect to real-time server (${detail}). Verify VITE_SOCKET_URL and backend CLIENT_ORIGIN settings.`
        );
      }
    };

    const handleBoardInit = (payload) => {
      if (payload?.board?.id !== boardId) return;
      setBoard(payload.board);
      setActions(Array.isArray(payload.actions) ? payload.actions : []);
      setUsers(Array.isArray(payload.users) ? payload.users : []);
      setIsBoardReady(true);
      setLoadError('');
    };

    const handleBoardUsers = (payload) => {
      if (payload?.boardId !== boardId) return;
      setUsers(Array.isArray(payload.users) ? payload.users : []);
    };

    const handleActionCreated = (payload) => {
      if (payload?.boardId !== boardId || !payload?.action) return;
      setActions((prev) => {
        const filtered = payload.clearedRedoUserId
          ? prev.filter((a) => !(a.userId === payload.clearedRedoUserId && a.isUndone))
          : prev;
        return upsertAction(filtered, payload.action);
      });
    };

    const handleActionUpdated = (payload) => {
      if (payload?.boardId !== boardId || !payload?.action) return;
      setActions((prev) => upsertAction(prev, payload.action));
    };

    const handleBoardError = (err) => {
      if (err?.message) {
        onToastRef.current?.({ type: 'error', message: err.message });
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('board:init', handleBoardInit);
    socket.on('board:users', handleBoardUsers);
    socket.on('action:created', handleActionCreated);
    socket.on('action:updated', handleActionUpdated);
    socket.on('board:error', handleBoardError);

    return () => {
      socket.emit('board:leave');
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('board:init', handleBoardInit);
      socket.off('board:users', handleBoardUsers);
      socket.off('action:created', handleActionCreated);
      socket.off('action:updated', handleActionUpdated);
      socket.off('board:error', handleBoardError);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [boardId, userId, userName, joinBoard]);

  const emitAction = useCallback(
    (actionInput) =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected || !isBoardReady) {
          const message = 'Not connected to the board. Wait for reconnection before drawing.';
          onToastRef.current?.({ type: 'error', message });
          resolve({ ok: false, error: message });
          return;
        }
        setIsSyncingAction(true);
        socket.timeout(10000).emit('action:draw', { action: actionInput }, (timeoutErr, response) => {
          setIsSyncingAction(false);
          if (timeoutErr) {
            const message = 'Saving action timed out. Please check your connection.';
            onToastRef.current?.({ type: 'error', message });
            resolve({ ok: false, error: message });
            return;
          }
          if (!response?.ok) {
            const message = response?.error || 'Could not save drawing action.';
            onToastRef.current?.({ type: 'error', message });
            resolve({ ok: false, error: message });
            return;
          }
          // Apply immediately if broadcast hasn't arrived yet (idempotent via upsert)
          if (response.action) {
            setActions((prev) => {
              const filtered = !response.duplicate
                ? prev.filter((a) => !(a.userId === userId && a.isUndone && a.seq < response.action.seq))
                : prev;
              return upsertAction(filtered, response.action);
            });
          }
          resolve(response);
        });
      }),
    [isBoardReady, userId]
  );

  const emitUndo = useCallback(
    () =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected || !isBoardReady) {
          const message = 'Cannot undo while disconnected from the board.';
          onToastRef.current?.({ type: 'error', message });
          resolve({ ok: false, error: message });
          return;
        }
        setIsSyncingAction(true);
        socket.timeout(10000).emit('action:undo', {}, (timeoutErr, response) => {
          setIsSyncingAction(false);
          if (timeoutErr) {
            onToastRef.current?.({ type: 'error', message: 'Undo request timed out.' });
            resolve({ ok: false });
            return;
          }
          if (!response?.ok) {
            onToastRef.current?.({ type: 'error', message: response?.error || 'Unable to undo.' });
            resolve({ ok: false });
            return;
          }
          if (response.changed && response.action) {
            setActions((prev) => upsertAction(prev, response.action));
            if (Array.isArray(response.preservedModifications) && response.preservedModifications.length > 0) {
              const names = Array.from(
                new Set(response.preservedModifications.map((m) => m.userName))
              ).join(', ');
              onToastRef.current?.({
                type: 'info',
                message: `Undid "${response.action.title}". ${names}'s modification is preserved and will restore on redo.`,
              });
            } else {
              onToastRef.current?.({
                type: 'info',
                message: `Undid: ${response.action.title}`,
              });
            }
          }
          resolve(response);
        });
      }),
    [isBoardReady]
  );

  const emitRedo = useCallback(
    () =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected || !isBoardReady) {
          const message = 'Cannot redo while disconnected from the board.';
          onToastRef.current?.({ type: 'error', message });
          resolve({ ok: false, error: message });
          return;
        }
        setIsSyncingAction(true);
        socket.timeout(10000).emit('action:redo', {}, (timeoutErr, response) => {
          setIsSyncingAction(false);
          if (timeoutErr) {
            onToastRef.current?.({ type: 'error', message: 'Redo request timed out.' });
            resolve({ ok: false });
            return;
          }
          if (!response?.ok) {
            onToastRef.current?.({ type: 'error', message: response?.error || 'Unable to redo.' });
            resolve({ ok: false });
            return;
          }
          if (response.changed && response.action) {
            setActions((prev) => upsertAction(prev, response.action));
            onToastRef.current?.({
              type: 'info',
              message: `Redid: ${response.action.title}`,
            });
          }
          resolve(response);
        });
      }),
    [isBoardReady]
  );

  const elements = useMemo(() => reconstructElements(actions), [actions]);
  const userHistory = useMemo(() => computeUserHistory(actions, userId), [actions, userId]);
  const ownElementCount = useMemo(
    () => elements.filter((el) => el.ownerId === userId).length,
    [elements, userId]
  );

  const retryJoin = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    if (!socket.connected) {
      socket.connect();
    } else {
      joinBoard(socket, false);
    }
  }, [joinBoard]);

  return {
    connectionStatus,
    board,
    actions,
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
  };
}

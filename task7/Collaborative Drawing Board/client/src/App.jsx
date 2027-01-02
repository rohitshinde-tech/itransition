import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardsPage } from './components/BoardsPage.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';
import { WelcomeScreen } from './components/WelcomeScreen.jsx';
import { WorkspacePage } from './components/WorkspacePage.jsx';
import {
  clearNickname,
  generateId,
  getOrCreateUserId,
  getSavedNickname,
  saveNickname,
} from './lib/session.js';

function parseBoardIdFromHash() {
  const hash = window.location.hash || '';
  const match = hash.match(/^#\/boards\/([^/?#]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const [userId] = useState(() => getOrCreateUserId());
  const [nickname, setNickname] = useState(() => getSavedNickname());
  const [activeBoardId, setActiveBoardId] = useState(() => parseBoardIdFromHash());
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    ({ type = 'info', message, duration = 4200 }) => {
      if (!message) return;
      const id = generateId();
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setActiveBoardId(parseBoardIdFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleEnter = useCallback((enteredNickname) => {
    const saved = saveNickname(enteredNickname);
    setNickname(saved);
    if (!parseBoardIdFromHash()) {
      window.location.hash = '#/boards';
    }
  }, []);

  const handleChangeNickname = useCallback(() => {
    clearNickname();
    setNickname('');
    setActiveBoardId(null);
    window.location.hash = '#/';
  }, []);

  const handleJoinBoard = useCallback((boardId) => {
    setActiveBoardId(boardId);
    window.location.hash = `#/boards/${encodeURIComponent(boardId)}`;
  }, []);

  const handleBackToBoards = useCallback(() => {
    setActiveBoardId(null);
    window.location.hash = '#/boards';
  }, []);

  return (
    <>
      {!nickname ? (
        <WelcomeScreen onEnter={handleEnter} />
      ) : activeBoardId ? (
        <WorkspacePage
          boardId={activeBoardId}
          userId={userId}
          nickname={nickname}
          onBack={handleBackToBoards}
          onToast={pushToast}
        />
      ) : (
        <BoardsPage
          nickname={nickname}
          onJoinBoard={handleJoinBoard}
          onChangeNickname={handleChangeNickname}
          onToast={pushToast}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;

import { createContext, useCallback, useMemo, useRef, useState } from 'react';
import ToastContainer from '../components/ToastContainer';

export const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounter = useRef(0);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ message, type = 'info', title = '', duration = 4500 }) => {
      const id = ++idCounter.current;
      const newToast = { id, message, type, title };
      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        window.setTimeout(() => {
          removeToast(id);
        }, duration);
      }

      return id;
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      show: showToast,
      success: (message, title = 'Success') =>
        showToast({ message, title, type: 'success' }),
      error: (message, title = 'Error') =>
        showToast({ message, title, type: 'danger', duration: 6000 }),
      warning: (message, title = 'Notice') =>
        showToast({ message, title, type: 'warning', duration: 5000 }),
      info: (message, title = 'Info') =>
        showToast({ message, title, type: 'info' }),
      dismiss: removeToast,
    }),
    [showToast, removeToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ToastContext.Provider>
  );
}

import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';

const STYLES = {
  success: {
    container: 'border-emerald-200 bg-white text-slate-800',
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />,
  },
  error: {
    container: 'border-red-200 bg-white text-slate-800',
    icon: <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />,
  },
  warning: {
    container: 'border-amber-200 bg-white text-slate-800',
    icon: <TriangleAlert className="h-4 w-4 text-amber-600 shrink-0" />,
  },
  info: {
    container: 'border-slate-200 bg-white text-slate-800',
    icon: <Info className="h-4 w-4 text-indigo-600 shrink-0" />,
  },
};

export function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style = STYLES[toast.type] || STYLES.info;
        return (
          <div
            key={toast.id}
            className={`animate-toast pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg shadow-slate-900/5 text-sm ${style.container}`}
          >
            <div className="mt-0.5">{style.icon}</div>
            <p className="flex-1 leading-snug text-slate-700">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

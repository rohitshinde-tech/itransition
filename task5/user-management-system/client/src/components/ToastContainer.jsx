import {
  BsCheckCircleFill,
  BsExclamationCircleFill,
  BsExclamationTriangleFill,
  BsInfoCircleFill,
  BsX,
} from 'react-icons/bs';

const VARIANT_META = {
  success: {
    borderClass: 'border-success',
    iconClass: 'text-success',
    Icon: BsCheckCircleFill,
  },
  danger: {
    borderClass: 'border-danger',
    iconClass: 'text-danger',
    Icon: BsExclamationCircleFill,
  },
  warning: {
    borderClass: 'border-warning',
    iconClass: 'text-warning',
    Icon: BsExclamationTriangleFill,
  },
  info: {
    borderClass: 'border-primary',
    iconClass: 'text-primary',
    Icon: BsInfoCircleFill,
  },
};

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="ums-toast-container" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const meta = VARIANT_META[toast.type] || VARIANT_META.info;
        const Icon = meta.Icon;

        return (
          <div
            key={toast.id}
            role="alert"
            className={`toast show w-100 bg-white border-0 border-start border-4 ${meta.borderClass} shadow-sm`}
          >
            <div className="d-flex align-items-start gap-2 p-3">
              <Icon className={`${meta.iconClass} flex-shrink-0 mt-1`} size={18} aria-hidden="true" />
              <div className="flex-grow-1 small">
                {toast.title && <div className="fw-semibold text-dark mb-1">{toast.title}</div>}
                <div className="text-secondary">{toast.message}</div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-link text-muted p-0 ms-1"
                onClick={() => onDismiss(toast.id)}
                aria-label="Close notification"
              >
                <BsX size={18} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

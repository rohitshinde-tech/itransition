export default function LoadingSpinner({ message = 'Loading...', fullScreen = false }) {
  const wrapperClass = fullScreen
    ? 'd-flex flex-column align-items-center justify-content-center min-vh-100 bg-light'
    : 'd-flex flex-column align-items-center justify-content-center py-5';

  return (
    <div className={wrapperClass} role="status" aria-live="polite">
      <div className="spinner-border text-primary" aria-hidden="true" />
      <span className="mt-3 text-muted small">{message}</span>
    </div>
  );
}

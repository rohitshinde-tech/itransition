import { Link } from 'react-router-dom';
import AppLogo from '../components/AppLogo';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="ums-auth-wrapper d-flex flex-column justify-content-center align-items-center py-4 px-3">
      <div className="mb-4">
        <Link to="/" className="text-decoration-none">
          <AppLogo />
        </Link>
      </div>

      <main className="ums-auth-card shadow-sm p-4 p-sm-4">
        <header className="mb-4">
          <h1 className="h4 fw-semibold text-dark mb-1">{title}</h1>
          {subtitle && <p className="text-muted small mb-0">{subtitle}</p>}
        </header>
        {children}
      </main>

      <footer className="mt-4 text-center text-muted small">
        Task #5 &middot; User Management System
      </footer>
    </div>
  );
}

import { Link, NavLink } from 'react-router-dom';
import { BsBoxArrowRight, BsPeople } from 'react-icons/bs';
import AppLogo from '../components/AppLogo';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();

  return (
    <div className="min-vh-100 d-flex flex-column">
      <header className="ums-navbar sticky-top">
        <nav className="navbar navbar-expand-md py-2 px-3 px-lg-4" aria-label="Main navigation">
          <div className="container-fluid px-0">
            <div className="d-flex align-items-center gap-3">
              <Link to="/dashboard" className="navbar-brand me-0 py-1">
                <AppLogo compact />
              </Link>
              <div className="d-none d-sm-flex align-items-center">
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `nav-link px-2 py-1 rounded d-inline-flex align-items-center gap-1 small fw-medium ${
                      isActive ? 'text-primary bg-primary-subtle' : 'text-secondary'
                    }`
                  }
                >
                  <BsPeople size={15} aria-hidden="true" />
                  <span>Users</span>
                </NavLink>
              </div>
            </div>

            <div className="d-flex align-items-center gap-2 gap-sm-3 ms-auto">
              {user && (
                <div className="d-none d-md-flex align-items-center gap-2 text-end">
                  <div>
                    <div className="fw-semibold text-dark small lh-sm">{user.name}</div>
                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                      {user.email}
                    </div>
                  </div>
                  <StatusBadge status={user.status} />
                </div>
              )}

              <button
                type="button"
                className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
                onClick={logout}
              >
                <BsBoxArrowRight size={15} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </nav>

        {/* Compact user bar on mobile */}
        {user && (
          <div className="d-flex d-md-none align-items-center justify-content-between px-3 py-2 border-top bg-light">
            <div className="text-truncate me-2">
              <span className="fw-semibold text-dark small">{user.name}</span>
              <span className="text-muted small ms-2">{user.email}</span>
            </div>
            <StatusBadge status={user.status} />
          </div>
        )}
      </header>

      <main className="container-fluid flex-grow-1 py-4 px-3 px-lg-4" style={{ maxWidth: 1320 }}>
        {children}
      </main>
    </div>
  );
}

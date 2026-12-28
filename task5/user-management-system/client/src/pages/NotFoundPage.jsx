import { Link } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';

export default function NotFoundPage() {
  return (
    <AuthLayout title="Page not found" subtitle="The page you requested does not exist.">
      <div className="d-grid gap-2">
        <Link to="/dashboard" className="btn btn-primary fw-medium">
          Go to Dashboard
        </Link>
        <Link to="/login" className="btn btn-outline-secondary btn-sm">
          Go to Login
        </Link>
      </div>
    </AuthLayout>
  );
}

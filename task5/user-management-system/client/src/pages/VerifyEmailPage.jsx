import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BsCheckCircleFill, BsExclamationCircleFill } from 'react-icons/bs';
import AuthLayout from '../layouts/AuthLayout';
import * as authService from '../services/authService';
import { getApiErrorMessage } from '../utils/constants';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const calledRef = useRef(false);

  const [state, setState] = useState({
    status: token ? 'loading' : 'error',
    message: token ? 'Verifying your email address...' : 'Verification token is missing from the link.',
  });

  useEffect(() => {
    if (!token || calledRef.current) return;
    calledRef.current = true;

    let active = true;

    authService
      .verifyEmailToken(token)
      .then((data) => {
        if (!active) return;
        setState({
          status: 'success',
          message: data.message || 'Email verified successfully. Your account is now active.',
        });
      })
      .catch((err) => {
        if (!active) return;
        setState({
          status: 'error',
          message: getApiErrorMessage(err, 'Verification link is invalid or has expired.'),
        });
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Confirming your email address with the User Management System."
    >
      {state.status === 'loading' && (
        <div className="text-center py-4">
          <div className="spinner-border text-primary mb-3" role="status" aria-hidden="true" />
          <p className="text-muted small mb-0">{state.message}</p>
        </div>
      )}

      {state.status === 'success' && (
        <div className="text-center py-2">
          <BsCheckCircleFill size={44} className="text-success mb-3" aria-hidden="true" />
          <h2 className="h5 fw-semibold text-dark mb-2">Verification complete</h2>
          <p className="text-secondary small mb-4">{state.message}</p>
          <div className="d-grid gap-2">
            <Link to="/login" className="btn btn-primary fw-medium">
              Go to Login
            </Link>
            <Link to="/dashboard" className="btn btn-outline-secondary btn-sm">
              Open Dashboard
            </Link>
          </div>
        </div>
      )}

      {state.status === 'error' && (
        <div className="text-center py-2">
          <BsExclamationCircleFill size={44} className="text-danger mb-3" aria-hidden="true" />
          <h2 className="h5 fw-semibold text-dark mb-2">Verification failed</h2>
          <p className="text-secondary small mb-4">{state.message}</p>
          <div className="d-grid gap-2">
            <Link to="/login" className="btn btn-primary fw-medium">
              Go to Login
            </Link>
            <Link to="/register" className="btn btn-outline-secondary btn-sm">
              Register New Account
            </Link>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

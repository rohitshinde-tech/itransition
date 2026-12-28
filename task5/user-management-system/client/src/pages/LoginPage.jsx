import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { BsEye, BsEyeSlash, BsExclamationCircleFill } from 'react-icons/bs';
import AuthLayout from '../layouts/AuthLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { validateLoginForm } from '../utils/validators';
import { getApiErrorMessage } from '../utils/constants';

export default function LoginPage() {
  const { login, isAuthenticated, initializing, authNotice, clearAuthNotice } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (initializing) {
    return <LoadingSpinner fullScreen message="Checking authentication..." />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateLoginForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      const data = await login({
        email: form.email.trim(),
        password: form.password,
      });
      toast.success(`Welcome back, ${data.user.name}.`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Enter your credentials to access the user management dashboard."
    >
      {authNotice && (
        <div
          className="alert alert-warning alert-dismissible d-flex align-items-start gap-2 small py-2 px-3"
          role="alert"
        >
          <BsExclamationCircleFill className="flex-shrink-0 mt-1" aria-hidden="true" />
          <div className="flex-grow-1 pe-3">{authNotice}</div>
          <button
            type="button"
            className="btn-close btn-sm position-static p-1"
            onClick={clearAuthNotice}
            aria-label="Dismiss notice"
          />
        </div>
      )}

      {serverError && (
        <div className="alert alert-danger d-flex align-items-start gap-2 small py-2 px-3" role="alert">
          <BsExclamationCircleFill className="flex-shrink-0 mt-1" aria-hidden="true" />
          <div>{serverError}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-3">
          <label htmlFor="login-email" className="form-label small fw-medium">
            Email address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            className={`form-control ${errors.email ? 'is-invalid' : ''}`}
            placeholder="name@company.com"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            disabled={submitting}
            autoFocus
          />
          {errors.email && <div className="invalid-feedback">{errors.email}</div>}
        </div>

        <div className="mb-4">
          <label htmlFor="login-password" className="form-label small fw-medium">
            Password
          </label>
          <div className="input-group has-validation">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              className={`form-control ${errors.password ? 'is-invalid' : ''}`}
              placeholder="Enter your password"
              autoComplete="current-password"
              value={form.password}
              onChange={handleChange}
              disabled={submitting}
            />
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <BsEyeSlash size={16} /> : <BsEye size={16} />}
            </button>
            {errors.password && <div className="invalid-feedback">{errors.password}</div>}
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary w-100 fw-medium py-2"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              Signing in...
            </>
          ) : (
            'Login'
          )}
        </button>
      </form>

      <div className="text-center mt-4 pt-3 border-top small text-muted">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="fw-medium text-decoration-none">
          Create an account
        </Link>
      </div>
    </AuthLayout>
  );
}

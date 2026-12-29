import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  BsCheckCircleFill,
  BsExclamationCircleFill,
  BsEye,
  BsEyeSlash,
} from 'react-icons/bs';
import AuthLayout from '../layouts/AuthLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { validateRegistrationForm } from '../utils/validators';
import { getApiErrorMessage } from '../utils/constants';

export default function RegisterPage() {
  const { register, isAuthenticated, initializing } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);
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
    const validationErrors = validateRegistrationForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      const data = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });

      const registeredEmail = data?.user?.email;
      if (!registeredEmail) {
        setServerError(
          data?.message ||
            'Registration response was incomplete. Please verify the API configuration and try again.'
        );
        return;
      }

      setSuccessInfo({
        message: data.message || 'Registration successful! You can log in immediately.',
        email: registeredEmail,
        emailStatus: data.emailStatus || (data.emailSent ? 'sent' : 'not_configured'),
        emailErrorCode: data.emailErrorCode || '',
        devVerificationUrl: data.devVerificationUrl || '',
      });
      setForm({ name: '', email: '', password: '', confirmPassword: '' });
      setErrors({});
      if (data.emailStatus === 'failed') {
        toast.warning('Account created, but the verification email could not be sent.');
      } else {
        toast.success('Account created successfully.');
      }
    } catch (err) {
      const fieldErrors = err?.response?.data?.errors;
      if (fieldErrors && typeof fieldErrors === 'object') {
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
      setServerError(getApiErrorMessage(err, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create account"
      subtitle="Register a new account. Email verification is optional to sign in."
    >
      {successInfo ? (
        <div>
          <div className="alert alert-success d-flex align-items-start gap-2 small" role="alert">
            <BsCheckCircleFill className="flex-shrink-0 mt-1" size={16} aria-hidden="true" />
            <div>
              <div className="fw-semibold mb-1">Registration successful</div>
              <div>{successInfo.message}</div>
              <div className="mt-1 text-secondary">
                Account email: <strong>{successInfo.email}</strong> (status: <strong>Unverified</strong>)
              </div>
            </div>
          </div>

          {successInfo.emailStatus === 'failed' && (
            <div className="alert alert-warning d-flex align-items-start gap-2 small" role="alert">
              <BsExclamationCircleFill className="flex-shrink-0 mt-1" size={16} aria-hidden="true" />
              <div>
                <div className="fw-semibold mb-1">Verification email not delivered</div>
                <div>
                  Your account was created as <strong>Unverified</strong> and you can still log in,
                  but the verification email failed to send
                  {successInfo.emailErrorCode ? ` (${successInfo.emailErrorCode})` : ''}.
                </div>
              </div>
            </div>
          )}

          {successInfo.devVerificationUrl && (
            <div className="alert alert-info small" role="note">
              <div className="fw-semibold mb-1">Development Mode Verification Link</div>
              <p className="mb-2 text-secondary">
                SMTP is not configured in this environment. Use the link below to test email verification:
              </p>
              <a href={successInfo.devVerificationUrl} className="btn btn-sm btn-outline-primary">
                Verify Email Now
              </a>
            </div>
          )}

          <Link to="/login" className="btn btn-primary w-100 fw-medium py-2">
            Proceed to Login
          </Link>
        </div>
      ) : (
        <>
          {serverError && (
            <div className="alert alert-danger d-flex align-items-start gap-2 small py-2 px-3" role="alert">
              <BsExclamationCircleFill className="flex-shrink-0 mt-1" aria-hidden="true" />
              <div>{serverError}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="reg-name" className="form-label small fw-medium">
                Full name
              </label>
              <input
                id="reg-name"
                name="name"
                type="text"
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                placeholder="John Doe"
                autoComplete="name"
                value={form.name}
                onChange={handleChange}
                disabled={submitting}
                autoFocus
              />
              {errors.name && <div className="invalid-feedback">{errors.name}</div>}
            </div>

            <div className="mb-3">
              <label htmlFor="reg-email" className="form-label small fw-medium">
                Email address
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                placeholder="name@company.com"
                autoComplete="email"
                value={form.email}
                onChange={handleChange}
                disabled={submitting}
              />
              {errors.email && <div className="invalid-feedback">{errors.email}</div>}
            </div>

            <div className="mb-3">
              <label htmlFor="reg-password" className="form-label small fw-medium">
                Password
              </label>
              <div className="input-group has-validation">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                  placeholder="Enter any non-empty password"
                  autoComplete="new-password"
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
              <div className="form-text">Any non-empty value is accepted.</div>
            </div>

            <div className="mb-4">
              <label htmlFor="reg-confirm-password" className="form-label small fw-medium">
                Confirm password
              </label>
              <input
                id="reg-confirm-password"
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                className={`form-control ${errors.confirmPassword ? 'is-invalid' : ''}`}
                placeholder="Re-enter your password"
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={handleChange}
                disabled={submitting}
              />
              {errors.confirmPassword && (
                <div className="invalid-feedback">{errors.confirmPassword}</div>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary w-100 fw-medium py-2"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Creating account...
                </>
              ) : (
                'Register'
              )}
            </button>
          </form>
        </>
      )}

      <div className="text-center mt-4 pt-3 border-top small text-muted">
        Already have an account?{' '}
        <Link to="/login" className="fw-medium text-decoration-none">
          Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { registerAccount } from '../api.js';
import { Button } from '../components/ui/Button.js';
import { BrandMarkIcon } from '../components/ui/icons.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

export function RegisterPage() {
  useDocumentTitle('Create Account');
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (displayName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username.trim())) {
      setError('Username must be 3–40 characters (letters, numbers, _, ., -).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerAccount({
        displayName: displayName.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      });
      setSuccessMessage(res.message);
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: { registeredIdentifier: res.user.username, registeredMessage: res.message },
        });
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">
            <BrandMarkIcon size={20} />
          </span>
          <div>
            <div className="brand-title">AI Game Factory</div>
            <div className="brand-sub">Creator Studio</div>
          </div>
        </div>

        <div className="auth-header">
          <h1>Create New Account</h1>
          <p className="subtle small-text">
            Register a creator account to build and manage your own games.
          </p>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="auth-success" role="status">
            {successMessage}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="field-label">
            <span>Full Name</span>
            <input
              type="text"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Jane Doe"
              autoComplete="name"
              disabled={submitting}
              required
            />
          </label>

          <label className="field-label">
            <span>Username</span>
            <input
              type="text"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="jane.doe"
              autoComplete="username"
              disabled={submitting}
              required
            />
          </label>

          <label className="field-label">
            <span>Email Address</span>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane@studio.local"
              autoComplete="email"
              disabled={submitting}
              required
            />
          </label>

          <label className="field-label">
            <span>Password (min 8 chars)</span>
            <div className="password-input-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                autoComplete="new-password"
                disabled={submitting}
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <label className="field-label">
            <span>Confirm Password</span>
            <input
              type={showPassword ? 'text' : 'password'}
              className="input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              autoComplete="new-password"
              disabled={submitting}
              required
            />
          </label>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting}
            className="auth-submit-btn"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </Button>
        </form>

        <div className="auth-footer">
          <span className="subtle small-text">Already have an account?</span>{' '}
          <Link to="/login" className="auth-link">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}


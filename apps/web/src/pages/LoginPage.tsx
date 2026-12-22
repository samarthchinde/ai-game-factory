import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { Button } from '../components/ui/Button.js';
import { BrandMarkIcon } from '../components/ui/icons.js';

export function LoginPage() {
  const { status, hasExistingProjects, login, setupAdmin } = useAuth();
  const location = useLocation();
  const navState = (location.state ?? {}) as {
    registeredIdentifier?: string;
    registeredMessage?: string;
  };
  const isSetup = status === 'setup';
  useDocumentTitle(isSetup ? 'Initial Admin Setup' : 'Sign In');

  const [identifier, setIdentifier] = useState(navState.registeredIdentifier ?? '');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim()) {
      setError('Please enter your username or email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (username.trim().length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (!email.trim().includes('@')) {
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
      await setupAdmin({
        username: username.trim(),
        email: email.trim(),
        displayName: displayName.trim() || username.trim(),
        password,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Initial setup failed.');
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

        {isSetup ? (
          <>
            <div className="auth-header">
              <h1>Initialize Administrator Account</h1>
              <p className="subtle small-text">
                Create the first administrator account to secure this workspace.
                {hasExistingProjects
                  ? ' Existing local projects, versions, and assets will be assigned to this account.'
                  : ''}
              </p>
            </div>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            {navState.registeredMessage && !error && (
              <div className="auth-success" role="status">
                {navState.registeredMessage}
              </div>
            )}

            <form className="auth-form" onSubmit={handleSetup} noValidate>
              <label className="field-label">
                <span>Username</span>
                <input
                  type="text"
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  autoComplete="username"
                  disabled={submitting}
                  required
                />
              </label>

              <label className="field-label">
                <span>Email</span>
                <input
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@studio.local"
                  autoComplete="email"
                  disabled={submitting}
                  required
                />
              </label>

              <label className="field-label">
                <span>Display Name</span>
                <input
                  type="text"
                  className="input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Studio Administrator"
                  disabled={submitting}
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

              <Button type="submit" variant="primary" size="lg" disabled={submitting} className="auth-submit-btn">
                {submitting ? 'Creating Administrator...' : 'Create Admin & Enter Studio'}
              </Button>
            </form>
          </>
        ) : (
          <>
            <div className="auth-header">
              <h1>Sign in to Studio</h1>
              <p className="subtle small-text">
                Enter your assigned username or email and password to access your workspace.
              </p>
            </div>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            {navState.registeredMessage && !error && (
              <div className="auth-success" role="status">
                {navState.registeredMessage}
              </div>
            )}

            <form className="auth-form" onSubmit={handleLogin} noValidate>
              <label className="field-label">
                <span>Username or Email</span>
                <input
                  type="text"
                  className="input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username or email@studio.local"
                  autoComplete="username"
                  autoFocus
                  disabled={submitting}
                  required
                />
              </label>

              <label className="field-label">
                <span>Password</span>
                <div className="password-input-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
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

              <Button type="submit" variant="primary" size="lg" disabled={submitting} className="auth-submit-btn">
                {submitting ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            <div className="auth-footer">
              <span className="subtle small-text">New to AI Game Factory?</span>{' '}
              <Link to="/register" className="auth-link">
                Create New Account (Sign Up)
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}


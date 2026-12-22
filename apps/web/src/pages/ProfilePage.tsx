import { useState, type FormEvent } from 'react';
import { changeOwnPassword, updateOwnProfile } from '../api.js';
import { useAuth } from '../auth/AuthContext.js';
import { Button } from '../components/ui/Button.js';
import { useToast } from '../components/ui/Toast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

export function ProfilePage() {
  useDocumentTitle('My Profile');
  const { user, setUser, logout } = useAuth();
  const { notify } = useToast();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !email.trim().includes('@')) {
      notify({ tone: 'err', title: 'Please enter a valid display name and email.' });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateOwnProfile({
        displayName: displayName.trim(),
        email: email.trim(),
      });
      setUser(res.user);
      notify({ tone: 'ok', title: 'Profile updated.' });
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      notify({ tone: 'err', title: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8) {
      notify({ tone: 'err', title: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      notify({ tone: 'err', title: 'New passwords do not match.' });
      return;
    }
    setSavingPassword(true);
    try {
      await changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify({ tone: 'ok', title: 'Password changed. Other sessions have been signed out.' });
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to change password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header-row">
        <div>
          <h1>Account Profile</h1>
          <p className="subtle small-text">
            Signed in as <strong>@{user.username}</strong> ({user.role})
          </p>
        </div>
        <Button variant="secondary" onClick={() => void logout()}>
          Sign Out
        </Button>
      </div>

      <div className="profile-grid">
        <section className="panel">
          <h2 className="panel-title">Profile Details</h2>
          <form className="auth-form" onSubmit={handleSaveProfile}>
            <label className="field-label">
              <span>Username</span>
              <input type="text" className="input" value={user.username} disabled />
            </label>

            <label className="field-label">
              <span>Display Name</span>
              <input
                type="text"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={savingProfile}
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
                disabled={savingProfile}
                required
              />
            </label>

            <div className="row-wrap">
              <Button type="submit" variant="primary" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </form>
        </section>

        <section className="panel">
          <h2 className="panel-title">Change Password</h2>
          <form className="auth-form" onSubmit={handleChangePassword}>
            <label className="field-label">
              <span>Current Password</span>
              <input
                type="password"
                className="input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                disabled={savingPassword}
                required
              />
            </label>

            <label className="field-label">
              <span>New Password (min 8 chars)</span>
              <input
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                disabled={savingPassword}
                required
              />
            </label>

            <label className="field-label">
              <span>Confirm New Password</span>
              <input
                type="password"
                className="input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                disabled={savingPassword}
                required
              />
            </label>

            <div className="row-wrap">
              <Button type="submit" variant="primary" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUsers,
  resetAdminUserPassword,
  updateAdminUser,
  type AuthUser,
} from '../api.js';
import { useAuth } from '../auth/AuthContext.js';
import { Button } from '../components/ui/Button.js';
import { Modal } from '../components/ui/Modal.js';
import { useToast } from '../components/ui/Toast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

function formatDate(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function AdminUsersPage() {
  useDocumentTitle('User Management');
  const { user: currentUser } = useAuth();
  const { notify } = useToast();

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');
  const [busy, setBusy] = useState(false);

  const [editTarget, setEditTarget] = useState<AuthUser | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<'user' | 'admin'>('user');
  const [editActive, setEditActive] = useState(true);

  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetPw, setResetPw] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);
  const [reassignOnDelete, setReassignOnDelete] = useState(true);

  const loadUsers = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const res = await fetchAdminUsers(query);
      setUsers(res.users);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to load users.' });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      void loadUsers(search);
    }
  }, [currentUser?.role, loadUsers, search]);

  if (currentUser?.role !== 'admin') {
    return (
      <div className="page-stack">
        <div className="panel">
          <h1>Access Denied</h1>
          <p className="subtle">Administrator privileges are required to view User Management.</p>
        </div>
      </div>
    );
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createAdminUser({
        username: newUsername.trim(),
        email: newEmail.trim(),
        displayName: newDisplayName.trim() || newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      notify({ tone: 'ok', title: `Created user @${newUsername.trim()}` });
      setCreateOpen(false);
      setNewUsername('');
      setNewEmail('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('user');
      await loadUsers(search);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to create user.' });
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (u: AuthUser) => {
    setEditTarget(u);
    setEditUsername(u.username);
    setEditEmail(u.email);
    setEditDisplayName(u.displayName);
    setEditRole(u.role);
    setEditActive(u.isActive);
  };

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setBusy(true);
    try {
      await updateAdminUser(editTarget.id, {
        username: editUsername.trim(),
        email: editEmail.trim(),
        displayName: editDisplayName.trim(),
        role: editRole,
        isActive: editActive,
      });
      notify({ tone: 'ok', title: `Updated @${editUsername.trim()}` });
      setEditTarget(null);
      await loadUsers(search);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to update user.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (u: AuthUser) => {
    setBusy(true);
    try {
      await updateAdminUser(u.id, { isActive: !u.isActive });
      notify({ tone: 'ok', title: `${u.isActive ? 'Deactivated' : 'Activated'} @${u.username}` });
      await loadUsers(search);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to update account status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusy(true);
    try {
      await resetAdminUserPassword(resetTarget.id, resetPw);
      notify({ tone: 'ok', title: `Password reset for @${resetTarget.username}. Active sessions invalidated.` });
      setResetTarget(null);
      setResetPw('');
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to reset password.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteAdminUser(deleteTarget.id, reassignOnDelete);
      notify({ tone: 'ok', title: `Deleted user @${deleteTarget.username}` });
      setDeleteTarget(null);
      await loadUsers(search);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to delete user.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header-row">
        <div>
          <h1>User Management</h1>
          <p className="subtle small-text">
            Manage team member accounts, roles, account status, and password resets.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          + Create User
        </Button>
      </div>

      <div className="panel">
        <div className="admin-toolbar">
          <input
            type="search"
            className="input admin-search-input"
            placeholder="Search by username, email, or display name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search users"
          />
          <span className="caption-text subtle">{users.length} account(s)</span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Projects</th>
                <th>Created</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="subtle">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="subtle">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="admin-user-cell">
                          <strong>{u.displayName}</strong>
                          <span className="caption-text subtle">
                            @{u.username} · {u.email}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`role-badge role-${u.role}`}>{u.role}</span>
                      </td>
                      <td>
                        <span className={`status-badge ${u.isActive ? 'status-active' : 'status-inactive'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>{u.projectCount ?? 0}</td>
                      <td className="caption-text">{formatDate(u.createdAt)}</td>
                      <td className="caption-text">{formatDate(u.lastLoginAt)}</td>
                      <td>
                        <div className="admin-actions">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(u)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPw('');
                            }}
                          >
                            Reset PW
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isSelf || busy}
                            onClick={() => void handleToggleActive(u)}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={isSelf || busy}
                            onClick={() => setDeleteTarget(u)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={createOpen} title="Create Team Member Account" onClose={() => setCreateOpen(false)}>
        <form className="auth-form" onSubmit={handleCreate}>
          <label className="field-label">
            <span>Username</span>
            <input
              type="text"
              className="input"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="jane.doe"
              required
            />
          </label>
          <label className="field-label">
            <span>Email</span>
            <input
              type="email"
              className="input"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="jane@studio.local"
              required
            />
          </label>
          <label className="field-label">
            <span>Display Name</span>
            <input
              type="text"
              className="input"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="Jane Doe"
              required
            />
          </label>
          <label className="field-label">
            <span>Role</span>
            <select
              className="input"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
            >
              <option value="user">User (Creator)</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          <label className="field-label">
            <span>Initial Password (min 8 chars)</span>
            <input
              type="password"
              className="input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </label>
          <div className="row-wrap">
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Creating...' : 'Create Account'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editTarget)}
        title={editTarget ? `Edit @${editTarget.username}` : 'Edit User'}
        onClose={() => setEditTarget(null)}
      >
        <form className="auth-form" onSubmit={handleEdit}>
          <label className="field-label">
            <span>Username</span>
            <input
              type="text"
              className="input"
              value={editUsername}
              onChange={(e) => setEditUsername(e.target.value)}
              required
            />
          </label>
          <label className="field-label">
            <span>Email</span>
            <input
              type="email"
              className="input"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              required
            />
          </label>
          <label className="field-label">
            <span>Display Name</span>
            <input
              type="text"
              className="input"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              required
            />
          </label>
          <label className="field-label">
            <span>Role</span>
            <select
              className="input"
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as 'user' | 'admin')}
              disabled={editTarget?.id === currentUser.id}
            >
              <option value="user">User (Creator)</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              disabled={editTarget?.id === currentUser.id}
            />
            <span>Account is active</span>
          </label>
          <div className="row-wrap">
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Saving...' : 'Save Changes'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        title={resetTarget ? `Reset Password for @${resetTarget.username}` : 'Reset Password'}
        onClose={() => setResetTarget(null)}
      >
        <form className="auth-form" onSubmit={handleResetPassword}>
          <p className="subtle small-text">
            Resetting the password immediately signs out all active sessions for this user.
          </p>
          <label className="field-label">
            <span>New Password (min 8 chars)</span>
            <input
              type="password"
              className="input"
              value={resetPw}
              onChange={(e) => setResetPw(e.target.value)}
              required
            />
          </label>
          <div className="row-wrap">
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Resetting...' : 'Reset Password'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete @${deleteTarget.username}?` : 'Delete User'}
        onClose={() => setDeleteTarget(null)}
      >
        <div className="auth-form">
          <p className="subtle small-text">
            This permanently deletes <strong>@{deleteTarget?.username}</strong>. Choose how to handle their{' '}
            {deleteTarget?.projectCount ?? 0} project(s):
          </p>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={reassignOnDelete}
              onChange={(e) => setReassignOnDelete(e.target.checked)}
            />
            <span>Reassign their projects and assets to your admin account</span>
          </label>
          <div className="row-wrap">
            <Button type="button" variant="danger" disabled={busy} onClick={() => void handleDelete()}>
              {busy ? 'Deleting...' : 'Confirm Delete'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

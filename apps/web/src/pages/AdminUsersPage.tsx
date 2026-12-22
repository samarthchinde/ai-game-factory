import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUserActivity,
  fetchAdminUsers,
  resetAdminUserPassword,
  updateAdminUser,
  type AuthUser,
  type LoginActivityRecord,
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
  const [roleFilter, setRoleFilter] = useState<'' | 'admin' | 'user'>('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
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

  const [detailTarget, setDetailTarget] = useState<AuthUser | null>(null);
  const [detailActivity, setDetailActivity] = useState<LoginActivityRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminUsers({
        q: search,
        role: roleFilter,
        status: statusFilter,
      });
      setUsers(res.users);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to load users.' });
    } finally {
      setLoading(false);
    }
  }, [notify, roleFilter, search, statusFilter]);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      void loadUsers();
    }
  }, [currentUser?.role, loadUsers]);

  const openDetails = async (u: AuthUser) => {
    setDetailTarget(u);
    setDetailActivity([]);
    setDetailLoading(true);
    try {
      const res = await fetchAdminUserActivity(u.id);
      setDetailTarget(res.user);
      setDetailActivity(res.activity);
    } catch (err) {
      notify({ tone: 'err', title: err instanceof Error ? err.message : 'Failed to load user activity.' });
    } finally {
      setDetailLoading(false);
    }
  };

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
      await loadUsers();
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
      await loadUsers();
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
      await loadUsers();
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
      await loadUsers();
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
          <div className="admin-filters">
            <input
              type="search"
              className="input admin-search-input"
              placeholder="Search by full name, username, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search users"
            />
            <select
              className="input admin-filter-select"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as '' | 'admin' | 'user')}
              aria-label="Filter by role"
            >
              <option value="">All Roles</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>
            <select
              className="input admin-filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | 'active' | 'inactive')}
              aria-label="Filter by status"
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <span className="caption-text subtle">{users.length} account(s)</span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Created</th>
                <th>Last Login</th>
                <th>Logins</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="subtle">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={9} className="subtle">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.displayName}</strong>
                      </td>
                      <td>@{u.username}</td>
                      <td className="caption-text">{u.email}</td>
                      <td>
                        <span className={`role-badge role-${u.role}`}>{u.role}</span>
                      </td>
                      <td>
                        <span className={`status-badge ${u.isActive ? 'status-active' : 'status-inactive'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="caption-text">{formatDate(u.createdAt)}</td>
                      <td className="caption-text">{formatDate(u.lastLoginAt)}</td>
                      <td>{u.loginCount ?? 0}</td>
                      <td>
                        <div className="admin-actions">
                          <Button size="sm" variant="secondary" onClick={() => void openDetails(u)}>
                            Details
                          </Button>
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
      <Modal
        open={Boolean(detailTarget)}
        title={detailTarget ? `User Details — ${detailTarget.displayName}` : 'User Details'}
        onClose={() => setDetailTarget(null)}
      >
        {detailTarget && (
          <div className="auth-form">
            <div className="detail-kv-grid">
              <div>
                <span className="caption-text subtle">Username</span>
                <div>@{detailTarget.username}</div>
              </div>
              <div>
                <span className="caption-text subtle">Email</span>
                <div>{detailTarget.email}</div>
              </div>
              <div>
                <span className="caption-text subtle">Role & Status</span>
                <div>
                  {detailTarget.role} · {detailTarget.isActive ? 'Active' : 'Inactive'}
                </div>
              </div>
              <div>
                <span className="caption-text subtle">Projects / Total Logins</span>
                <div>
                  {detailTarget.projectCount ?? 0} project(s) · {detailTarget.loginCount ?? 0} login(s)
                </div>
              </div>
              <div>
                <span className="caption-text subtle">Created</span>
                <div className="caption-text">{formatDate(detailTarget.createdAt)}</div>
              </div>
              <div>
                <span className="caption-text subtle">Last Login</span>
                <div className="caption-text">{formatDate(detailTarget.lastLoginAt)}</div>
              </div>
            </div>

            <div className="activity-section">
              <strong className="small-text">Recent Login Activity</strong>
              {detailLoading ? (
                <p className="caption-text subtle">Loading login history...</p>
              ) : detailActivity.length === 0 ? (
                <p className="caption-text subtle">No login activity recorded yet.</p>
              ) : (
                <div className="activity-list">
                  {detailActivity.map((act) => (
                    <div key={act.id} className="activity-row">
                      <span
                        className={`status-badge ${act.eventType === 'login_success' ? 'status-active' : 'status-inactive'}`}
                      >
                        {act.eventType === 'login_success' ? 'Success' : 'Failed'}
                      </span>
                      <span className="caption-text">
                        {act.failureReason ? `(${act.failureReason}) ` : ''}
                        {act.ipAddress ?? 'local'}
                      </span>
                      <span className="caption-text subtle">{formatDate(act.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { type ProjectItem } from '../api.js';
import { useAuth } from '../auth/AuthContext.js';
import {
  BrandMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GridIcon,
  HomeIcon,
  KeyboardIcon,
  LayersIcon,
  MoonIcon,
  PlusIcon,
  SettingsIcon,
  SunIcon,
} from './ui/icons.js';

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate?: () => void;
  recentProjects: ProjectItem[];
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  onNavigate,
  recentProjects,
  resolvedTheme,
  onToggleTheme,
  onOpenShortcuts,
}: SidebarProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const userName = user?.displayName || user?.username || 'User';
  const roleLabel = user?.role === 'admin' ? 'Administrator' : 'Creator';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <aside className="studio-sidebar" aria-label="Studio navigation">
      <div className="sidebar-top">
        <div className="sidebar-brand-row">
          <NavLink to="/" className="brand-lockup" onClick={onNavigate}>
            <span className="brand-mark" aria-hidden="true">
              <BrandMarkIcon size={18} />
            </span>
            <span className="brand-text">
              <span className="brand-title">AI Game Factory</span>
              <span className="brand-sub">Creator Studio</span>
            </span>
          </NavLink>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRightIcon size={15} /> : <ChevronLeftIcon size={15} />}
          </button>
        </div>

        <div>
          <div className="sidebar-section-label">Studio</div>
          <nav className="sidebar-nav" aria-label="Main navigation">
            <NavLink
              to="/"
              end
              onClick={onNavigate}
              title={collapsed ? 'Home' : undefined}
              className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
            >
              <HomeIcon size={16} />
              <span className="nav-label">Home</span>
            </NavLink>

            <NavLink
              to="/create"
              onClick={onNavigate}
              title={collapsed ? 'Create Game' : undefined}
              className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
            >
              <PlusIcon size={16} />
              <span className="nav-label">Create Game</span>
            </NavLink>

            <NavLink
              to="/projects"
              onClick={onNavigate}
              title={collapsed ? 'My Projects' : undefined}
              className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
            >
              <GridIcon size={16} />
              <span className="nav-label">My Projects</span>
            </NavLink>

            <Link
              to="/create#templates"
              onClick={onNavigate}
              title={collapsed ? 'Templates' : undefined}
              className="sidebar-link"
            >
              <LayersIcon size={16} />
              <span className="nav-label">Templates</span>
            </Link>

            <NavLink
              to="/settings"
              onClick={onNavigate}
              title={collapsed ? 'Settings' : undefined}
              className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
            >
              <SettingsIcon size={16} />
              <span className="nav-label">Settings</span>
            </NavLink>

            {user?.role === 'admin' && (
              <NavLink
                to="/admin/users"
                onClick={onNavigate}
                title={collapsed ? 'User Management' : undefined}
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <LayersIcon size={16} />
                <span className="nav-label">User Management</span>
              </NavLink>
            )}
          </nav>
        </div>

        {recentProjects.length > 0 && (
          <div className="sidebar-recent-wrap">
            <div className="sidebar-section-label">Recent Games</div>
            {recentProjects.slice(0, 5).map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                onClick={onNavigate}
                className="sidebar-recent-link"
                title={p.name}
              >
                <span className="truncate">{p.name}</span>
                <span className={`sidebar-recent-dot status-${p.status}`} aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="sidebar-footer" ref={menuRef}>
        {menuOpen && (
          <div className="sidebar-user-menu" role="menu" aria-label="Workspace menu">
            <button
              type="button"
              role="menuitem"
              className="menu-item-btn"
              onClick={() => {
                setMenuOpen(false);
                navigate('/profile');
                onNavigate?.();
              }}
            >
              <HomeIcon size={15} />
              <span>Account Profile</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item-btn"
              onClick={() => {
                setMenuOpen(false);
                navigate('/settings');
                onNavigate?.();
              }}
            >
              <SettingsIcon size={15} />
              <span>Settings & Diagnostics</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item-btn"
              onClick={() => {
                onToggleTheme();
                setMenuOpen(false);
              }}
            >
              {resolvedTheme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
              <span>{resolvedTheme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item-btn"
              onClick={() => {
                setMenuOpen(false);
                onOpenShortcuts();
              }}
            >
              <KeyboardIcon size={15} />
              <span>Keyboard Shortcuts</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item-btn"
              onClick={() => {
                setMenuOpen(false);
                void logout();
              }}
            >
              <ChevronLeftIcon size={15} />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        <button
          type="button"
          className="sidebar-user-btn"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          title={`Signed in as ${userName} (${roleLabel})`}
        >
          <span className="sidebar-avatar" aria-hidden="true">
            {userName.slice(0, 2).toUpperCase()}
          </span>
          <span className="sidebar-user-meta">
            <strong className="small-text truncate">{userName}</strong>
            <span className="caption-text subtle">{roleLabel}</span>
          </span>
        </button>
      </div>
    </aside>
  );
}

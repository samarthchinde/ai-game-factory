import { Link, useLocation } from 'react-router-dom';
import { ModelStatusBar } from './ModelStatusBar.js';
import { MenuIcon, MoonIcon, SearchIcon, SunIcon } from './ui/icons.js';
import { Kbd } from './ui/Primitives.js';

export interface TopBarProps {
  serverStatus: 'checking' | 'ok' | 'unreachable';
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onToggleMobileNav: () => void;
  onOpenPalette: () => void;
  projectTitle?: string;
}

function getBreadcrumbs(pathname: string, projectTitle?: string) {
  if (pathname === '/') return [{ label: 'Overview' }];
  if (pathname === '/create') return [{ label: 'Create Game' }];
  if (pathname === '/projects') return [{ label: 'My Projects' }];
  if (pathname.startsWith('/projects/')) {
    return [
      { label: 'My Projects', to: '/projects' },
      { label: projectTitle || 'Project Studio' },
    ];
  }
  if (pathname === '/settings') return [{ label: 'Settings & Diagnostics' }];
  if (pathname === '/profile') return [{ label: 'Account Profile' }];
  if (pathname === '/admin/users') return [{ label: 'User Management' }];
  return [{ label: 'Not Found' }];
}

export function TopBar({
  serverStatus,
  resolvedTheme,
  onToggleTheme,
  onToggleMobileNav,
  onOpenPalette,
  projectTitle,
}: TopBarProps) {
  const { pathname } = useLocation();
  const crumbs = getBreadcrumbs(pathname, projectTitle);
  const badgeLabel =
    serverStatus === 'ok'
      ? 'Server: OK'
      : serverStatus === 'unreachable'
        ? 'Server: unreachable'
        : 'Server: checking...';

  return (
    <header className="studio-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn mobile-menu-btn"
          onClick={onToggleMobileNav}
          aria-label="Toggle navigation"
        >
          <MenuIcon size={16} />
        </button>
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link to="/" className="breadcrumb-link">
            Studio
          </Link>
          {crumbs.map((c) => (
            <span key={c.label} className="row-wrap">
              <span aria-hidden="true">/</span>
              {c.to ? (
                <Link to={c.to} className="breadcrumb-link">
                  {c.label}
                </Link>
              ) : (
                <span className="breadcrumb-current">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="cmd-trigger-btn"
          onClick={onOpenPalette}
          aria-label="Open command palette"
        >
          <SearchIcon size={14} />
          <span className="cmd-trigger-label">Search...</span>
          <Kbd>⌘K</Kbd>
        </button>

        <ModelStatusBar />

        <span
          className={`status-pill ${serverStatus}`}
          role="status"
          title={`Backend API status: ${badgeLabel}`}
        >
          <span className="status-dot" aria-hidden="true" />
          <span className="status-pill-text">{badgeLabel}</span>
        </span>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {resolvedTheme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
        </button>
      </div>
    </header>
  );
}

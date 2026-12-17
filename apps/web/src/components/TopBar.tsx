import { useLocation } from 'react-router-dom';

export interface TopBarProps {
  serverStatus: 'checking' | 'ok' | 'unreachable';
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onToggleMobileNav: () => void;
}

function getBreadcrumbLabel(pathname: string): string {
  if (pathname === '/') return 'Create Game';
  if (pathname === '/projects') return 'My Projects';
  if (pathname.startsWith('/projects/')) return 'Project Studio';
  if (pathname === '/settings') return 'Settings & Diagnostics';
  return 'Studio';
}

export function TopBar({
  serverStatus,
  theme,
  onToggleTheme,
  onToggleMobileNav,
}: TopBarProps) {
  const { pathname } = useLocation();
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
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <div className="breadcrumbs" aria-label="Breadcrumb">
          <span className="breadcrumb-root">Studio</span>
          <span aria-hidden="true">/</span>
          <span className="breadcrumb-current">{getBreadcrumbLabel(pathname)}</span>
        </div>
      </div>

      <div className="topbar-right">
        <span className={`status-pill ${serverStatus}`} role="status">
          <span className="status-dot" aria-hidden="true" />
          {badgeLabel}
        </span>
        <button
          type="button"
          className="chip-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? '☀ Light' : '☾ Dark'}
        </button>
      </div>
    </header>
  );
}


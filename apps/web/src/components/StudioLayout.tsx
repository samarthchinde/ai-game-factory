import { useState, type ReactNode } from 'react';
import { ModelStatusBar } from './ModelStatusBar.js';
import { Sidebar } from './Sidebar.js';
import { TopBar } from './TopBar.js';

export interface StudioLayoutProps {
  serverStatus: 'checking' | 'ok' | 'unreachable';
  children: ReactNode;
}

export function StudioLayout({ serverStatus, children }: StudioLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = globalThis.localStorage?.getItem('gf_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      globalThis.localStorage?.setItem('gf_theme', next);
      document.documentElement.setAttribute('data-theme', next);
    } catch {
      // ignore
    }
  }

  return (
    <div
      className={`studio-shell${collapsed ? ' sidebar-collapsed' : ''}${
        mobileOpen ? ' mobile-nav-open' : ''
      }`}
    >
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        onNavigate={() => setMobileOpen(false)}
      />
      <div className="studio-main-col">
        <TopBar
          serverStatus={serverStatus}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onToggleMobileNav={() => setMobileOpen((o) => !o)}
        />
        <ModelStatusBar />
        <main className="studio-workspace">{children}</main>
      </div>
    </div>
  );
}


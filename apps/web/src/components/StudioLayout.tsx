import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  fetchProjects,
  fetchTemplates,
  type HealthResponse,
  type ProjectItem,
  type TemplateSummary,
} from '../api.js';
import { CommandPalette } from './CommandPalette.js';
import { ShortcutsModal } from './ShortcutsModal.js';
import { Sidebar } from './Sidebar.js';
import { TopBar } from './TopBar.js';

export interface StudioLayoutProps {
  serverStatus: 'checking' | 'ok' | 'unreachable';
  serverInfo?: HealthResponse;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  children: ReactNode;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

export function StudioLayout({
  serverStatus,
  serverInfo,
  resolvedTheme,
  onToggleTheme,
  children,
}: StudioLayoutProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [recentProjects, setRecentProjects] = useState<ProjectItem[]>([]);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const pendingG = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchProjects(10, 0)
      .then((res) => {
        if (!cancelled) setRecentProjects(res.items);
      })
      .catch(() => undefined);
    fetchTemplates()
      .then((res) => {
        if (!cancelled) setTemplates(res.templates);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (isEditableTarget(e.target) || paletteOpen || shortcutsOpen) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }

      const lower = e.key.toLowerCase();
      if (pendingG.current !== null) {
        window.clearTimeout(pendingG.current);
        pendingG.current = null;
        if (lower === 'p') {
          e.preventDefault();
          navigate('/projects');
        } else if (lower === 'h') {
          e.preventDefault();
          navigate('/');
        } else if (lower === 's') {
          e.preventDefault();
          navigate('/settings');
        }
        return;
      }

      if (lower === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        pendingG.current = window.setTimeout(() => {
          pendingG.current = null;
        }, 700);
      } else if (lower === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        navigate('/create');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, paletteOpen, shortcutsOpen]);

  const activeProjectTitle = pathname.startsWith('/projects/')
    ? recentProjects.find((p) => pathname === `/projects/${p.id}`)?.name
    : undefined;

  const isLanding = pathname === '/';

  return (
    <div
      className={`studio-shell${collapsed ? ' sidebar-collapsed' : ''}${
        mobileOpen ? ' mobile-nav-open' : ''
      }`}
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div
        className="mobile-drawer-backdrop"
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        onNavigate={() => setMobileOpen(false)}
        recentProjects={recentProjects}
        resolvedTheme={resolvedTheme}
        onToggleTheme={onToggleTheme}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <div className="studio-main-col">
        <TopBar
          serverStatus={serverStatus}
          resolvedTheme={resolvedTheme}
          onToggleTheme={onToggleTheme}
          onToggleMobileNav={() => setMobileOpen((o) => !o)}
          onOpenPalette={() => setPaletteOpen(true)}
          projectTitle={activeProjectTitle}
        />

        <main
          id="main-content"
          className={`studio-workspace${isLanding ? ' full-bleed' : ''}`}
        >
          {children}
        </main>

        <footer className="studio-footer">
          <span>
            Parivestra AI Game Factory · Studio v{serverInfo?.version ?? '0.1.0'} · 100% Local-First
          </span>
          <div className="footer-links">
            <Link to="/create">Create</Link>
            <Link to="/projects">Library</Link>
            <Link to="/settings">Diagnostics</Link>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setShortcutsOpen(true)}
            >
              Shortcuts (?)
            </button>
          </div>
        </footer>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        projects={recentProjects}
        templates={templates}
        resolvedTheme={resolvedTheme}
        onToggleTheme={onToggleTheme}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}

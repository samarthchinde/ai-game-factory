import { useEffect, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { fetchHealth, type HealthResponse } from './api.js';
import { ModelStatusBar } from './components/ModelStatusBar.js';
import { CreatePage } from './pages/CreatePage.js';
import { ProjectDetailPage } from './pages/ProjectDetailPage.js';
import { ProjectsPage } from './pages/ProjectsPage.js';
import { SettingsPage } from './pages/SettingsPage.js';

type ServerState =
  | { status: 'checking' }
  | { status: 'ok'; info: HealthResponse }
  | { status: 'unreachable' };

export function App() {
  const [server, setServer] = useState<ServerState>({ status: 'checking' });

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const info = await fetchHealth();
        if (!cancelled && info.status === 'ok') {
          setServer({ status: 'ok', info });
        } else if (!cancelled) {
          setServer({ status: 'unreachable' });
        }
      } catch {
        if (!cancelled) {
          setServer({ status: 'unreachable' });
        }
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const badgeLabel =
    server.status === 'ok'
      ? 'Server: OK'
      : server.status === 'unreachable'
        ? 'Server: unreachable'
        : 'Server: checking...';

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <NavLink to="/" className="brand">
            AI Game Factory
          </NavLink>
          <nav className="nav-links" aria-label="Main navigation">
            <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Create
            </NavLink>
            <NavLink
              to="/projects"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              Projects
            </NavLink>
            <NavLink
              to="/settings"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              Settings
            </NavLink>
          </nav>
          <span className={`status-badge ${server.status}`} role="status">
            {badgeLabel}
          </span>
        </div>
      </header>
      <ModelStatusBar />

      <main className="main-content">
        <Routes>
          <Route path="/" element={<CreatePage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}

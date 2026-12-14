import { useEffect, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { fetchHealth, getApiBaseUrl, type HealthResponse } from './api.js';

type ServerState =
  | { status: 'checking' }
  | { status: 'ok'; info: HealthResponse }
  | { status: 'unreachable' };

function CreatePage() {
  const [prompt, setPrompt] = useState('');

  return (
    <section className="card">
      <h1>Create a Game</h1>
      <p className="muted">
        Describe your game idea in plain words. Prompt-to-game generation will be wired up in the
        next milestone.
      </p>
      <label htmlFor="game-prompt">Game idea</label>
      <textarea
        id="game-prompt"
        className="prompt-preview"
        placeholder="Example: A two-minute quiz game where students guess Indian cities from clues"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
      />
      <button type="button" className="btn" disabled>
        Generate Game (Coming in Prompt 2)
      </button>
    </section>
  );
}

function ProjectsPage() {
  return (
    <section className="card">
      <h1>Projects</h1>
      <p className="muted">
        Your generated games, immutable version history, QA reports, and platform exports will
        appear here.
      </p>
    </section>
  );
}

function SettingsPage({ server }: { server: ServerState }) {
  return (
    <section className="card">
      <h1>Settings</h1>
      <p className="muted">Local environment and API connection status.</p>
      <ul>
        <li>
          <strong>API Base URL:</strong> <code>{getApiBaseUrl()}</code>
        </li>
        <li>
          <strong>Server Status:</strong>{' '}
          {server.status === 'ok'
            ? `OK (v${server.info.version}, db: ${server.info.db})`
            : server.status}
        </li>
      </ul>
    </section>
  );
}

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

      <main className="main-content">
        <Routes>
          <Route path="/" element={<CreatePage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/settings" element={<SettingsPage server={server} />} />
        </Routes>
      </main>
    </div>
  );
}


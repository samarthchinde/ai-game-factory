import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { fetchHealth, type HealthResponse } from './api.js';
import { StudioLayout } from './components/StudioLayout.js';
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

  return (
    <StudioLayout serverStatus={server.status}>
      <Routes>
        <Route path="/" element={<CreatePage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </StudioLayout>
  );
}

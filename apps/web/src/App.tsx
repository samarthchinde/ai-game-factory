import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { fetchHealth, type HealthResponse } from './api.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { ModelStatusProvider } from './components/ModelStatusBar.js';
import { StudioLayout } from './components/StudioLayout.js';
import { ToastProvider } from './components/ui/Toast.js';
import { usePreferences } from './hooks/usePreferences.js';
import { CreatePage } from './pages/CreatePage.js';
import { LandingPage } from './pages/LandingPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { ProjectDetailPage } from './pages/ProjectDetailPage.js';
import { ProjectsPage } from './pages/ProjectsPage.js';
import { SettingsPage } from './pages/SettingsPage.js';

type ServerState =
  | { status: 'checking' }
  | { status: 'ok'; info: HealthResponse }
  | { status: 'unreachable' };

export function App() {
  const [server, setServer] = useState<ServerState>({ status: 'checking' });
  const prefs = usePreferences();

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

  const serverInfo = server.status === 'ok' ? server.info : undefined;

  return (
    <ErrorBoundary>
      <ToastProvider>
        <ModelStatusProvider>
          <StudioLayout
            serverStatus={server.status}
            serverInfo={serverInfo}
            resolvedTheme={prefs.resolvedTheme}
            onToggleTheme={prefs.toggleTheme}
          >
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/create" element={<CreatePage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
              <Route
                path="/settings"
                element={
                  <SettingsPage
                    serverInfo={serverInfo}
                    themePref={prefs.themePref}
                    onThemePrefChange={prefs.setThemePref}
                    density={prefs.density}
                    onDensityChange={prefs.setDensity}
                    reducedMotion={prefs.reducedMotion}
                    onReducedMotionChange={prefs.setReducedMotion}
                  />
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </StudioLayout>
        </ModelStatusProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

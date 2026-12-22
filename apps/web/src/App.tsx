import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { fetchHealth, type HealthResponse } from './api.js';
import { AuthProvider, useAuth } from './auth/AuthContext.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { ModelStatusProvider } from './components/ModelStatusBar.js';
import { StudioLayout } from './components/StudioLayout.js';
import { ToastProvider } from './components/ui/Toast.js';
import { usePreferences } from './hooks/usePreferences.js';
import { AdminUsersPage } from './pages/AdminUsersPage.js';
import { CreatePage } from './pages/CreatePage.js';
import { LandingPage } from './pages/LandingPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { ProfilePage } from './pages/ProfilePage.js';
import { ProjectDetailPage } from './pages/ProjectDetailPage.js';
import { ProjectsPage } from './pages/ProjectsPage.js';
import { RegisterPage } from './pages/RegisterPage.js';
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
        <AuthProvider>
          <AppShell
            serverStatus={server.status}
            serverInfo={serverInfo}
            prefs={prefs}
          />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

function AppShell({
  serverStatus,
  serverInfo,
  prefs,
}: {
  serverStatus: ServerState['status'];
  serverInfo: HealthResponse | undefined;
  prefs: ReturnType<typeof usePreferences>;
}) {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <div className="auth-shell">
        <div className="auth-card auth-loading">Checking studio session...</div>
      </div>
    );
  }

  if (status === 'setup' || status === 'unauthenticated') {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={status === 'setup' ? <Navigate to="/login" replace /> : <RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <ModelStatusProvider>
      <StudioLayout
        serverStatus={serverStatus}
        serverInfo={serverInfo}
        resolvedTheme={prefs.resolvedTheme}
        onToggleTheme={prefs.toggleTheme}
      >
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/register" element={<Navigate to="/" replace />} />
          <Route path="/" element={<LandingPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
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
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  fetchDoctor,
  getApiBaseUrl,
  getUserName,
  setUserName,
  type DoctorResponse,
  type HealthResponse,
} from '../api.js';
import { LlmConnectionForm } from '../components/LlmConnectionForm.js';
import { useModelStatus } from '../components/ModelStatusBar.js';
import { SettingsSection } from '../components/SettingsSection.js';
import { Button, CopyButton } from '../components/ui/Button.js';
import {
  CpuIcon,
  InfoIcon,
  KeyboardIcon,
  LayersIcon,
  PaletteIcon,
  RefreshIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from '../components/ui/icons.js';
import { Kbd, SegmentedControl, Skeleton } from '../components/ui/Primitives.js';
import { StatusPill } from '../components/ui/StatusPill.js';
import { useToast } from '../components/ui/Toast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import type {
  DensityPreference,
  ReducedMotionPreference,
  ThemePreference,
} from '../hooks/usePreferences.js';

type SectionKey =
  | 'general'
  | 'models'
  | 'images'
  | 'engine3d'
  | 'qa'
  | 'appearance'
  | 'shortcuts'
  | 'about';

export interface SettingsPageProps {
  serverInfo?: HealthResponse;
  themePref?: ThemePreference;
  onThemePrefChange?: (next: ThemePreference) => void;
  density?: DensityPreference;
  onDensityChange?: (next: DensityPreference) => void;
  reducedMotion?: ReducedMotionPreference;
  onReducedMotionChange?: (next: ReducedMotionPreference) => void;
}

const NAV_ITEMS: Array<{ key: SectionKey; label: string; icon: React.ReactNode }> = [
  { key: 'general', label: 'General', icon: <SettingsIcon size={15} /> },
  { key: 'models', label: 'AI Models', icon: <CpuIcon size={15} /> },
  { key: 'images', label: 'Image Generation', icon: <SparklesIcon size={15} /> },
  { key: 'engine3d', label: '3D Engine (3A)', icon: <LayersIcon size={15} /> },
  { key: 'qa', label: 'Quality & Browser QA', icon: <ShieldCheckIcon size={15} /> },
  { key: 'appearance', label: 'Appearance', icon: <PaletteIcon size={15} /> },
  { key: 'shortcuts', label: 'Keyboard Shortcuts', icon: <KeyboardIcon size={15} /> },
  { key: 'about', label: 'About', icon: <InfoIcon size={15} /> },
];

export function SettingsPage({
  serverInfo,
  themePref = 'dark',
  onThemePrefChange,
  density = 'comfortable',
  onDensityChange,
  reducedMotion = 'auto',
  onReducedMotionChange,
}: SettingsPageProps) {
  useDocumentTitle('Settings & Diagnostics');
  const { notify } = useToast();
  let applyGlobalDoctor: ((doc: DoctorResponse) => void) | null = null;
  try {
    applyGlobalDoctor = useModelStatus().applyDoctor;
  } catch {
    // Allow rendering SettingsPage standalone in unit tests
  }

  const [section, setSection] = useState<SectionKey>('models');
  const [doctor, setDoctor] = useState<DoctorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState(() => getUserName());

  const loadDoctor = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchDoctor()
      .then((res) => setDoctor(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to reach /api/doctor'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDoctor();
  }, [loadDoctor]);

  function handleSaveName() {
    setUserName(displayName);
    notify({ title: `Workspace display name saved as "${getUserName()}"`, tone: 'ok' });
  }

  return (
    <div className="settings-layout page-enter">
      <nav className="settings-nav" aria-label="Settings sections">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`settings-nav-btn${section === item.key ? ' active' : ''}`}
            aria-current={section === item.key ? 'page' : undefined}
            onClick={() => setSection(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="stack-gap">
        {section === 'general' && (
          <SettingsSection
            title="General"
            subtitle="Creator identity and backend API connection."
          >
            <div className="stack-gap">
              <div className="row-wrap" style={{ alignItems: 'flex-end' }}>
                <div style={{ flex: 1, minWidth: 220, maxWidth: 340 }}>
                  <label htmlFor="creator-name-input" className="field-label">
                    Display name (sent as X-User header)
                  </label>
                  <input
                    id="creator-name-input"
                    type="text"
                    className="studio-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="local"
                  />
                </div>
                <Button onClick={handleSaveName}>Save Name</Button>
              </div>

              <div className="diag-card">
                <span className="caption-text muted">Backend API Base URL</span>
                <div className="row-between">
                  <code className="small-text">{getApiBaseUrl()}</code>
                  <CopyButton text={getApiBaseUrl()} label="Copy URL" />
                </div>
              </div>
            </div>
          </SettingsSection>
        )}

        {section === 'models' && (
          <SettingsSection
            title="AI Model Configuration"
            subtitle="Local OpenAI-compatible LLM routing (Unsloth, Ollama, llama.cpp, or Mock). API keys are never exposed to the browser."
            action={
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshIcon size={13} />}
                loading={loading}
                onClick={loadDoctor}
              >
                Test Connection
              </Button>
            }
          >
            {error && (
              <p className="error-banner" role="alert">
                {error}
              </p>
            )}
            {loading && !doctor && <Skeleton height={120} />}
            {doctor && (
              <div className="stack-gap">
                <div className="diag-card-grid">
                  <div className="diag-card">
                    <div className="row-between">
                      <strong className="small-text">LLM Endpoint</strong>
                      <StatusPill
                        status={doctor.llmReachable ? 'connected' : 'failed'}
                        label={doctor.llmReachable ? 'Connected' : 'Unavailable'}
                      />
                    </div>
                    <span className="caption-text muted">{doctor.providerLabel}</span>
                    <div className="row-between">
                      <code className="caption-text truncate">{doctor.endpoint}</code>
                      <CopyButton text={doctor.endpoint} label="Copy" />
                    </div>
                  </div>

                  <div className="diag-card">
                    <div className="row-between">
                      <strong className="small-text">Author Model</strong>
                      <span className="badge">Primary</span>
                    </div>
                    <code className="small-text">{doctor.mainModel}</code>
                    <span className="caption-text muted">Configured via LLM_MAIN_MODEL or UI</span>
                  </div>

                  <div className="diag-card">
                    <div className="row-between">
                      <strong className="small-text">Reviewer Model</strong>
                      <StatusPill
                        status={doctor.reviewerIndependent ? 'ok' : 'warn'}
                        label={doctor.reviewerIndependent ? 'Independent' : 'Shared'}
                      />
                    </div>
                    <code className="small-text">{doctor.reviewModel}</code>
                    <span className="caption-text muted">
                      {doctor.reviewerIndependent
                        ? 'Independent model verifies generated specs.'
                        : 'Set LLM_REVIEW_URL & LLM_REVIEW_MODEL or enable below.'}
                    </span>
                  </div>
                </div>

                <div className="panel panel-elevated">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title" style={{ fontSize: '15px' }}>
                        Configure Local Endpoint &amp; API Key
                      </h3>
                      <p className="panel-subtitle">
                        Connect to Unsloth, Ollama, llama.cpp, or offline Mock mode immediately —
                        no manual .env edits or server restarts required.
                      </p>
                    </div>
                  </div>
                  <LlmConnectionForm
                    doctor={doctor}
                    onSaved={(updated) => {
                      setDoctor(updated);
                      applyGlobalDoctor?.(updated);
                    }}
                  />
                </div>
              </div>
            )}
          </SettingsSection>
        )}

        {section === 'images' && (
          <SettingsSection
            title="Image Generation"
            subtitle="Optional FLUX.2-klein-4B HTTP adapter with automatic per-slot procedural SVG fallback."
            action={
              <Button variant="secondary" size="sm" loading={loading} onClick={loadDoctor}>
                Refresh Status
              </Button>
            }
          >
            {doctor?.imageProvider ? (
              <div className="diag-card">
                <div className="row-between">
                  <strong className="small-text">Provider: {doctor.imageProvider.provider}</strong>
                  <StatusPill
                    status={
                      doctor.imageProvider.fallbackActive
                        ? 'fallback'
                        : doctor.imageProvider.reachable
                          ? 'ready'
                          : 'failed'
                    }
                    label={
                      doctor.imageProvider.fallbackActive
                        ? 'Fallback Active'
                        : doctor.imageProvider.reachable
                          ? 'Ready'
                          : 'Unavailable'
                    }
                  />
                </div>
                <div className="row-between">
                  <code className="caption-text">{doctor.imageProvider.model}</code>
                  <CopyButton text={doctor.imageProvider.endpoint} label="Copy Endpoint" />
                </div>
                <p className="muted small-text" style={{ margin: 0 }}>
                  {doctor.imageProvider.hardwareNote}
                </p>
                {doctor.imageProvider.error && (
                  <p className="text-warn caption-text" style={{ margin: 0 }}>
                    {doctor.imageProvider.error}
                  </p>
                )}
              </div>
            ) : (
              <p className="muted small-text">Loading image provider diagnostics...</p>
            )}
          </SettingsSection>
        )}

        {section === 'engine3d' && (
          <SettingsSection
            title="3D Engine & 3AGameFactory Capabilities"
            subtitle={
              doctor?.gameFactory3A
                ? `OpenDCAI/GameFactory-3A (Apache 2.0) · Python ${doctor.gameFactory3A.pythonVersion}`
                : 'OpenDCAI/GameFactory-3A GLB asset pipeline & Three.js runtime diagnostics.'
            }
            action={
              <Button variant="secondary" size="sm" loading={loading} onClick={loadDoctor}>
                Refresh Capabilities
              </Button>
            }
          >
            {doctor?.gameFactory3A ? (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Capability</th>
                      <th>Status</th>
                      <th>Hardware &amp; Provider Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doctor.gameFactory3A.capabilities.map((cap) => (
                      <tr key={cap.id}>
                        <td>
                          <strong>{cap.name}</strong>
                          <div className="muted caption-text">{cap.provider}</div>
                        </td>
                        <td>
                          <StatusPill
                            status={
                              cap.status === 'available_locally' || cap.status === 'available_external'
                                ? 'ready'
                                : cap.status === 'unavailable'
                                  ? 'failed'
                                  : 'warn'
                            }
                            label={cap.status.replace(/_/g, ' ')}
                          />
                        </td>
                        <td className="small-text muted">{cap.hardwareNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : loading ? (
              <Skeleton height={120} />
            ) : (
              <p className="muted small-text">
                3AGameFactory capability probe unavailable (check backend server status).
              </p>
            )}
          </SettingsSection>
        )}

        {section === 'qa' && (
          <SettingsSection
            title="Quality & Browser QA"
            subtitle="Automated Playwright Chromium playtesting, layout checks, and screenshot capture."
          >
            {doctor ? (
              <div className="diag-card">
                <div className="row-between">
                  <strong className="small-text">
                    Playwright Browser QA ({doctor.qaBrowser})
                  </strong>
                  <StatusPill
                    status={doctor.playwrightInstalled ? 'ready' : 'warn'}
                    label={doctor.playwrightInstalled ? 'Available' : 'Not Installed'}
                  />
                </div>
                <p className="muted small-text" style={{ margin: 0 }}>
                  {doctor.playwrightInstalled
                    ? 'Browser smoke tests, 390x844 / 1280x720 overflow checks, and menu/play/results screenshots are ready.'
                    : 'Run "npx playwright install chromium" and set QA_BROWSER=on in .env to enable automated Playwright gameplay verification.'}
                </p>
              </div>
            ) : (
              <Skeleton height={80} />
            )}
          </SettingsSection>
        )}

        {section === 'appearance' && (
          <SettingsSection
            title="Appearance & Accessibility"
            subtitle="Customize theme, layout density, and motion preferences (saved locally)."
          >
            <div className="stack-gap">
              <div>
                <span className="field-label">Color Theme</span>
                <SegmentedControl
                  ariaLabel="Color theme"
                  value={themePref}
                  onChange={(v) => onThemePrefChange?.(v)}
                  options={[
                    { value: 'dark', label: 'Dark' },
                    { value: 'light', label: 'Light' },
                    { value: 'system', label: 'System' },
                  ]}
                />
              </div>

              <div>
                <span className="field-label">Interface Density</span>
                <SegmentedControl
                  ariaLabel="Interface density"
                  value={density}
                  onChange={(v) => onDensityChange?.(v)}
                  options={[
                    { value: 'comfortable', label: 'Comfortable' },
                    { value: 'compact', label: 'Compact' },
                  ]}
                />
              </div>

              <div>
                <span className="field-label">Reduced Motion</span>
                <SegmentedControl
                  ariaLabel="Reduced motion"
                  value={reducedMotion}
                  onChange={(v) => onReducedMotionChange?.(v)}
                  options={[
                    { value: 'auto', label: 'System Auto' },
                    { value: 'on', label: 'Reduce Motion' },
                    { value: 'off', label: 'Standard' },
                  ]}
                />
              </div>
            </div>
          </SettingsSection>
        )}

        {section === 'shortcuts' && (
          <SettingsSection
            title="Keyboard Shortcuts"
            subtitle="Speed up navigation across the studio."
          >
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  <tr>
                    <td>Open Command Palette</td>
                    <td>
                      <Kbd>Ctrl / ⌘</Kbd> <Kbd>K</Kbd>
                    </td>
                  </tr>
                  <tr>
                    <td>Go to Create Game Studio</td>
                    <td>
                      <Kbd>N</Kbd>
                    </td>
                  </tr>
                  <tr>
                    <td>Go to My Projects</td>
                    <td>
                      <Kbd>G</Kbd> <Kbd>P</Kbd>
                    </td>
                  </tr>
                  <tr>
                    <td>Go to Home Overview</td>
                    <td>
                      <Kbd>G</Kbd> <Kbd>H</Kbd>
                    </td>
                  </tr>
                  <tr>
                    <td>Submit Prompt in Create Studio</td>
                    <td>
                      <Kbd>Ctrl / ⌘</Kbd> <Kbd>↵</Kbd>
                    </td>
                  </tr>
                  <tr>
                    <td>Open Keyboard Shortcuts Sheet</td>
                    <td>
                      <Kbd>?</Kbd>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </SettingsSection>
        )}

        {section === 'about' && (
          <SettingsSection
            title="About Parivestra AI Game Factory"
            subtitle="Local-first, spec-driven HTML5 game creation studio."
          >
            <div className="diag-card-grid">
              <div className="diag-card">
                <span className="caption-text muted">Studio &amp; Server Version</span>
                <strong>v{serverInfo?.version ?? '0.1.0'}</strong>
                <span className="caption-text subtle">
                  DB: {serverInfo?.db ?? 'SQLite WAL'} · Uptime: {serverInfo?.uptimeSeconds ?? 0}s
                </span>
              </div>
              <div className="diag-card">
                <span className="caption-text muted">Architecture</span>
                <strong>GDL 1.0 + Phaser 3 + Three.js + 3AGameFactory</strong>
                <span className="caption-text subtle">
                  Spec-first deterministic builds · Isolated sandbox origin (:8788)
                </span>
              </div>
            </div>
          </SettingsSection>
        )}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  fetchDoctor,
  getApiBaseUrl,
  getUserName,
  setUserName,
  type DoctorResponse,
} from '../api.js';
import { SettingsSection } from '../components/SettingsSection.js';

export function SettingsPage() {
  const [doctor, setDoctor] = useState<DoctorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState(() => getUserName());
  const [savedNotice, setSavedNotice] = useState(false);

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
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  }

  return (
    <div className="stack-gap">
      <SettingsSection
        title="General"
        subtitle="Creator identity and studio API connection."
      >
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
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
          <button type="button" className="btn" onClick={handleSaveName}>
            Save name
          </button>
          {savedNotice && <span className="badge status-approved">Saved</span>}
        </div>
        <p className="muted small-text" style={{ marginTop: 12, marginBottom: 0 }}>
          API Base URL: <code>{getApiBaseUrl()}</code>
        </p>
      </SettingsSection>

      <SettingsSection
        title="AI Model Configuration"
        subtitle="Local OpenAI-compatible LLM routing (Unsloth, Ollama, llama.cpp, or Mock). Secrets are never exposed."
        action={
          <button type="button" className="chip-btn" onClick={loadDoctor} disabled={loading}>
            {loading ? 'Checking...' : 'Check connection'}
          </button>
        }
      >
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        {doctor && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Component</th>
                <th>Status</th>
                <th>Configuration / Notes</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>LLM Endpoint ({doctor.providerLabel})</td>
                <td>
                  <span className={`badge ${doctor.llmReachable ? 'status-approved' : 'status-failed'}`}>
                    {doctor.llmReachable ? 'Connected' : 'Unavailable'}
                  </span>
                </td>
                <td>
                  <code>{doctor.endpoint}</code> ·{' '}
                  {doctor.llmReachable
                    ? `Available: ${doctor.availableModels.join(', ') || doctor.mainModel}`
                    : `${doctor.llmError || 'Connection failed'} (Set LLM_PROVIDER=mock in .env for offline mode)`}
                </td>
              </tr>
              <tr>
                <td>Author Model</td>
                <td>
                  <span className="badge">{doctor.mainModel}</span>
                </td>
                <td>Configured via <code>LLM_MAIN_MODEL</code> in .env.</td>
              </tr>
              <tr>
                <td>Reviewer Model</td>
                <td>
                  <span className={`badge ${doctor.reviewerIndependent ? 'status-approved' : 'status-generating'}`}>
                    {doctor.reviewerIndependent ? 'Independent' : 'Shared with Author'}
                  </span>
                </td>
                <td>
                  {doctor.reviewerIndependent
                    ? `Independent reviewer: ${doctor.reviewModel}`
                    : `Using ${doctor.reviewModel}. Configure LLM_REVIEW_URL & LLM_REVIEW_MODEL in .env for independent review.`}
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </SettingsSection>

      {doctor?.imageProvider && (
        <SettingsSection
          title="Image Generation"
          subtitle="Optional FLUX.2-klein-4B HTTP adapter with automatic procedural SVG fallback."
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Status</th>
                <th>Model & Hardware Notes</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{doctor.imageProvider.provider}</td>
                <td>
                  <span
                    className={`badge ${
                      doctor.imageProvider.fallbackActive
                        ? 'status-warn'
                        : doctor.imageProvider.reachable
                          ? 'status-approved'
                          : 'status-failed'
                    }`}
                  >
                    {doctor.imageProvider.fallbackActive
                      ? 'Fallback Active'
                      : doctor.imageProvider.reachable
                        ? 'Ready'
                        : 'Unavailable'}
                  </span>
                </td>
                <td>
                  <code>{doctor.imageProvider.model}</code> · {doctor.imageProvider.hardwareNote}
                  {doctor.imageProvider.error ? ` (${doctor.imageProvider.error})` : ''}
                </td>
              </tr>
            </tbody>
          </table>
        </SettingsSection>
      )}

      {doctor && (
        <SettingsSection
          title="Environment Diagnostics"
          subtitle="Browser QA runtime and local toolchain readiness."
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Check</th>
                <th>Status</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Playwright Browser QA ({doctor.qaBrowser})</td>
                <td>
                  <span className={`badge ${doctor.playwrightInstalled ? 'status-approved' : 'status-generating'}`}>
                    {doctor.playwrightInstalled ? 'Available' : 'Not Installed'}
                  </span>
                </td>
                <td>
                  {doctor.playwrightInstalled
                    ? 'Browser smoke tests, layout overflow checks, and screenshots ready.'
                    : 'Run "npx playwright install chromium" and set QA_BROWSER=on in .env.'}
                </td>
              </tr>
            </tbody>
          </table>
        </SettingsSection>
      )}

      {doctor?.gameFactory3A && (
        <SettingsSection
          title="3D Engine & 3AGameFactory Capabilities"
          subtitle={`OpenDCAI/GameFactory-3A (Apache 2.0) · Python ${doctor.gameFactory3A.pythonVersion}`}
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Status</th>
                <th>Hardware & Provider Notes</th>
              </tr>
            </thead>
            <tbody>
              {doctor.gameFactory3A.capabilities.map((cap) => (
                <tr key={cap.id}>
                  <td>
                    <strong>{cap.name}</strong>
                    <div className="muted small-text">{cap.provider}</div>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        cap.status === 'available_locally' || cap.status === 'available_external'
                          ? 'status-approved'
                          : cap.status === 'unavailable'
                            ? 'status-failed'
                            : 'status-warn'
                      }`}
                    >
                      {cap.status}
                    </span>
                  </td>
                  <td className="small-text">{cap.hardwareNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SettingsSection>
      )}
    </div>
  );
}

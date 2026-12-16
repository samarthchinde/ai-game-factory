import { useEffect, useState } from 'react';
import {
  fetchDoctor,
  getApiBaseUrl,
  getUserName,
  setUserName,
  type DoctorResponse,
} from '../api.js';

export function SettingsPage() {
  const [doctor, setDoctor] = useState<DoctorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState(() => getUserName());
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchDoctor()
      .then((res) => {
        if (!cancelled) setDoctor(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to reach /api/doctor');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleSaveName() {
    setUserName(displayName);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  }

  return (
    <div className="stack-gap">
      <section className="card">
        <h1>Settings</h1>
        <p className="muted">Creator identity and local environment diagnostics.</p>

        <div className="options-row">
          <label className="option-field">
            <span>Display name (sent as X-User header)</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="local"
            />
          </label>
          <button type="button" className="btn" onClick={handleSaveName}>
            Save name
          </button>
          {savedNotice && <span className="muted small-text">Saved!</span>}
        </div>
        <p className="muted small-text">
          API Base URL: <code>{getApiBaseUrl()}</code>
        </p>
      </section>

      <section className="card">
        <h2>Environment Doctor</h2>
        {loading && <p className="muted">Checking server diagnostics...</p>}
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        {doctor && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Check</th>
                <th>Status</th>
                <th>Details / How to fix</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>LLM Provider ({doctor.provider})</td>
                <td>
                  <span className={`badge ${doctor.llmReachable ? 'status-approved' : 'status-failed'}`}>
                    {doctor.llmReachable ? 'Reachable' : 'Unreachable'}
                  </span>
                </td>
                <td>
                  {doctor.llmReachable
                    ? `Models: ${doctor.availableModels.join(', ') || doctor.mainModel}`
                    : `${doctor.llmError || 'Connection failed'}. Fix: start Unsloth/Ollama/llama.cpp or set LLM_PROVIDER=mock in .env.`}
                </td>
              </tr>
              <tr>
                <td>Author Model</td>
                <td>
                  <span className="badge">{doctor.mainModel}</span>
                </td>
                <td>Configured via LLM_MAIN_MODEL in .env.</td>
              </tr>
              <tr>
                <td>Reviewer Model</td>
                <td>
                  <span className={`badge ${doctor.reviewerIndependent ? 'status-approved' : 'status-generating'}`}>
                    {doctor.reviewerIndependent ? 'Independent' : 'Same as Author'}
                  </span>
                </td>
                <td>
                  {doctor.reviewerIndependent
                    ? `Using independent reviewer model: ${doctor.reviewModel}`
                    : `Using ${doctor.reviewModel} (same endpoint as author). Fix: set LLM_REVIEW_URL & LLM_REVIEW_MODEL in .env.`}
                </td>
              </tr>
              <tr>
                <td>Playwright Chromium ({doctor.qaBrowser})</td>
                <td>
                  <span className={`badge ${doctor.playwrightInstalled ? 'status-approved' : 'status-generating'}`}>
                    {doctor.playwrightInstalled ? 'Installed' : 'Not Installed'}
                  </span>
                </td>
                <td>
                  {doctor.playwrightInstalled
                    ? 'Browser smoke tests & screenshots ready.'
                    : 'Fix: run "npx playwright install chromium" and set QA_BROWSER=on in .env.'}
                </td>
              </tr>
              {doctor.imageProvider && (
                <tr>
                  <td>Image Assets ({doctor.imageProvider.provider})</td>
                  <td>
                    <span
                      className={`badge ${
                        doctor.imageProvider.reachable ? 'status-approved' : 'status-generating'
                      }`}
                    >
                      {doctor.imageProvider.fallbackActive
                        ? 'Fallback Active'
                        : doctor.imageProvider.reachable
                          ? 'Ready'
                          : 'Offline'}
                    </span>
                  </td>
                  <td>
                    Model: <code>{doctor.imageProvider.model}</code> · {doctor.imageProvider.hardwareNote}
                    {doctor.imageProvider.error ? ` (${doctor.imageProvider.error})` : ''}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}


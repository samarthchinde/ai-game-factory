import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  cancelJob,
  createVersionExports,
  fetchExportTargets,
  fetchJob,
  fetchProjectAssets,
  fetchProjectDetail,
  fetchProjectStats,
  fetchVersionExports,
  getApiBaseUrl,
  getUserName,
  patchVersionSpec,
  rebuildVersion,
  retryJob,
  reviseProject,
  submitReview,
  type AssetRecord,
  type ExportItem,
  type ExportTargetInfo,
  type JobItem,
  type JobStepItem,
  type ProjectDetailResponse,
  type ProjectStatsResponse,
  type VersionItem,
} from '../api.js';
import { PipelineMonitor } from '../components/PipelineMonitor.js';

type TabKey = 'refine' | 'spec' | 'tests' | 'review' | 'versions' | 'publish' | 'stats';

function validateSpecText(rawText: string): string[] {
  const issues: string[] = [];
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return ['Spec must be a JSON object'];
    }
    if (parsed.gdlVersion !== '1.0') issues.push('gdlVersion must be "1.0"');
    if (!parsed.identity || typeof parsed.identity !== 'object') issues.push('Missing identity section');
    if (!parsed.mechanic || typeof parsed.mechanic !== 'object') issues.push('Missing mechanic section');
    if (!parsed.theme || typeof parsed.theme !== 'object') issues.push('Missing theme section');
  } catch (err) {
    issues.push(err instanceof Error ? err.message : 'Invalid JSON syntax');
  }
  return issues;
}

function diffTopSections(current: VersionItem, parent: VersionItem | undefined): string[] {
  if (!parent) return ['initial'];
  try {
    const a = JSON.parse(current.specJson) as Record<string, unknown>;
    const b = JSON.parse(parent.specJson) as Record<string, unknown>;
    const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
    return keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  } catch {
    return [];
  }
}

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryJobId = searchParams.get('job');

  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [job, setJob] = useState<JobItem | null>(null);
  const [steps, setSteps] = useState<JobStepItem[]>([]);
  const [sseStatus, setSseStatus] = useState<'idle' | 'connected' | 'reconnecting' | 'disconnected'>('idle');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [rebuilding, setRebuilding] = useState(false);

  const activeJobId = queryJobId ?? detail?.jobs[0]?.id ?? null;

  const [activeTab, setActiveTab] = useState<TabKey>('refine');
  const [previewMode, setPreviewMode] = useState<'phone' | 'desktop'>('phone');
  const [iframeKey, setIframeKey] = useState(0);
  const [selectedVersionNum, setSelectedVersionNum] = useState<number | null>(null);

  // Refine tab
  const [instruction, setInstruction] = useState('');
  const [revising, setRevising] = useState(false);

  // Spec editor tab
  const [specText, setSpecText] = useState('');
  const [savingSpec, setSavingSpec] = useState(false);
  const [specServerError, setSpecServerError] = useState<string | null>(null);

  // Review tab
  const [reviewNotes, setReviewNotes] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Publish tab
  const [exportTargets, setExportTargets] = useState<ExportTargetInfo[]>([]);
  const [selectedTargets, setSelectedTargets] = useState<string[]>(['portal', 'web', 'itch.io']);
  const [rightsReviewed, setRightsReviewed] = useState(false);
  const [exportsList, setExportsList] = useState<ExportItem[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Stats tab
  const [stats, setStats] = useState<ProjectStatsResponse | null>(null);

  // Assets
  const [assets, setAssets] = useState<AssetRecord[]>([]);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetchProjectDetail(id);
      setDetail(res);
      if (!queryJobId && res.jobs[0]) {
        setJob(res.jobs[0]);
        if (res.latestJobSteps) {
          setSteps(res.latestJobSteps);
        }
      }
      if (res.latestVersion) {
        setSelectedVersionNum((prev) => prev ?? res.latestVersion!.number);
        setSpecText(JSON.stringify(JSON.parse(res.latestVersion.specJson), null, 2));
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, [id, queryJobId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    fetchExportTargets()
      .then((res) => setExportTargets(res.targets))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!id || !detail?.latestVersion) return;
    const vNum = selectedVersionNum ?? detail.latestVersion.number;
    fetchVersionExports(id, vNum)
      .then((res) => setExportsList(res.exports))
      .catch(() => undefined);
  }, [id, detail, selectedVersionNum]);

  useEffect(() => {
    if (!id || activeTab !== 'stats') return;
    fetchProjectStats(id)
      .then((res) => setStats(res))
      .catch(() => undefined);
  }, [id, activeTab]);

  useEffect(() => {
    if (!id || activeTab !== 'publish') return;
    fetchProjectAssets(id)
      .then((res) => setAssets(res.assets))
      .catch(() => undefined);
  }, [id, activeTab]);

  // SSE subscription for active job
  useEffect(() => {
    if (!activeJobId) return;
    let closed = false;

    const handleSnapshotOrEvent = (payload: {
      type: string;
      job?: JobItem;
      steps?: JobStepItem[];
      step?: JobStepItem;
      status?: string;
      error?: string | null;
    }) => {
      if (payload.type === 'snapshot') {
        if (payload.job) setJob(payload.job);
        if (payload.steps) setSteps(payload.steps);
      } else if (payload.type === 'step' && payload.step) {
        setSteps((prev) => {
          const idx = prev.findIndex((s) => s.name === payload.step!.name);
          if (idx === -1) return [...prev, payload.step!];
          const next = [...prev];
          next[idx] = payload.step!;
          return next;
        });
      } else if (payload.type === 'job') {
        setJob((prev) =>
          prev
            ? { ...prev, status: payload.status ?? prev.status, error: payload.error ?? prev.error }
            : prev,
        );
        if (
          payload.status === 'completed' ||
          payload.status === 'failed' ||
          payload.status === 'cancelled'
        ) {
          void loadDetail();
          setIframeKey((k) => k + 1);
        }
      }
    };

    let activeEs: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;
    let attempt = 0;

    const connectSse = () => {
      if (closed || typeof globalThis.EventSource === 'undefined') return;
      const es = new EventSource(`${getApiBaseUrl()}/api/jobs/${encodeURIComponent(activeJobId)}/events`);
      activeEs = es;

      es.onopen = () => {
        attempt = 0;
        if (!closed) setSseStatus('connected');
      };
      es.onmessage = (evt) => {
        if (closed) return;
        attempt = 0;
        setSseStatus('connected');
        try {
          handleSnapshotOrEvent(JSON.parse(evt.data));
        } catch {
          // ignore malformed SSE chunk
        }
      };
      es.onerror = () => {
        es.close();
        if (closed) return;
        setSseStatus('reconnecting');
        void fetchJob(activeJobId)
          .then((res) => {
            if (closed) return;
            setJob(res.job);
            setSteps(res.steps);
            if (res.job.status === 'completed' || res.job.status === 'failed' || res.job.status === 'cancelled') {
              setSseStatus('idle');
              if (res.job.status === 'completed') {
                void loadDetail();
              }
            } else {
              const delay = Math.min(5000, 1000 * Math.pow(2, attempt));
              attempt += 1;
              reconnectTimer = window.setTimeout(connectSse, delay);
            }
          })
          .catch(() => {
            if (closed) return;
            setSseStatus('disconnected');
            const delay = Math.min(5000, 1000 * Math.pow(2, attempt));
            attempt += 1;
            reconnectTimer = window.setTimeout(connectSse, delay);
          });
      };
    };

    if (typeof globalThis.EventSource !== 'undefined') {
      connectSse();
      pollTimer = window.setInterval(() => {
        if (closed) return;
        void fetchJob(activeJobId)
          .then((res) => {
            if (closed) return;
            setJob(res.job);
            setSteps(res.steps);
            if (res.job.status === 'completed') {
              setSseStatus('idle');
              void loadDetail();
            } else if (res.job.status === 'failed' || res.job.status === 'cancelled') {
              setSseStatus('idle');
            }
          })
          .catch(() => undefined);
      }, 5000);
      return () => {
        closed = true;
        activeEs?.close();
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        if (pollTimer !== null) window.clearInterval(pollTimer);
      };
    }

    void fetchJob(activeJobId).then((res) => {
      if (!closed) {
        setJob(res.job);
        setSteps(res.steps);
      }
    });
    return () => {
      closed = true;
    };
  }, [activeJobId, loadDetail]);

  useEffect(() => {
    const onMessage = (evt: MessageEvent) => {
      if (evt.data && typeof evt.data === 'object' && (evt.data as { type?: string }).type === 'gf:error') {
        const msg = (evt.data as { message?: string }).message ?? 'Game failed to initialize';
        setPreviewError(msg);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const activeVersion = useMemo(() => {
    if (!detail) return null;
    if (selectedVersionNum !== null) {
      return detail.versions.find((v) => v.number === selectedVersionNum) ?? detail.latestVersion;
    }
    return detail.latestVersion;
  }, [detail, selectedVersionNum]);

  const specIssues = useMemo(() => (specText ? validateSpecText(specText) : []), [specText]);

  const aiReview = useMemo(() => {
    if (!detail) return null;
    const found = detail.reviews.find((r) => r.decision === 'ai_review');
    if (!found || !found.notes) return null;
    try {
      return JSON.parse(found.notes) as {
        score: number;
        strengths: string[];
        problems: string[];
        suggestions: string[];
        reviewerIndependent?: boolean;
      };
    } catch {
      return null;
    }
  }, [detail]);

  async function handleRetryJob() {
    if (!activeJobId) return;
    const res = await retryJob(activeJobId);
    setSteps([]);
    setSearchParams({ job: res.jobId });
  }

  async function handleRevise() {
    if (!id || !instruction.trim()) return;
    setRevising(true);
    try {
      const res = await reviseProject(id, instruction.trim(), activeVersion?.number);
      setInstruction('');
      setSteps([]);
      setSearchParams({ job: res.jobId });
    } finally {
      setRevising(false);
    }
  }

  async function handleSaveSpec() {
    if (!id || !activeVersion || specIssues.length > 0) return;
    setSavingSpec(true);
    setSpecServerError(null);
    try {
      const parsed = JSON.parse(specText);
      const res = await patchVersionSpec(id, activeVersion.number, parsed);
      setSelectedVersionNum(res.version.number);
      await loadDetail();
      setIframeKey((k) => k + 1);
    } catch (err) {
      setSpecServerError(err instanceof Error ? err.message : 'Failed to save spec');
    } finally {
      setSavingSpec(false);
    }
  }

  async function handleRestoreVersion(v: VersionItem) {
    if (!id) return;
    const parsed = JSON.parse(v.specJson);
    const res = await patchVersionSpec(id, v.number, parsed);
    setSelectedVersionNum(res.version.number);
    await loadDetail();
    setIframeKey((k) => k + 1);
  }

  async function handleHumanReview(decision: 'approve' | 'changes_requested') {
    if (!id || !activeVersion) return;
    setSubmittingReview(true);
    try {
      await submitReview(id, activeVersion.number, {
        decision,
        notes: reviewNotes,
        reviewer: getUserName(),
      });
      await loadDetail();
    } finally {
      setSubmittingReview(false);
    }
  }

  if (loading) {
    return (
      <section className="card">
        <p className="muted">Loading project...</p>
      </section>
    );
  }

  if (error || !detail) {
    return (
      <section className="card">
        <p className="error-banner" role="alert">
          {error || 'Project not found'}
        </p>
        <Link to="/projects">Back to projects</Link>
      </section>
    );
  }

  const playUrl =
    detail.playUrl && activeVersion
      ? detail.playUrl.replace(/\/\d+\/$/, `/${activeVersion.number}/`)
      : detail.playUrl;

  return (
    <div className="stack-gap">
      <section className="card">
        <div className="section-head">
          <div>
            <h1>{detail.project.name}</h1>
            <p className="muted small-text">{detail.project.prompt}</p>
          </div>
          <span className={`badge status-${detail.project.status}`}>{detail.project.status}</span>
        </div>

        {activeVersion && (() => {
          try {
            const parsed = JSON.parse(activeVersion.specJson) as {
              theme?: { artStyle?: string; animations?: { enabled?: boolean; intensity?: string } };
              audio?: { preset?: string; music?: { enabled?: boolean; genre?: string } };
              assets?: Array<{ status?: string }>;
            };
            const assetsList = parsed.assets ?? [];
            const fallbackOrFailed = assetsList.filter((a) => a.status === 'fallback' || a.status === 'failed').length;
            return (
              <div className="options-row small-text" style={{ marginTop: '0.5rem', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span className="badge">Art Style: {parsed.theme?.artStyle ?? 'casual'}</span>
                <span className="badge">
                  Assets: {assetsList.length} generated
                  {fallbackOrFailed > 0 ? ` (${fallbackOrFailed} fallback/failed)` : ''}
                </span>
                <span className="badge">
                  Audio: {parsed.audio?.preset ?? 'playful'} / Music: {parsed.audio?.music?.enabled ? parsed.audio.music.genre : 'off'}
                </span>
                <span className="badge">
                  Animations: {parsed.theme?.animations?.enabled === false ? 'off' : (parsed.theme?.animations?.intensity ?? 'normal')}
                </span>
                {typeof detail.latestQa?.report.qualityScore === 'number' && (
                  <span className={`badge ${detail.latestQa.passed ? 'status-approved' : 'status-failed'}`}>
                    Quality: {detail.latestQa.report.qualityScore}/100
                    {typeof detail.latestQa.report.visualScore === 'number'
                      ? ` (Visual ${detail.latestQa.report.visualScore} · Gameplay ${detail.latestQa.report.gameplayScore ?? 0})`
                      : ''}
                  </span>
                )}
              </div>
            );
          } catch {
            return null;
          }
        })()}

        {(activeJobId || job || steps.length > 0) && (
          <PipelineMonitor
            job={job}
            steps={steps}
            sseStatus={sseStatus}
            onRetry={() => void handleRetryJob()}
            onCancel={() => {
              if (!activeJobId) return;
              void cancelJob(activeJobId).then((res) => setJob(res.job));
            }}
          />
        )}
      </section>

      {playUrl && (
        <section className="card">
          <div className="section-head">
            <h2>Live Preview (v{activeVersion?.number ?? 1})</h2>
            <div className="nav-links">
              <button
                type="button"
                className={`chip-btn${previewMode === 'phone' ? ' active-chip' : ''}`}
                onClick={() => setPreviewMode('phone')}
              >
                Phone (390px)
              </button>
              <button
                type="button"
                className={`chip-btn${previewMode === 'desktop' ? ' active-chip' : ''}`}
                onClick={() => setPreviewMode('desktop')}
              >
                Desktop
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  setPreviewError(null);
                  setIframeKey((k) => k + 1);
                }}
              >
                Reload
              </button>
              <button
                type="button"
                className="chip-btn"
                disabled={rebuilding || !id || !activeVersion}
                onClick={async () => {
                  if (!id || !activeVersion) return;
                  setRebuilding(true);
                  setPreviewError(null);
                  try {
                    await rebuildVersion(id, activeVersion.number);
                    setIframeKey((k) => k + 1);
                  } catch (err) {
                    setPreviewError(err instanceof Error ? err.message : 'Rebuild failed');
                  } finally {
                    setRebuilding(false);
                  }
                }}
              >
                {rebuilding ? 'Rebuilding...' : 'Rebuild'}
              </button>
            </div>
          </div>
          {previewError && (
            <p className="error-banner" role="alert">
              Preview error: {previewError}
            </p>
          )}
          <div className={`preview-frame-wrap ${previewMode}`}>
            <iframe
              key={`${playUrl}-${iframeKey}`}
              src={playUrl}
              title="Game Preview"
              sandbox="allow-scripts allow-same-origin"
              className="preview-iframe"
              onError={() => setPreviewError(`Unable to load game preview from ${playUrl}`)}
            />
          </div>
        </section>
      )}

      <section className="card">
        <div className="tab-bar" role="tablist">
          {(['refine', 'spec', 'tests', 'review', 'versions', 'publish', 'stats'] as TabKey[]).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                className={`tab-btn${activeTab === tab ? ' active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ),
          )}
        </div>

        {activeTab === 'refine' && (
          <div className="tab-panel">
            <label htmlFor="refine-input" className="field-label">
              Describe changes in plain words
            </label>
            <textarea
              id="refine-input"
              className="prompt-preview"
              placeholder="Example: Make it harder and change audio to arcade"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              disabled={revising || !instruction.trim()}
              onClick={() => void handleRevise()}
            >
              {revising ? 'Revising...' : 'Apply Refinement'}
            </button>
          </div>
        )}

        {activeTab === 'spec' && (
          <div className="tab-panel">
            <label htmlFor="spec-editor" className="field-label">
              GDL Spec JSON (editing creates a new immutable version)
            </label>
            <textarea
              id="spec-editor"
              className="spec-editor"
              value={specText}
              onChange={(e) => setSpecText(e.target.value)}
            />
            {specIssues.length > 0 && (
              <ul className="error-banner" role="alert">
                {specIssues.map((iss) => (
                  <li key={iss}>{iss}</li>
                ))}
              </ul>
            )}
            {specServerError && (
              <p className="error-banner" role="alert">
                {specServerError}
              </p>
            )}
            <button
              type="button"
              className="btn"
              disabled={savingSpec || specIssues.length > 0}
              onClick={() => void handleSaveSpec()}
            >
              {savingSpec ? 'Saving...' : 'Save as New Version'}
            </button>
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="tab-panel">
            {!detail.latestQa ? (
              <p className="muted">No QA report yet.</p>
            ) : (
              <>
                <p>
                  Overall:{' '}
                  <strong className={detail.latestQa.passed ? 'text-ok' : 'text-err'}>
                    {detail.latestQa.passed ? 'PASSED' : 'FAILED'}
                  </strong>{' '}
                  {typeof detail.latestQa.report.qualityScore === 'number' && (
                    <>
                      · Quality Score: <strong>{detail.latestQa.report.qualityScore}/100</strong>{' '}
                    </>
                  )}
                  {typeof detail.latestQa.report.technicalScore === 'number' && (
                    <>
                      · Technical: <strong>{detail.latestQa.report.technicalScore}</strong>{' '}
                      · Visual: <strong>{detail.latestQa.report.visualScore ?? 0}</strong>{' '}
                      · Gameplay: <strong>{detail.latestQa.report.gameplayScore ?? 0}</strong>{' '}
                    </>
                  )}
                  {detail.latestQa.report.publishReadiness && (
                    <>
                      · Readiness: <span className="badge">{detail.latestQa.report.publishReadiness}</span>{' '}
                    </>
                  )}
                  · Bundle size: {Math.round(detail.latestQa.report.metrics.sizeBytes / 1024)} KB
                </p>
                {detail.latestQa.report.repairHints && detail.latestQa.report.repairHints.length > 0 && (
                  <div className="muted small-text" style={{ marginBottom: '0.75rem' }}>
                    <strong>Actionable Notes:</strong>{' '}
                    {detail.latestQa.report.repairHints.join(' | ')}
                  </div>
                )}
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Gate</th>
                      <th>Status</th>
                      <th>Time</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.latestQa.report.gates.map((g) => (
                      <tr key={g.id}>
                        <td>{g.name}</td>
                        <td>
                          <span className={`badge status-${g.status}`}>{g.status}</span>
                        </td>
                        <td>{g.durationMs}ms</td>
                        <td>{g.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {detail.latestQa.report.screenshots &&
                  detail.latestQa.report.screenshots.length > 0 &&
                  detail.latestVersion && (
                    <div style={{ marginTop: '1rem' }}>
                      <h3>Playwright Visual QA Screenshots</h3>
                      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                        {(['menu.png', 'play.png', 'results.png'] as const).map((shot) => (
                          <div key={shot} style={{ textAlign: 'center' }}>
                            <img
                              src={`${getApiBaseUrl()}/api/projects/${detail.project.id}/versions/${detail.latestVersion!.number}/screenshots/${shot}`}
                              alt={shot}
                              style={{
                                width: 140,
                                borderRadius: 8,
                                border: '1px solid #334155',
                                display: 'block',
                              }}
                            />
                            <span className="muted small-text">{shot}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {(() => {
                  try {
                    const parsed = detail.latestVersion
                      ? (JSON.parse(detail.latestVersion.specJson) as {
                          assets?: Array<{
                            id: string;
                            name: string;
                            type: string;
                            dataUri?: string;
                            provider: string;
                            modelId: string;
                            licence: string;
                            commercialSafe: string;
                          }>;
                        })
                      : null;
                    const assets = parsed?.assets ?? [];
                    if (assets.length === 0) return null;
                    return (
                      <div style={{ marginTop: '1rem' }}>
                        <h3>Generated Assets & Commercial Rights</h3>
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Preview</th>
                              <th>Asset</th>
                              <th>Provider / Model</th>
                              <th>Licence</th>
                              <th>Commercial</th>
                            </tr>
                          </thead>
                          <tbody>
                            {assets.map((a) => (
                              <tr key={a.id}>
                                <td>
                                  {a.dataUri ? (
                                    <img
                                      src={a.dataUri}
                                      alt={a.name}
                                      style={{ width: 36, height: 36, objectFit: 'contain', borderRadius: 4, background: '#0f172a' }}
                                    />
                                  ) : (
                                    <span className="muted small-text">—</span>
                                  )}
                                </td>
                                <td>
                                  <strong>{a.name}</strong> <span className="muted small-text">({a.type})</span>
                                </td>
                                <td className="small-text">
                                  {a.provider} / <code>{a.modelId}</code>
                                </td>
                                <td className="small-text">{a.licence}</td>
                                <td>
                                  <span className={`badge ${a.commercialSafe === 'yes' ? 'status-approved' : 'status-generating'}`}>
                                    {a.commercialSafe}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  } catch {
                    return null;
                  }
                })()}
              </>
            )}
          </div>
        )}

        {activeTab === 'review' && (
          <div className="tab-panel">
            {aiReview && (
              <div className="ai-review-box">
                <h3>AI Design Review (Score: {aiReview.score}/10)</h3>
                {aiReview.reviewerIndependent === false && (
                  <p className="muted small-text">
                    Note: Reviewer used the same model as the author. Configure LLM_REVIEW_URL in
                    .env for an independent reviewer.
                  </p>
                )}
                <p>
                  <strong>Strengths:</strong> {aiReview.strengths.join(', ')}
                </p>
                <p>
                  <strong>Problems:</strong> {aiReview.problems.join(', ')}
                </p>
                <p>
                  <strong>Suggestions:</strong> {aiReview.suggestions.join(', ')}
                </p>
              </div>
            )}

            <h3>Human Approval</h3>
            <textarea
              className="prompt-preview"
              placeholder="Review notes (optional)"
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
            />
            <div className="nav-links">
              <button
                type="button"
                className="btn"
                disabled={submittingReview}
                onClick={() => void handleHumanReview('approve')}
              >
                Approve
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submittingReview}
                onClick={() => void handleHumanReview('changes_requested')}
              >
                Request Changes
              </button>
            </div>
          </div>
        )}

        {activeTab === 'versions' && (
          <div className="tab-panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Source</th>
                  <th>Changed Sections</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {detail.versions.map((v) => {
                  const parent = detail.versions.find((p) => p.id === v.parentVersionId);
                  const changed = diffTopSections(v, parent);
                  return (
                    <tr key={v.id}>
                      <td>v{v.number}</td>
                      <td>{v.source}</td>
                      <td>{changed.join(', ') || 'none'}</td>
                      <td>
                        <div className="nav-links">
                          <button
                            type="button"
                            className="chip-btn"
                            onClick={() => {
                              setSelectedVersionNum(v.number);
                              setSpecText(JSON.stringify(JSON.parse(v.specJson), null, 2));
                            }}
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            className="chip-btn"
                            onClick={() => void handleRestoreVersion(v)}
                          >
                            Restore
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'publish' && (
          <div className="tab-panel">
            <div className="section-head">
              <h3>Export &amp; Publish (v{activeVersion?.number ?? 1})</h3>
              {playUrl && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(playUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                >
                  {copiedLink ? 'Copied Share Link!' : 'Copy Share Link'}
                </button>
              )}
            </div>

            <div className="template-grid">
              {exportTargets.map((t) => {
                const checked = selectedTargets.includes(t.id);
                return (
                  <div key={t.id} className="template-card">
                    <div className="template-head">
                      <label>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedTargets((prev) =>
                              e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id),
                            );
                          }}
                        />{' '}
                        <strong>{t.name}</strong>
                      </label>
                      <span className="badge">{t.status}</span>
                    </div>
                    <p className="muted small-text">{t.description}</p>
                    <details>
                      <summary className="small-text">How to deploy</summary>
                      <ol className="small-text">
                        {t.deploySteps.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ol>
                    </details>
                  </div>
                );
              })}
            </div>

            <div className="ai-review-box" style={{ marginTop: '1rem' }}>
              <strong>Rights &amp; Policy Notes</strong>
              <ul className="small-text">
                <li>All assets are procedural or system fonts/emoji (no third-party packs).</li>
                <li>AI-assisted spec/text — verify accuracy before public release.</li>
                {selectedTargets.includes('poki') &&
                  selectedTargets.some((x) => ['crazygames', 'itch.io', 'web', 'youtube-playables'].includes(x)) && (
                    <li className="text-err">
                      Warning: Poki exclusivity agreements can restrict publishing on other web portals.
                    </li>
                  )}
              </ul>
              <label className="small-text">
                <input
                  type="checkbox"
                  checked={rightsReviewed}
                  onChange={(e) => setRightsReviewed(e.target.checked)}
                />{' '}
                I reviewed these notes
              </label>
            </div>

            {exportError && (
              <p className="error-banner" role="alert">
                {exportError}
              </p>
            )}

            <button
              type="button"
              className="btn"
              disabled={exporting || !rightsReviewed || selectedTargets.length === 0 || !activeVersion}
              onClick={async () => {
                if (!id || !activeVersion) return;
                setExporting(true);
                setExportError(null);
                try {
                  const res = await createVersionExports(id, activeVersion.number, {
                    targets: selectedTargets,
                    rightsReviewed,
                  });
                  setExportsList((prev) => [...res.exports, ...prev]);
                } catch (err) {
                  setExportError(err instanceof Error ? err.message : 'Export failed');
                } finally {
                  setExporting(false);
                }
              }}
            >
              {exporting ? 'Exporting ZIPs...' : 'Export Selected Targets'}
            </button>

            {assets.length > 0 && (
              <div style={{ marginTop: '1rem' }}>
                <h4>Asset Provenance &amp; Commercial Rights</h4>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Asset</th>
                      <th>Type</th>
                      <th>Provider / Model</th>
                      <th>Licence</th>
                      <th>Commercial</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((a) => (
                      <tr key={a.id}>
                        <td>{a.name}</td>
                        <td>{a.type}</td>
                        <td>{a.provider} ({a.modelId})</td>
                        <td>{a.licence}</td>
                        <td>
                          <span className={`badge ${a.commercialSafe === 'yes' ? 'status-approved' : 'status-failed'}`}>
                            {a.commercialSafe}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {exportsList.length > 0 && (
              <table className="data-table" style={{ marginTop: '1rem' }}>
                <thead>
                  <tr>
                    <th>Target</th>
                    <th>Status</th>
                    <th>Download</th>
                  </tr>
                </thead>
                <tbody>
                  {exportsList.map((ex) => (
                    <tr key={ex.id}>
                      <td>{ex.target}</td>
                      <td>
                        <span className="badge">{ex.status}</span>
                      </td>
                      <td>
                        <a
                          href={`${getApiBaseUrl()}/api/exports/${encodeURIComponent(ex.id)}/download`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Download ZIP
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="tab-panel">
            {!stats ? (
              <p className="muted">Loading stats...</p>
            ) : (
              <div className="stack-gap">
                <div className="chip-row">
                  <span className="step-chip">
                    <strong>Plays:</strong> {stats.plays}
                  </span>
                  <span className="step-chip">
                    <strong>Completions:</strong> {stats.completions}
                  </span>
                  <span className="step-chip">
                    <strong>Completion Rate:</strong> {Math.round(stats.completionRate * 100)}%
                  </span>
                  <span className="step-chip">
                    <strong>Replay Rate:</strong> {Math.round(stats.replayRate * 100)}%
                  </span>
                  <span className="step-chip">
                    <strong>Avg Score:</strong> {stats.averageScore}
                  </span>
                  <span className="step-chip">
                    <strong>Avg Duration:</strong> {stats.averageSessionDurationSeconds}s
                  </span>
                </div>

                {stats.dailySeries.length > 0 && (
                  <div>
                    <strong>Daily Plays Sparkline</strong>
                    <svg width="240" height="48" viewBox="0 0 240 48" aria-label="Daily plays sparkline">
                      {(() => {
                        const maxPlays = Math.max(1, ...stats.dailySeries.map((d) => d.plays));
                        const pts = stats.dailySeries
                          .map((d, idx) => {
                            const x =
                              stats.dailySeries.length === 1
                                ? 120
                                : (idx / (stats.dailySeries.length - 1)) * 220 + 10;
                            const y = 42 - (d.plays / maxPlays) * 34;
                            return `${x},${y}`;
                          })
                          .join(' ');
                        return (
                          <polyline
                            fill="none"
                            stroke="#ea580c"
                            strokeWidth="2.5"
                            points={pts}
                          />
                        );
                      })()}
                    </svg>
                  </div>
                )}

                <div>
                  <strong>Insights</strong>
                  <ul className="small-text">
                    {stats.insights.map((ins) => (
                      <li key={ins}>{ins}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}


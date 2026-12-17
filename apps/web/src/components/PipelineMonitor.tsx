import { Link } from 'react-router-dom';
import type { JobItem, JobStepItem } from '../api.js';

const PIPELINE_STAGES: Array<{ key: string; label: string }> = [
  { key: 'moderate_prompt', label: '1. Prompt Moderation' },
  { key: 'director', label: '2. Game Director Plan' },
  { key: 'content', label: '3. Content Generation' },
  { key: 'theme', label: '4. Theme & Audio' },
  { key: 'translate', label: '5. Localization / Translate' },
  { key: 'assemble', label: '6. Assemble & Validate Spec' },
  { key: 'save_version', label: '7. Save Immutable Version' },
  { key: 'compile', label: '8. Compile Phaser Build' },
  { key: 'qa_gates', label: '9. Automated QA Gates' },
  { key: 'review', label: '10. AI Design Review' },
  { key: 'distribution_copy', label: '11. Distribution Listing' },
  { key: 'done', label: '12. Finalize Game' },
];

function formatDuration(startedAt: string | null, finishedAt: string | null): string {
  if (!startedAt) return '—';
  const start = Date.parse(startedAt);
  const end = finishedAt ? Date.parse(finishedAt) : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '—';
  const ms = Math.max(0, end - start);
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function summarizeDetail(
  status: string,
  detailJson: string | null,
): { text: string; isSkipped: boolean; errorText: string | null } {
  if (!detailJson) {
    return { text: '', isSkipped: false, errorText: null };
  }
  try {
    const d = JSON.parse(detailJson) as Record<string, unknown>;
    if (d.skipped === true) {
      return { text: typeof d.reason === 'string' ? `Skipped (${d.reason})` : 'Skipped', isSkipped: true, errorText: null };
    }
    if (status === 'failed' || typeof d.error === 'string') {
      const cat = typeof d.category === 'string' ? `[${d.category}] ` : '';
      return {
        text: '',
        isSkipped: false,
        errorText: `${cat}${typeof d.error === 'string' ? d.error : 'Stage failed'}`,
      };
    }
    const parts: string[] = [];
    if (typeof d.agentName === 'string') {
      parts.push(`[${d.agentName}]`);
    }
    if (typeof d.title === 'string' && typeof d.mechanic === 'string') {
      parts.push(`Plan: "${d.title}" (${d.mechanic})`);
    } else if (typeof d.mechanic === 'string') {
      parts.push(`Mechanic: ${d.mechanic}`);
    } else if (typeof d.artStyle === 'string') {
      parts.push(`Style: ${d.artStyle}`);
    } else if (typeof d.versionNumber === 'number') {
      parts.push(`Saved v${d.versionNumber}`);
    } else if (typeof d.hash === 'string') {
      parts.push(`Hash ${d.hash.slice(0, 8)}…`);
    } else if (typeof d.passed === 'boolean') {
      parts.push(d.passed ? 'All QA gates passed' : 'QA gates failed');
    } else if (typeof d.score === 'number') {
      parts.push(`AI score: ${d.score}/10`);
    } else if (typeof d.warning === 'string') {
      parts.push(`Warning: ${d.warning}`);
    }
    if (typeof d.assetCount === 'number') {
      parts.push(`(${d.assetCount} assets)`);
    }
    if (typeof d.glbCount === 'number') {
      parts.push(`GLB: ${d.glbCount} ready`);
    }
    if (typeof d.themeBiome === 'string') {
      parts.push(`Biome: ${d.themeBiome}`);
    }
    if (parts.length > 0) {
      return { text: parts.join(' '), isSkipped: false, errorText: null };
    }
  } catch {
    // ignore malformed detailJson
  }
  return { text: '', isSkipped: false, errorText: null };
}

export interface PipelineMonitorProps {
  job: JobItem | null;
  steps: JobStepItem[];
  sseStatus: 'idle' | 'connected' | 'reconnecting' | 'disconnected';
  onRetry: () => void;
  onCancel: () => void;
}

export function PipelineMonitor({
  job,
  steps,
  sseStatus,
  onRetry,
  onCancel,
}: PipelineMonitorProps) {
  const stepMap = new Map(steps.map((s) => [s.name, s]));
  const isActive = job?.status === 'queued' || job?.status === 'running';

  // Support both 12-stage generate jobs and shorter revise jobs
  const stages =
    job?.kind === 'revise'
      ? [
          { key: 'revise', label: '1. AI Spec Revision' },
          { key: 'save_version', label: '2. Save Immutable Version' },
          { key: 'compile', label: '3. Compile Phaser Build' },
          { key: 'qa_gates', label: '4. Automated QA Gates' },
        ]
      : PIPELINE_STAGES;

  const completedCount = stages.filter((s) => {
    const st = stepMap.get(s.key)?.status;
    return st === 'completed' || st === 'warn' || st === 'skipped';
  }).length;
  const pct = stages.length > 0 ? Math.round((completedCount / stages.length) * 100) : 0;

  return (
    <div className="panel" style={{ marginTop: '14px', background: 'var(--bg-elevated)' }}>
      <div className="panel-header" style={{ marginBottom: 8 }}>
        <div>
          <strong style={{ fontSize: '13.5px', letterSpacing: '0.02em' }}>
            PRODUCTION PIPELINE ({completedCount}/{stages.length} stages)
          </strong>{' '}
          {job && <span className={`badge status-${job.status}`}>{job.status.toUpperCase()}</span>}
          {sseStatus === 'connected' && <span className="muted small-text"> · Live SSE</span>}
          {sseStatus === 'reconnecting' && (
            <span className="text-err small-text"> · Reconnecting to SSE...</span>
          )}
          {sseStatus === 'disconnected' && isActive && (
            <span className="text-err small-text"> · Backend stream disconnected</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isActive && (
            <button type="button" className="chip-btn" onClick={onCancel}>
              Cancel Job
            </button>
          )}
          {job?.status === 'failed' && (
            <>
              <button type="button" className="btn" onClick={onRetry}>
                Retry
              </button>
              <Link to="/" className="btn btn-secondary">
                Use a template instead
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="pipeline-progress-track" aria-label={`Pipeline progress ${pct}%`}>
        <div className="pipeline-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      {job?.status === 'completed' && (
        <p className="badge status-completed" role="status" style={{ marginBottom: 12 }}>
          Game generated, compiled, and passed automated QA. Play it in the preview below!
        </p>
      )}

      {job?.error && (
        <p className="error-banner" role="alert" style={{ marginBottom: 12 }}>
          {job.error}
        </p>
      )}

      <div className="pipeline-steps">
        {stages.map((stage) => {
          const rec = stepMap.get(stage.key);
          const parsed = summarizeDetail(rec?.status ?? 'pending', rec?.detailJson ?? null);
          const rawStatus = rec?.status ?? 'pending';
          const displayStatus = parsed.isSkipped
            ? 'SKIPPED'
            : rawStatus === 'warn'
              ? 'WARN'
              : rawStatus.toUpperCase();
          const cssStatus = parsed.isSkipped ? 'skipped' : rawStatus;

          return (
            <div key={stage.key} className={`pipeline-step-row step-${cssStatus}`}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: '12.5px' }}>{stage.label}</strong>
                {parsed.text && <span className="muted small-text">{parsed.text}</span>}
                {parsed.errorText && (
                  <span className="text-err small-text">{parsed.errorText}</span>
                )}
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <span className={`badge status-${cssStatus}`}>{displayStatus}</span>
                <div className="muted small-text" style={{ marginTop: 3 }}>
                  {rec ? `${formatDuration(rec.startedAt, rec.finishedAt)} · att ${rec.attempts}` : '—'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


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

  return (
    <div className="timeline-box">
      <div className="section-head">
        <div>
          <strong>GAME GENERATION PROGRESS</strong>{' '}
          {job && <span className={`badge status-${job.status}`}>{job.status.toUpperCase()}</span>}
          {sseStatus === 'connected' && <span className="muted small-text"> · Live SSE</span>}
          {sseStatus === 'reconnecting' && (
            <span className="text-err small-text"> · Reconnecting to SSE...</span>
          )}
          {sseStatus === 'disconnected' && isActive && (
            <span className="text-err small-text"> · Backend stream disconnected</span>
          )}
        </div>
        <div className="nav-links">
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

      {job?.status === 'completed' && (
        <p className="success-banner" role="status">
          Game generated, compiled, and passed automated QA. Play it in the preview below!
        </p>
      )}

      {job?.error && (
        <p className="error-banner" role="alert">
          {job.error}
        </p>
      )}

      <div className="pipeline-list">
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
            <div key={stage.key} className={`pipeline-row pipeline-${cssStatus}`}>
              <div className="pipeline-stage-name">
                <strong>{stage.label}</strong>
                {parsed.text && <span className="muted small-text">{parsed.text}</span>}
                {parsed.errorText && (
                  <span className="text-err small-text">{parsed.errorText}</span>
                )}
              </div>
              <div className="pipeline-stage-meta">
                <span className={`badge step-${cssStatus}`}>{displayStatus}</span>
                <span className="muted small-text">
                  {rec ? `${formatDuration(rec.startedAt, rec.finishedAt)} · att ${rec.attempts}` : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


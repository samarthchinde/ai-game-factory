import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { JobItem, JobStepItem } from '../api.js';
import { Button } from './ui/Button.js';
import { CheckIcon, ChevronDownIcon, RefreshIcon } from './ui/icons.js';
import { ProgressBar } from './ui/Primitives.js';
import { StatusPill } from './ui/StatusPill.js';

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
      return {
        text: typeof d.reason === 'string' ? `Skipped (${d.reason})` : 'Skipped',
        isSkipped: true,
        errorText: null,
      };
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
    if (typeof d.agentName === 'string') parts.push(`[${d.agentName}]`);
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
  const isCompleted = job?.status === 'completed';
  const [expanded, setExpanded] = useState<boolean>(!isCompleted);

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
  const totalDuration = job ? formatDuration(job.createdAt, job.finishedAt) : '—';

  const showGrid = !isCompleted || expanded;

  return (
    <div className="panel panel-elevated">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div className="row-wrap">
          <strong className="small-text">
            Production Pipeline ({completedCount}/{stages.length})
          </strong>
          {job && <StatusPill status={job.status} />}
          {isCompleted && totalDuration !== '—' && (
            <span className="caption-text muted">Completed in {totalDuration}</span>
          )}
          {sseStatus === 'connected' && <span className="caption-text text-ok">· Live SSE</span>}
          {sseStatus === 'reconnecting' && (
            <span className="caption-text text-warn">· Reconnecting to SSE...</span>
          )}
          {sseStatus === 'disconnected' && isActive && (
            <span className="caption-text text-err">· Stream disconnected (polling)</span>
          )}
        </div>

        <div className="row-wrap">
          {isActive && (
            <Button variant="danger" size="sm" onClick={onCancel}>
              Cancel Job
            </Button>
          )}
          {job?.status === 'failed' && (
            <>
              <Button size="sm" leftIcon={<RefreshIcon size={13} />} onClick={onRetry}>
                Retry
              </Button>
              <Link to="/create#templates" className="btn btn-secondary btn-sm">
                Use a template instead
              </Link>
            </>
          )}
          {isCompleted && (
            <button
              type="button"
              className="chip-btn"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={showGrid}
            >
              <span>{showGrid ? 'Hide stages' : 'Show stages'}</span>
              <ChevronDownIcon
                size={14}
                style={{ transform: showGrid ? 'rotate(180deg)' : 'none' }}
              />
            </button>
          )}
        </div>
      </div>

      <ProgressBar
        value={pct}
        tone={job?.status === 'failed' ? 'err' : isCompleted ? 'ok' : 'accent'}
        label={`Pipeline progress ${pct}%`}
      />

      {isCompleted && (
        <div className="banner banner-ok" role="status" style={{ marginTop: 12 }}>
          <span className="row-wrap">
            <CheckIcon size={15} />
            <span>Game generated, compiled, and passed automated QA. Play it in the preview below!</span>
          </span>
        </div>
      )}

      {job?.error && (
        <p className="error-banner" role="alert" style={{ marginTop: 12 }}>
          {job.error}
        </p>
      )}

      {showGrid && (
        <div className="pipeline-steps-grid">
          {stages.map((stage) => {
            const rec = stepMap.get(stage.key);
            const parsed = summarizeDetail(rec?.status ?? 'pending', rec?.detailJson ?? null);
            const rawStatus = rec?.status ?? 'pending';
            const cssStatus = parsed.isSkipped ? 'skipped' : rawStatus;

            return (
              <div key={stage.key} className={`pipeline-step-card step-${cssStatus}`}>
                <div className="row-between">
                  <strong className="caption-text">{stage.label}</strong>
                  <StatusPill status={cssStatus} dot={false} />
                </div>
                {parsed.text && <span className="caption-text muted">{parsed.text}</span>}
                {parsed.errorText && (
                  <span className="caption-text text-err">{parsed.errorText}</span>
                )}
                <span className="caption-text subtle">
                  {rec ? `${formatDuration(rec.startedAt, rec.finishedAt)} · att ${rec.attempts}` : 'Waiting'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

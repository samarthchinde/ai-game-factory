import type { QAReportRecord } from '../api.js';
import { ProgressBar, ScoreRing } from './ui/Primitives.js';
import { StatusPill } from './ui/StatusPill.js';

export interface QualitySummaryProps {
  qa: QAReportRecord | null;
}

const READINESS_HELP: Record<string, string> = {
  ready: 'All QA gates passed with a score >= 80 and no warnings. Ready for approval & export.',
  needs_review: 'Build passed critical checks but has warnings or a score below 80. Review before publishing.',
  blocked: 'One or more automated QA gates failed. Fix issues before exporting.',
};

export function QualitySummary({ qa }: QualitySummaryProps) {
  if (!qa) {
    return (
      <div className="panel panel-elevated">
        <span className="muted small-text">
          Quality summary will appear once compilation and automated QA complete.
        </span>
      </div>
    );
  }

  const { report } = qa;
  const overall = report.qualityScore ?? (qa.passed ? 100 : 0);
  const tech = report.technicalScore ?? overall;
  const visual = report.visualScore ?? overall;
  const gameplay = report.gameplayScore ?? overall;
  const readiness = report.publishReadiness ?? (qa.passed ? 'ready' : 'blocked');

  return (
    <div className="panel">
      <div className="quality-summary-grid">
        <ScoreRing score={overall} />

        <div className="stack-xs" style={{ flex: 1, minWidth: 220 }}>
          <div className="row-between">
            <div className="row-wrap">
              <StatusPill status={qa.passed ? 'pass' : 'fail'} label={qa.passed ? 'QA Passed' : 'QA Failed'} />
              <StatusPill
                status={readiness}
                title={READINESS_HELP[readiness] ?? 'Publish readiness status'}
              />
            </div>
            <span className="caption-text muted">
              Bundle: {Math.round(report.metrics.sizeBytes / 1024)} KB
            </span>
          </div>

          <div className="quality-axes">
            <div className="stack-xs">
              <div className="row-between caption-text">
                <span className="muted">Technical</span>
                <strong>{tech}</strong>
              </div>
              <ProgressBar value={tech} tone={tech >= 80 ? 'ok' : 'warn'} label={`Technical ${tech}`} />
            </div>

            <div className="stack-xs">
              <div className="row-between caption-text">
                <span className="muted">Visual</span>
                <strong>{visual}</strong>
              </div>
              <ProgressBar value={visual} tone={visual >= 80 ? 'ok' : 'warn'} label={`Visual ${visual}`} />
            </div>

            <div className="stack-xs">
              <div className="row-between caption-text">
                <span className="muted">Gameplay</span>
                <strong>{gameplay}</strong>
              </div>
              <ProgressBar value={gameplay} tone={gameplay >= 80 ? 'ok' : 'warn'} label={`Gameplay ${gameplay}`} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

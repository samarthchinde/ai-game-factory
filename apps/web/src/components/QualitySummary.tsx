import type { QAReportRecord } from '../api.js';

export interface QualitySummaryProps {
  qa: QAReportRecord | null;
}

export function QualitySummary({ qa }: QualitySummaryProps) {
  if (!qa) {
    return (
      <div className="panel" style={{ padding: '14px 16px' }}>
        <span className="muted small-text">QA report will appear once compilation completes.</span>
      </div>
    );
  }

  const { report } = qa;
  return (
    <div className="panel" style={{ padding: '14px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`badge ${qa.passed ? 'status-approved' : 'status-failed'}`}>
            {qa.passed ? 'QA PASSED' : 'QA FAILED'}
          </span>
          {typeof report.qualityScore === 'number' && (
            <strong>Quality {report.qualityScore}/100</strong>
          )}
          {report.rubric24of30 && (
            <span className={`badge ${report.rubric24of30.passed24of30 ? 'status-approved' : 'status-warn'}`}>
              Gate {report.rubric24of30.total}/{report.rubric24of30.max} (min {report.rubric24of30.minDimension}/5)
            </span>
          )}
          {typeof report.technicalScore === 'number' && (
            <span className="muted small-text">
              Tech {report.technicalScore} · Visual {report.visualScore ?? 0} · Gameplay{' '}
              {report.gameplayScore ?? 0}
              {typeof report.progressionScore === 'number' ? ` · Prog ${report.progressionScore}` : ''}
            </span>
          )}
        </div>
        {report.publishReadiness && <span className="badge">{report.publishReadiness}</span>}
      </div>
    </div>
  );
}


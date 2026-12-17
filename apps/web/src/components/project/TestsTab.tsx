import { useState } from 'react';
import { getApiBaseUrl, type QAReportRecord, type VersionItem } from '../../api.js';
import { AssetPreview, type SpecAssetItem } from '../AssetPreview.js';
import { AlertIcon, ShieldCheckIcon } from '../ui/icons.js';
import { Modal } from '../ui/Modal.js';
import { EmptyState } from '../ui/Primitives.js';
import { StatusPill } from '../ui/StatusPill.js';

export interface TestsTabProps {
  projectId: string;
  qa: QAReportRecord | null;
  activeVersion: VersionItem | null;
}

export function TestsTab({ projectId, qa, activeVersion }: TestsTabProps) {
  const [lightboxShot, setLightboxShot] = useState<string | null>(null);

  if (!qa) {
    return (
      <EmptyState
        icon={<ShieldCheckIcon size={22} />}
        title="No QA report yet"
        description="Automated quality gates run right after compilation completes."
      />
    );
  }

  const assets = (() => {
    try {
      const parsed = activeVersion
        ? (JSON.parse(activeVersion.specJson) as { assets?: SpecAssetItem[] })
        : null;
      return parsed?.assets ?? [];
    } catch {
      return [];
    }
  })();

  const hasShots =
    Boolean(qa.report.screenshots && qa.report.screenshots.length > 0 && activeVersion);

  return (
    <div className="stack-gap">
      {qa.report.repairHints && qa.report.repairHints.length > 0 && (
        <div className="banner banner-warn">
          <div className="row-wrap">
            <AlertIcon size={16} />
            <div>
              <strong>Actionable Notes</strong>
              <ul className="small-text muted" style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {qa.report.repairHints.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="gate-cards">
        {qa.report.gates.map((g) => (
          <div key={g.id} className="gate-card">
            <div className="row-between">
              <strong className="small-text">{g.name}</strong>
              <div className="row-wrap">
                <span className="caption-text subtle mono">{g.durationMs}ms</span>
                <StatusPill status={g.status} />
              </div>
            </div>
            <p className="muted small-text" style={{ margin: '6px 0 0' }}>
              {g.details}
            </p>
          </div>
        ))}
      </div>

      {hasShots && activeVersion && (
        <div className="stack-xs">
          <strong className="small-text">Playwright Visual QA Screenshots</strong>
          <div className="screenshot-gallery">
            {(['menu.png', 'play.png', 'results.png'] as const).map((shot) => {
              const url = `${getApiBaseUrl()}/api/projects/${projectId}/versions/${activeVersion.number}/screenshots/${shot}`;
              return (
                <button
                  key={shot}
                  type="button"
                  className="screenshot-thumb-btn"
                  onClick={() => setLightboxShot(url)}
                >
                  <img src={url} alt={shot} />
                  <span className="caption-text muted">{shot}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {assets.length > 0 && (
        <div className="stack-xs">
          <strong className="small-text">Generated Assets &amp; Commercial Rights</strong>
          <AssetPreview assets={assets} />
        </div>
      )}

      <Modal
        open={Boolean(lightboxShot)}
        title="QA Screenshot Preview"
        size="lg"
        onClose={() => setLightboxShot(null)}
      >
        {lightboxShot && (
          <img
            src={lightboxShot}
            alt="Full QA screenshot"
            style={{ width: '100%', borderRadius: 10, display: 'block' }}
          />
        )}
      </Modal>
    </div>
  );
}

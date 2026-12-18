import { useState } from 'react';
import {
  getApiBaseUrl,
  type AssetRecord,
  type ExportItem,
  type ExportTargetInfo,
  type PublishReadinessResponse,
} from '../../api.js';
import { Button, CopyButton } from '../ui/Button.js';
import { DownloadIcon, RocketIcon } from '../ui/icons.js';
import { StatusPill } from '../ui/StatusPill.js';

export interface PublishTabProps {
  versionNumber: number;
  playUrl: string | null;
  exportTargets: ExportTargetInfo[];
  exportsList: ExportItem[];
  assets: AssetRecord[];
  readiness: PublishReadinessResponse | null;
  exporting: boolean;
  exportError: string | null;
  onExport: (targets: string[], rightsReviewed: boolean) => Promise<void>;
}

export function PublishTab({
  versionNumber,
  playUrl,
  exportTargets,
  exportsList,
  assets,
  readiness,
  exporting,
  exportError,
  onExport,
}: PublishTabProps) {
  const [selectedTargets, setSelectedTargets] = useState<string[]>(['portal', 'web', 'itch.io']);
  const [rightsReviewed, setRightsReviewed] = useState(false);

  const hasPokiConflict =
    selectedTargets.includes('poki') &&
    selectedTargets.some((x) => ['crazygames', 'itch.io', 'web', 'youtube-playables'].includes(x));

  return (
    <div className="stack-gap">
      <div className="row-between">
        <div>
          <strong className="small-text">Export &amp; Publish (v{versionNumber})</strong>
          <p className="caption-text muted" style={{ margin: 0 }}>
            Select one or more target platforms to generate ready-to-upload ZIP bundles.
          </p>
        </div>
        {playUrl && <CopyButton text={playUrl} label="Copy Share Link" copiedLabel="Copied Link!" />}
      </div>

      {readiness && (
        <div className="panel panel-elevated stack-xs">
          <div className="row-between">
            <strong className="small-text">Publish Readiness Checklist</strong>
            <StatusPill
              status={readiness.ready ? 'ready' : 'blocked'}
              label={readiness.ready ? 'Ready for Export' : 'Action Required'}
            />
          </div>
          {readiness.checks.map((c) => (
            <div key={c.name} className="row-between small-text">
              <span>{c.name}</span>
              <div className="row-wrap">
                <span className="caption-text muted">{c.detail}</span>
                <StatusPill status={c.status} dot={false} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="template-grid">
        {exportTargets.map((t) => {
          const checked = selectedTargets.includes(t.id);
          return (
            <div key={t.id} className="gate-card stack-xs">
              <div className="row-between">
                <label className="row-wrap" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setSelectedTargets((prev) =>
                        e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id),
                      );
                    }}
                  />
                  <strong className="small-text">{t.name}</strong>
                </label>
                <StatusPill status={t.status} dot={false} />
              </div>
              <p className="muted caption-text" style={{ margin: 0 }}>
                {t.description}
              </p>
              <details>
                <summary className="caption-text subtle" style={{ cursor: 'pointer' }}>
                  Deployment steps
                </summary>
                <ol className="caption-text muted" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {t.deploySteps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </details>
            </div>
          );
        })}
      </div>

      <div className="panel panel-elevated stack-xs">
        <strong className="small-text">Rights &amp; Policy Disclosure</strong>
        <ul className="small-text muted" style={{ margin: 0, paddingLeft: 18 }}>
          <li>All built-in assets are procedural SVG/WebAudio or system fonts/emoji (CC0-1.0).</li>
          <li>AI-assisted spec/text — verify factual accuracy before public release.</li>
          {hasPokiConflict && (
            <li className="text-err">
              Warning: Poki exclusivity terms may restrict publishing on other web portals.
            </li>
          )}
        </ul>
        <label className="row-wrap small-text" style={{ cursor: 'pointer', marginTop: 4 }}>
          <input
            type="checkbox"
            checked={rightsReviewed}
            onChange={(e) => setRightsReviewed(e.target.checked)}
          />
          <span>I reviewed these rights &amp; policy notes</span>
        </label>
      </div>

      {exportError && (
        <p className="error-banner" role="alert">
          {exportError}
        </p>
      )}

      <div>
        <Button
          loading={exporting}
          disabled={exporting || !rightsReviewed || selectedTargets.length === 0}
          leftIcon={<RocketIcon size={14} />}
          onClick={() => void onExport(selectedTargets, rightsReviewed)}
        >
          {exporting ? 'Packaging ZIPs...' : `Export Selected (${selectedTargets.length})`}
        </Button>
      </div>

      {exportsList.length > 0 && (
        <div className="stack-xs">
          <strong className="small-text">Generated Export Packages</strong>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Download</th>
                </tr>
              </thead>
              <tbody>
                {exportsList.map((ex) => (
                  <tr key={ex.id}>
                    <td>
                      <strong>{ex.target}</strong>
                    </td>
                    <td>
                      <StatusPill status={ex.status} dot={false} />
                    </td>
                    <td className="caption-text muted">
                      {ex.createdAt ? new Date(ex.createdAt).toLocaleString() : '—'}
                    </td>
                    <td>
                      <a
                        className="btn btn-secondary btn-sm"
                        href={`${getApiBaseUrl()}/api/exports/${encodeURIComponent(ex.id)}/download`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <DownloadIcon size={13} />
                        <span>Download ZIP</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {assets.length > 0 && (
        <div className="stack-xs">
          <strong className="small-text">Asset Provenance Registry</strong>
          <div className="table-scroll">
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
                    <td className="caption-text">
                      {a.provider} (<code>{a.modelId}</code>)
                    </td>
                    <td className="caption-text">{a.licence}</td>
                    <td>
                      <StatusPill
                        status={a.commercialSafe === 'yes' ? 'approved' : 'warn'}
                        label={a.commercialSafe}
                        dot={false}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

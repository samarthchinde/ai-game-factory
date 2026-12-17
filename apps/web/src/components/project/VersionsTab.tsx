import { useState } from 'react';
import type { VersionItem } from '../../api.js';
import { Button } from '../ui/Button.js';
import { HistoryIcon } from '../ui/icons.js';
import { ConfirmDialog, Modal } from '../ui/Modal.js';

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

export interface VersionsTabProps {
  versions: VersionItem[];
  selectedVersionNum: number | null;
  onOpenVersion: (v: VersionItem) => void;
  onRestoreVersion: (v: VersionItem) => Promise<void>;
}

export function VersionsTab({
  versions,
  selectedVersionNum,
  onOpenVersion,
  onRestoreVersion,
}: VersionsTabProps) {
  const [restoreTarget, setRestoreTarget] = useState<VersionItem | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [compareVersion, setCompareVersion] = useState<VersionItem | null>(null);

  const ordered = [...versions].reverse();

  async function handleConfirmRestore() {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      await onRestoreVersion(restoreTarget);
    } finally {
      setRestoring(false);
      setRestoreTarget(null);
    }
  }

  const compareParent = compareVersion
    ? versions.find((p) => p.id === compareVersion.parentVersionId)
    : undefined;
  const compareChanged = compareVersion ? diffTopSections(compareVersion, compareParent) : [];

  return (
    <div className="stack-sm">
      <div className="version-timeline">
        {ordered.map((v) => {
          const parent = versions.find((p) => p.id === v.parentVersionId);
          const changed = diffTopSections(v, parent);
          const isSelected = selectedVersionNum === v.number;

          return (
            <div key={v.id} className={`version-node${isSelected ? ' current' : ''}`}>
              <div className="stack-xs">
                <div className="row-wrap">
                  <strong>v{v.number}</strong>
                  <span className="badge">{v.source}</span>
                  {isSelected && <span className="badge tone-ok">Viewing</span>}
                  {v.createdAt && (
                    <span className="caption-text subtle">
                      {new Date(v.createdAt).toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="row-wrap">
                  <span className="caption-text muted">Changed:</span>
                  {changed.length > 0 ? (
                    changed.map((sec) => (
                      <span key={sec} className="badge">
                        {sec}
                      </span>
                    ))
                  ) : (
                    <span className="caption-text subtle">none</span>
                  )}
                </div>
              </div>

              <div className="row-wrap">
                <Button variant="secondary" size="sm" onClick={() => onOpenVersion(v)}>
                  Open
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCompareVersion(v)}
                >
                  Inspect Diff
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<HistoryIcon size={13} />}
                  onClick={() => setRestoreTarget(v)}
                >
                  Restore
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title={`Restore v${restoreTarget?.number ?? ''}?`}
        description="Restoring does not overwrite history. It saves a brand-new immutable version copied from this snapshot and re-compiles the game."
        confirmLabel="Restore as New Version"
        loading={restoring}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setRestoreTarget(null)}
      />

      <Modal
        open={Boolean(compareVersion)}
        size="lg"
        title={
          compareVersion
            ? `Version v${compareVersion.number} Changes${compareParent ? ` vs v${compareParent.number}` : ''}`
            : 'Diff'
        }
        onClose={() => setCompareVersion(null)}
      >
        {compareVersion && (
          <div className="stack-sm">
            <div className="row-wrap">
              <span className="caption-text muted">Modified top-level sections:</span>
              {compareChanged.map((sec) => (
                <span key={sec} className="badge tone-info">
                  {sec}
                </span>
              ))}
            </div>
            <pre
              className="mono small-text"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 10,
                padding: 12,
                maxHeight: 380,
                overflow: 'auto',
                margin: 0,
              }}
            >
              {(() => {
                try {
                  return JSON.stringify(JSON.parse(compareVersion.specJson), null, 2);
                } catch {
                  return compareVersion.specJson;
                }
              })()}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}

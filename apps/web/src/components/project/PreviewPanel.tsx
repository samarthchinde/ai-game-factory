import { useEffect, useState } from 'react';
import { Button, IconButton } from '../ui/Button.js';
import {
  ExternalLinkIcon,
  MaximizeIcon,
  MonitorIcon,
  PhoneIcon,
  RefreshIcon,
} from '../ui/icons.js';
import { Modal } from '../ui/Modal.js';

export interface PreviewPanelProps {
  playUrl: string;
  versionNumber: number;
  iframeKey: number;
  previewError: string | null;
  rebuilding: boolean;
  onReload: () => void;
  onRebuild: () => void;
  onError: (msg: string) => void;
}

export function PreviewPanel({
  playUrl,
  versionNumber,
  iframeKey,
  previewError,
  rebuilding,
  onReload,
  onRebuild,
  onError,
}: PreviewPanelProps) {
  const [previewMode, setPreviewMode] = useState<'phone' | 'desktop'>('phone');
  const [iframeLoading, setIframeLoading] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setIframeLoading(true);
  }, [playUrl, iframeKey]);

  const iframeNode = (
    <iframe
      key={`${playUrl}-${iframeKey}`}
      src={playUrl}
      title="Game Preview"
      sandbox="allow-scripts allow-same-origin"
      className="preview-iframe"
      onLoad={() => setIframeLoading(false)}
      onError={() => {
        setIframeLoading(false);
        onError(`Unable to load game preview from ${playUrl}`);
      }}
    />
  );

  return (
    <section className="panel preview-panel-sticky" aria-label="Live game preview">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Live Preview (v{versionNumber})</h2>
          <p className="panel-subtitle">Sandboxed HTML5 build on isolated games origin.</p>
        </div>
        <div className="row-wrap">
          <IconButton
            label="Phone viewport (390px)"
            className={previewMode === 'phone' ? 'active-chip' : ''}
            onClick={() => setPreviewMode('phone')}
          >
            <PhoneIcon size={15} />
          </IconButton>
          <IconButton
            label="Desktop viewport"
            className={previewMode === 'desktop' ? 'active-chip' : ''}
            onClick={() => setPreviewMode('desktop')}
          >
            <MonitorIcon size={15} />
          </IconButton>
          <IconButton label="Reload preview" onClick={onReload}>
            <RefreshIcon size={15} />
          </IconButton>
          <IconButton label="Expand fullscreen preview" onClick={() => setFullscreen(true)}>
            <MaximizeIcon size={15} />
          </IconButton>
          <a
            href={playUrl}
            target="_blank"
            rel="noreferrer"
            className="icon-btn"
            aria-label="Open game in new tab"
            title="Open game in new tab"
          >
            <ExternalLinkIcon size={15} />
          </a>
          <Button variant="secondary" size="sm" loading={rebuilding} onClick={onRebuild}>
            Rebuild
          </Button>
        </div>
      </div>

      {previewError && (
        <div className="error-banner" role="alert" style={{ marginBottom: 12 }}>
          <strong>Preview error:</strong> {previewError}
        </div>
      )}

      <div className="preview-stage">
        <div className={`device-frame mode-${previewMode}`}>
          {iframeLoading && (
            <div className="preview-loading-overlay">
              <span className="spinner" aria-hidden="true" />
              <span className="caption-text muted">Loading isolated build...</span>
            </div>
          )}
          {iframeNode}
        </div>
      </div>

      <Modal
        open={fullscreen}
        size="lg"
        title={`Live Preview — v${versionNumber}`}
        subtitle="Sandboxed isolated build"
        onClose={() => setFullscreen(false)}
      >
        <div className="device-frame mode-desktop" style={{ height: '70vh' }}>
          {iframeNode}
        </div>
      </Modal>
    </section>
  );
}

import { LayersIcon } from './ui/icons.js';
import { StatusPill } from './ui/StatusPill.js';

export interface SpecAssetItem {
  id: string;
  name: string;
  type: string;
  dataUri?: string;
  provider: string;
  modelId: string;
  licence: string;
  commercialSafe: string;
  status?: string;
}

export function AssetPreview({ assets }: { assets: SpecAssetItem[] }) {
  if (assets.length === 0) {
    return <p className="muted small-text">No registered assets on this version.</p>;
  }

  return (
    <div className="asset-card-grid">
      {assets.map((a) => (
        <div key={a.id} className="asset-card">
          <div className="asset-card-media">
            {a.dataUri ? (
              <img src={a.dataUri} alt={a.name} />
            ) : (
              <span className="muted row-wrap caption-text">
                <LayersIcon size={16} />
                <span>{a.type}</span>
              </span>
            )}
          </div>
          <div className="row-between">
            <strong className="small-text truncate" title={a.name}>
              {a.name}
            </strong>
            <StatusPill status={a.status ?? 'ready'} dot={false} />
          </div>
          <div className="caption-text muted truncate">
            {a.provider} · <code>{a.modelId}</code>
          </div>
          <div className="row-between caption-text">
            <span className="subtle">{a.licence}</span>
            <StatusPill
              status={a.commercialSafe === 'yes' ? 'approved' : a.commercialSafe === 'restricted' ? 'blocked' : 'warn'}
              label={`Commercial: ${a.commercialSafe}`}
              dot={false}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

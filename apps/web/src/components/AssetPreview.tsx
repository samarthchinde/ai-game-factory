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
    <table className="data-table">
      <thead>
        <tr>
          <th>Preview</th>
          <th>Asset</th>
          <th>Status</th>
          <th>Provider / Model</th>
          <th>Licence</th>
          <th>Commercial</th>
        </tr>
      </thead>
      <tbody>
        {assets.map((a) => (
          <tr key={a.id}>
            <td>
              {a.dataUri ? (
                <img
                  src={a.dataUri}
                  alt={a.name}
                  style={{
                    width: 36,
                    height: 36,
                    objectFit: 'contain',
                    borderRadius: 6,
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              ) : (
                <span className="muted small-text">—</span>
              )}
            </td>
            <td>
              <strong>{a.name}</strong> <span className="muted small-text">({a.type})</span>
            </td>
            <td>
              <span className={`badge ${a.status === 'failed' ? 'status-failed' : a.status === 'fallback' ? 'status-warn' : 'status-approved'}`}>
                {a.status ?? 'ready'}
              </span>
            </td>
            <td className="small-text">
              {a.provider} / <code>{a.modelId}</code>
            </td>
            <td className="small-text">{a.licence}</td>
            <td>
              <span className={`badge ${a.commercialSafe === 'yes' ? 'status-approved' : 'status-generating'}`}>
                {a.commercialSafe}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}


import type { AssetManifestEntry } from '@ai-game-factory/gdl';

export interface AssetValidationResult {
  ok: boolean;
  issues: string[];
}

export function validateAssetEntry(asset: AssetManifestEntry): AssetValidationResult {
  const issues: string[] = [];

  if (!asset.id || !asset.name) {
    issues.push(`Asset missing id or name`);
  }

  if (asset.type === 'audio') {
    return { ok: issues.length === 0, issues };
  }

  if (!asset.dataUri) {
    issues.push(`Asset "${asset.id}" missing dataUri`);
    return { ok: false, issues };
  }

  if (asset.dataUri.startsWith('data:image/svg+xml;utf8,')) {
    const raw = decodeURIComponent(asset.dataUri.slice('data:image/svg+xml;utf8,'.length));
    if (!raw.includes('<svg') || !raw.includes('</svg>')) {
      issues.push(`Asset "${asset.id}" has invalid SVG markup`);
    }
  } else if (asset.dataUri.startsWith('data:image/png;base64,')) {
    const b64 = asset.dataUri.slice('data:image/png;base64,'.length);
    const buf = Buffer.from(b64, 'base64');
    if (buf.byteLength < 16 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
      issues.push(`Asset "${asset.id}" has invalid PNG header or empty payload`);
    }
  } else if (asset.dataUri.startsWith('data:image/webp;base64,')) {
    const b64 = asset.dataUri.slice('data:image/webp;base64,'.length);
    const buf = Buffer.from(b64, 'base64');
    if (buf.byteLength < 16 || buf.subarray(0, 4).toString('ascii') !== 'RIFF') {
      issues.push(`Asset "${asset.id}" has invalid WebP header or empty payload`);
    }
  } else {
    issues.push(`Asset "${asset.id}" uses unsupported dataUri format`);
  }

  if (asset.width !== undefined && asset.width <= 0) {
    issues.push(`Asset "${asset.id}" has invalid width ${asset.width}`);
  }
  if (asset.height !== undefined && asset.height <= 0) {
    issues.push(`Asset "${asset.id}" has invalid height ${asset.height}`);
  }

  if (asset.type === 'spritesheet') {
    if (!asset.spriteSheet) {
      issues.push(`Spritesheet "${asset.id}" is missing spriteSheet frame metadata`);
    } else if (
      asset.spriteSheet.frameWidth <= 0 ||
      asset.spriteSheet.frameHeight <= 0 ||
      asset.spriteSheet.frameCount < 1
    ) {
      issues.push(`Spritesheet "${asset.id}" has invalid frame dimensions or count`);
    }
  }

  return { ok: issues.length === 0, issues };
}

export function validateAssetBatch(assets: AssetManifestEntry[]): AssetValidationResult {
  const issues: string[] = [];
  for (const asset of assets) {
    const res = validateAssetEntry(asset);
    if (!res.ok) issues.push(...res.issues);
  }
  return { ok: issues.length === 0, issues };
}


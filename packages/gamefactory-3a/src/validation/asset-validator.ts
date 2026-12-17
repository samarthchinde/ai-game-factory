import fs from 'node:fs';
import path from 'node:path';

export interface GlbValidationResult {
  ok: boolean;
  sizeBytes: number;
  version: number | null;
  reason?: string;
}

export function validateGlbFile(filePath: string, allowedRoot?: string): GlbValidationResult {
  const resolved = path.resolve(filePath);
  if (allowedRoot) {
    const rootResolved = path.resolve(allowedRoot);
    if (!resolved.startsWith(rootResolved)) {
      return { ok: false, sizeBytes: 0, version: null, reason: 'Path escapes allowed asset directory' };
    }
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return { ok: false, sizeBytes: 0, version: null, reason: 'GLB file does not exist' };
  }

  const buf = fs.readFileSync(resolved);
  if (buf.byteLength < 12) {
    return { ok: false, sizeBytes: buf.byteLength, version: null, reason: 'File smaller than 12-byte GLB header' };
  }

  const magic = buf.subarray(0, 4).toString('ascii');
  if (magic !== 'glTF') {
    return { ok: false, sizeBytes: buf.byteLength, version: null, reason: `Invalid GLB magic "${magic}"` };
  }

  const version = buf.readUInt32LE(4);
  if (version !== 2) {
    return { ok: false, sizeBytes: buf.byteLength, version, reason: `Unsupported glTF version ${version}` };
  }

  return { ok: true, sizeBytes: buf.byteLength, version };
}


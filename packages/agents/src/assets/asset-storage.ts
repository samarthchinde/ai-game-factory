import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AssetFormat } from '@ai-game-factory/gdl';

export const ALLOWED_ASSET_EXTENSIONS = new Set([
  '.png',
  '.webp',
  '.svg',
  '.json',
  '.tmj',
  '.glb',
  '.gltf',
  '.hdr',
  '.exr',
]);

export const DEFAULT_MAX_ASSET_BYTES = 15 * 1024 * 1024; // 15 MB

export interface StoreAssetResult {
  storageKey: string;
  absolutePath: string;
  sha256: string;
  sizeBytes: number;
  deduplicated: boolean;
}

export function extensionForFormat(format: AssetFormat): string {
  return format.startsWith('.') ? format : `.${format}`;
}

export class AssetStorage {
  public readonly assetsDir: string;
  public readonly objectsDir: string;
  private readonly maxBytes: number;

  constructor(dataDir: string, maxBytes = DEFAULT_MAX_ASSET_BYTES) {
    this.assetsDir = path.resolve(dataDir, 'assets');
    this.objectsDir = path.join(this.assetsDir, 'objects');
    this.maxBytes = maxBytes;
    fs.mkdirSync(this.objectsDir, { recursive: true });
  }

  resolveSafePath(storageKey: string): string {
    if (!storageKey || path.isAbsolute(storageKey) || storageKey.includes('..') || storageKey.includes('\0')) {
      throw new Error(`Unsafe storageKey "${storageKey}"`);
    }
    const resolved = path.resolve(this.assetsDir, storageKey);
    if (!resolved.startsWith(this.assetsDir + path.sep)) {
      throw new Error(`Path traversal rejected for storageKey "${storageKey}"`);
    }
    return resolved;
  }

  storeBuffer(buffer: Buffer, extOrFormat: string): StoreAssetResult {
    if (buffer.byteLength === 0) {
      throw new Error('Cannot store empty (0-byte) asset buffer');
    }
    if (buffer.byteLength > this.maxBytes) {
      throw new Error(`Asset size (${buffer.byteLength} bytes) exceeds limit (${this.maxBytes} bytes)`);
    }
    const normalizedExt = extOrFormat.startsWith('.') ? extOrFormat.toLowerCase() : `.${extOrFormat.toLowerCase()}`;
    if (!ALLOWED_ASSET_EXTENSIONS.has(normalizedExt)) {
      throw new Error(`Unsupported asset extension "${normalizedExt}"`);
    }

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const storageKey = `objects/${sha256}${normalizedExt}`;
    const absolutePath = this.resolveSafePath(storageKey);

    if (fs.existsSync(absolutePath)) {
      return {
        storageKey,
        absolutePath,
        sha256,
        sizeBytes: fs.statSync(absolutePath).size,
        deduplicated: true,
      };
    }

    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, buffer);

    return {
      storageKey,
      absolutePath,
      sha256,
      sizeBytes: buffer.byteLength,
      deduplicated: false,
    };
  }

  importFile(sourceFilePath: string, expectedExt?: string): StoreAssetResult {
    const resolved = path.resolve(sourceFilePath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      throw new Error(`Source asset file not found: ${resolved}`);
    }
    const ext = (expectedExt ?? path.extname(resolved)).toLowerCase();
    const buffer = fs.readFileSync(resolved);
    return this.storeBuffer(buffer, ext);
  }

  readStored(storageKey: string): Buffer {
    const full = this.resolveSafePath(storageKey);
    if (!fs.existsSync(full)) {
      throw new Error(`Stored asset not found at "${storageKey}"`);
    }
    return fs.readFileSync(full);
  }

  exists(storageKey: string): boolean {
    try {
      const full = this.resolveSafePath(storageKey);
      return fs.existsSync(full) && fs.statSync(full).isFile();
    } catch {
      return false;
    }
  }
}


import fs from 'node:fs/promises';
import path from 'node:path';
import type { AssetManifestEntry, SpriteAnimationDef } from '@ai-game-factory/gdl';
import type { AssetStorage } from '../asset-storage.js';
import { resolveAssetsRoot } from '../paths.js';
import type {
  AdapterHealthStatus,
  AssetAdapter,
  AssetAdapterOutput,
  AssetRequest,
  OrchestratedAssetResult,
} from '../types.js';

export interface ParsedPixeloramaMetadata {
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  animations: Record<string, SpriteAnimationDef>;
}

function parseAsepriteStyleFrames(obj: Record<string, unknown>): ParsedPixeloramaMetadata | null {
  const framesRaw = obj.frames;
  const meta = (obj.meta ?? {}) as Record<string, unknown>;
  let frameWidth = 0;
  let frameHeight = 0;
  let frameCount = 0;
  const durationsMs: number[] = [];

  if (Array.isArray(framesRaw)) {
    frameCount = framesRaw.length;
    for (const f of framesRaw) {
      if (!f || typeof f !== 'object') continue;
      const rec = f as Record<string, unknown>;
      const frame = rec.frame as Record<string, unknown> | undefined;
      if (!frameWidth && frame?.w) frameWidth = Number(frame.w);
      if (!frameHeight && frame?.h) frameHeight = Number(frame.h);
      durationsMs.push(Number(rec.duration ?? 100));
    }
  } else if (framesRaw && typeof framesRaw === 'object') {
    const values = Object.values(framesRaw as Record<string, unknown>);
    frameCount = values.length;
    for (const f of values) {
      if (!f || typeof f !== 'object') continue;
      const rec = f as Record<string, unknown>;
      const frame = rec.frame as Record<string, unknown> | undefined;
      if (!frameWidth && frame?.w) frameWidth = Number(frame.w);
      if (!frameHeight && frame?.h) frameHeight = Number(frame.h);
      durationsMs.push(Number(rec.duration ?? 100));
    }
  } else {
    return null;
  }

  if (frameWidth <= 0 || frameHeight <= 0 || frameCount <= 0) return null;

  const animations: Record<string, SpriteAnimationDef> = {};
  const tags = Array.isArray(meta.frameTags) ? meta.frameTags : [];
  for (const rawTag of tags) {
    if (!rawTag || typeof rawTag !== 'object') continue;
    const tag = rawTag as Record<string, unknown>;
    const name = String(tag.name ?? '').trim();
    const from = Number(tag.from ?? 0);
    const to = Number(tag.to ?? from);
    if (!name || !Number.isFinite(from) || !Number.isFinite(to)) continue;
    const avgDuration = durationsMs[from] && durationsMs[from] > 0 ? durationsMs[from] : 120;
    const frameRate = Math.max(1, Math.min(60, Math.round(1000 / avgDuration)));
    animations[name] = {
      start: Math.max(0, from),
      end: Math.max(from, to),
      frameRate,
      repeat: tag.direction === 'once' ? 0 : -1,
    };
  }

  if (Object.keys(animations).length === 0) {
    const avgDuration = durationsMs[0] && durationsMs[0] > 0 ? durationsMs[0] : 120;
    animations.idle = {
      start: 0,
      end: Math.max(0, frameCount - 1),
      frameRate: Math.max(1, Math.min(60, Math.round(1000 / avgDuration))),
      repeat: -1,
    };
  }

  return { frameWidth, frameHeight, frameCount, animations };
}

export function parsePixeloramaMetadata(rawText: string): ParsedPixeloramaMetadata {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Invalid Pixelorama JSON: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Pixelorama metadata JSON must be an object');
  }

  const obj = parsed as Record<string, unknown>;
  const aseStyle = parseAsepriteStyleFrames(obj);
  if (aseStyle) return aseStyle;

  const frameWidth = Number(obj.frameWidth);
  const frameHeight = Number(obj.frameHeight);
  if (!Number.isFinite(frameWidth) || frameWidth <= 0 || !Number.isFinite(frameHeight) || frameHeight <= 0) {
    throw new Error('Pixelorama metadata missing frameWidth/frameHeight');
  }

  const animations: Record<string, SpriteAnimationDef> = {};
  const rawAnims = obj.animations;
  let maxFrame = 0;
  if (rawAnims && typeof rawAnims === 'object') {
    for (const [name, defRaw] of Object.entries(rawAnims as Record<string, unknown>)) {
      if (!defRaw || typeof defRaw !== 'object') continue;
      const def = defRaw as Record<string, unknown>;
      const start = Number(def.start ?? def.from ?? 0);
      const end = Number(def.end ?? def.to ?? start);
      const frameRate = Number(def.frameRate ?? def.fps ?? 8);
      const repeat = def.repeat !== undefined ? Number(def.repeat) : -1;
      maxFrame = Math.max(maxFrame, end);
      animations[name] = {
        start: Math.max(0, start),
        end: Math.max(start, end),
        frameRate: Math.max(1, Math.min(60, frameRate)),
        repeat,
      };
    }
  }

  if (Object.keys(animations).length === 0) {
    animations.idle = { start: 0, end: 0, frameRate: 8, repeat: -1 };
  }

  return {
    frameWidth,
    frameHeight,
    frameCount: Number(obj.frameCount ?? maxFrame + 1),
    animations,
  };
}

export async function importPixeloramaSpritesheet(input: {
  storage: AssetStorage;
  id: string;
  pngPath?: string;
  pngBuffer?: Buffer;
  metadataPath?: string;
  metadataJson?: string;
  license?: string;
  attribution?: string;
}): Promise<{
  result: OrchestratedAssetResult;
  parsed: ParsedPixeloramaMetadata;
}> {
  const pngBuffer = input.pngBuffer ?? (input.pngPath ? await fs.readFile(input.pngPath) : null);
  if (!pngBuffer) {
    throw new Error('importPixeloramaSpritesheet requires pngBuffer or pngPath');
  }
  const metaRaw = input.metadataJson ?? (input.metadataPath ? await fs.readFile(input.metadataPath, 'utf8') : null);
  if (!metaRaw) {
    throw new Error('importPixeloramaSpritesheet requires metadataJson or metadataPath');
  }

  const parsed = parsePixeloramaMetadata(metaRaw);
  const stored = input.storage.storeBuffer(pngBuffer, 'png');

  const entry: AssetManifestEntry = {
    id: input.id,
    name: input.id,
    type: 'spritesheet',
    path: `assets/${input.id}.png`,
    storageKey: stored.storageKey,
    sha256: stored.sha256,
    format: 'png',
    width: parsed.frameWidth,
    height: parsed.frameHeight,
    status: 'ready',
    provider: 'pixelorama',
    modelId: 'pixelorama-spritesheet',
    source: 'imported-user',
    licence: input.license ?? 'project-owned',
    attribution: input.attribution ?? 'Pixelorama Spritesheet',
    commercialSafe: 'yes',
    spriteSheet: {
      frameWidth: parsed.frameWidth,
      frameHeight: parsed.frameHeight,
      frameCount: parsed.frameCount,
      animations: parsed.animations,
    },
  };

  return {
    parsed,
    result: {
      entry,
      sizeBytes: stored.sizeBytes,
      deduplicated: stored.deduplicated,
      metadata: {
        frameWidth: parsed.frameWidth,
        frameHeight: parsed.frameHeight,
        frameCount: parsed.frameCount,
        animations: parsed.animations,
      },
      warnings: [],
    },
  };
}

export class PixeloramaCatalogAdapter implements AssetAdapter {
  readonly id = 'pixelorama' as const;
  readonly gpuRequired = false;
  private readonly sheetsDir: string;

  constructor(options: { dataDir?: string; sheetsDir?: string } = {}) {
    const assetsRoot = resolveAssetsRoot(options.dataDir);
    this.sheetsDir = path.resolve(options.sheetsDir ?? path.join(assetsRoot, 'spritesheets'));
  }

  async probe(): Promise<AdapterHealthStatus> {
    const checkedAt = new Date().toISOString();
    try {
      const entries = await fs.readdir(this.sheetsDir);
      const pngs = entries.filter((f) => f.toLowerCase().endsWith('.png'));
      return {
        id: this.id,
        configured: true,
        reachable: true,
        gpuRequired: false,
        checkedAt,
        note: `Pixelorama spritesheets directory ready (${pngs.length} .png sheets at ${this.sheetsDir})`,
      };
    } catch {
      return {
        id: this.id,
        configured: false,
        reachable: false,
        gpuRequired: false,
        checkedAt,
        error: `Pixelorama spritesheets directory not found at ${this.sheetsDir}. Export .png + .json there to auto-load.`,
      };
    }
  }

  async generateOrFetch(req: AssetRequest): Promise<AssetAdapterOutput | null> {
    if (req.type !== 'spritesheet' && req.type !== 'sprite') return null;
    let entries: string[];
    try {
      entries = await fs.readdir(this.sheetsDir);
    } catch {
      return null;
    }

    const pngs = entries.filter((f) => f.toLowerCase().endsWith('.png'));
    if (pngs.length === 0) return null;

    const reqId = req.id.toLowerCase();
    const matchPng =
      pngs.find((f) => path.basename(f, '.png').toLowerCase() === reqId) ??
      pngs.find((f) => path.basename(f, '.png').toLowerCase().includes(reqId)) ??
      null;
    if (!matchPng) return null;

    const baseName = path.basename(matchPng, '.png');
    const jsonName = entries.find((f) => f.toLowerCase() === `${baseName.toLowerCase()}.json`);
    if (!jsonName) return null;

    const [pngBuffer, metaRaw] = await Promise.all([
      fs.readFile(path.join(this.sheetsDir, matchPng)),
      fs.readFile(path.join(this.sheetsDir, jsonName), 'utf8'),
    ]);
    const parsed = parsePixeloramaMetadata(metaRaw);

    return {
      buffer: pngBuffer,
      format: 'png',
      provider: 'pixelorama',
      modelId: 'pixelorama-spritesheet',
      source: 'imported-user',
      licence: 'project-owned',
      attribution: `Pixelorama (${matchPng})`,
      commercialSafe: 'yes',
      width: parsed.frameWidth,
      height: parsed.frameHeight,
      spriteSheet: {
        frameWidth: parsed.frameWidth,
        frameHeight: parsed.frameHeight,
        frameCount: parsed.frameCount,
        animations: parsed.animations,
      },
      metadata: {
        fileName: matchPng,
        metadataFile: jsonName,
        frameCount: parsed.frameCount,
        animations: parsed.animations,
      },
    };
  }
}

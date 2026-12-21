import fs from 'node:fs/promises';
import path from 'node:path';
import type { AssetManifestEntry } from '@ai-game-factory/gdl';
import type { AssetStorage } from '../asset-storage.js';
import { resolveAssetsRoot } from '../paths.js';
import type {
  AdapterHealthStatus,
  AssetAdapter,
  AssetAdapterOutput,
  AssetRequest,
  OrchestratedAssetResult,
} from '../types.js';

export interface TiledLayerSummary {
  name: string;
  type: 'tilelayer' | 'objectgroup' | string;
  visible: boolean;
  collision: boolean;
  tileCount?: number;
  objectCount?: number;
}

export interface ParsedTiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayerSummary[];
  collisionTileCount: number;
  collisionObjectCount: number;
  raw: Record<string, unknown>;
}

function hasCollisionProperty(props: unknown): boolean {
  if (!Array.isArray(props)) return false;
  return props.some((p) => {
    if (!p || typeof p !== 'object') return false;
    const rec = p as Record<string, unknown>;
    return (rec.name === 'collision' || rec.name === 'collides' || rec.name === 'solid') && rec.value === true;
  });
}

export function parseTiledMapJson(rawText: string): ParsedTiledMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Invalid Tiled .tmj JSON: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Tiled .tmj root must be a JSON object');
  }
  const obj = parsed as Record<string, unknown>;
  const width = Number(obj.width);
  const height = Number(obj.height);
  const tilewidth = Number(obj.tilewidth);
  const tileheight = Number(obj.tileheight);

  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    throw new Error('Tiled .tmj missing positive width/height');
  }
  if (!Number.isFinite(tilewidth) || tilewidth <= 0 || !Number.isFinite(tileheight) || tileheight <= 0) {
    throw new Error('Tiled .tmj missing positive tilewidth/tileheight');
  }
  if (!Array.isArray(obj.layers)) {
    throw new Error('Tiled .tmj missing layers array');
  }

  let collisionTileCount = 0;
  let collisionObjectCount = 0;
  const layers: TiledLayerSummary[] = [];

  for (const rawLayer of obj.layers) {
    if (!rawLayer || typeof rawLayer !== 'object') continue;
    const layer = rawLayer as Record<string, unknown>;
    const name = String(layer.name ?? 'unnamed');
    const type = String(layer.type ?? 'tilelayer');
    const visible = layer.visible !== false;
    const nameLower = name.toLowerCase();
    const collision =
      nameLower.includes('collision') ||
      nameLower.includes('solid') ||
      nameLower.includes('ground') ||
      nameLower.includes('platform') ||
      hasCollisionProperty(layer.properties);

    if (type === 'tilelayer') {
      const data = Array.isArray(layer.data) ? layer.data : [];
      const nonZero = data.filter((v) => typeof v === 'number' && v > 0).length;
      if (collision) collisionTileCount += nonZero;
      layers.push({ name, type, visible, collision, tileCount: nonZero });
    } else if (type === 'objectgroup') {
      const objects = Array.isArray(layer.objects) ? layer.objects : [];
      const flaggedObjects = objects.filter(
        (o) => o && typeof o === 'object' && hasCollisionProperty((o as Record<string, unknown>).properties),
      ).length;
      if (collision) {
        collisionObjectCount += objects.length;
      } else {
        collisionObjectCount += flaggedObjects;
      }
      layers.push({ name, type, visible, collision, objectCount: objects.length });
    } else {
      layers.push({ name, type, visible, collision });
    }
  }

  return {
    width,
    height,
    tilewidth,
    tileheight,
    layers,
    collisionTileCount,
    collisionObjectCount,
    raw: obj,
  };
}

export async function importTiledMap(input: {
  storage: AssetStorage;
  id: string;
  tmjPath?: string;
  tmjContent?: string;
  license?: string;
  attribution?: string;
}): Promise<{
  result: OrchestratedAssetResult;
  parsed: ParsedTiledMap;
}> {
  let content = input.tmjContent;
  if (!content && input.tmjPath) {
    content = await fs.readFile(input.tmjPath, 'utf8');
  }
  if (!content) {
    throw new Error('importTiledMap requires tmjPath or tmjContent');
  }

  const parsed = parseTiledMapJson(content);
  const buffer = Buffer.from(content, 'utf8');
  const stored = input.storage.storeBuffer(buffer, 'tmj');

  const entry: AssetManifestEntry = {
    id: input.id,
    name: input.id,
    type: 'tilemap',
    path: `assets/${input.id}.tmj`,
    storageKey: stored.storageKey,
    sha256: stored.sha256,
    format: 'tmj',
    width: parsed.width * parsed.tilewidth,
    height: parsed.height * parsed.tileheight,
    status: 'ready',
    provider: 'tiled',
    modelId: 'tiled-tmj',
    source: 'imported-user',
    licence: input.license ?? 'project-owned',
    attribution: input.attribution ?? 'Tiled Map Editor (.tmj)',
    commercialSafe: 'yes',
  };

  return {
    parsed,
    result: {
      entry,
      sizeBytes: stored.sizeBytes,
      deduplicated: stored.deduplicated,
      metadata: {
        mapWidth: parsed.width,
        mapHeight: parsed.height,
        tileWidth: parsed.tilewidth,
        tileHeight: parsed.tileheight,
        layers: parsed.layers,
        collisionTileCount: parsed.collisionTileCount,
        collisionObjectCount: parsed.collisionObjectCount,
      },
      warnings: [],
    },
  };
}

export class TiledCatalogAdapter implements AssetAdapter {
  readonly id = 'tiled' as const;
  readonly gpuRequired = false;
  private readonly mapsDir: string;

  constructor(options: { dataDir?: string; mapsDir?: string } = {}) {
    const assetsRoot = resolveAssetsRoot(options.dataDir);
    this.mapsDir = path.resolve(options.mapsDir ?? path.join(assetsRoot, 'tilemaps'));
  }

  async probe(): Promise<AdapterHealthStatus> {
    const checkedAt = new Date().toISOString();
    try {
      const entries = await fs.readdir(this.mapsDir);
      const tmjFiles = entries.filter((f) => f.toLowerCase().endsWith('.tmj'));
      return {
        id: this.id,
        configured: true,
        reachable: true,
        gpuRequired: false,
        checkedAt,
        note: `Tiled maps directory ready (${tmjFiles.length} .tmj maps at ${this.mapsDir})`,
      };
    } catch {
      return {
        id: this.id,
        configured: false,
        reachable: false,
        gpuRequired: false,
        checkedAt,
        error: `Tiled maps directory not found at ${this.mapsDir}. Export .tmj maps there to auto-load.`,
      };
    }
  }

  async generateOrFetch(req: AssetRequest): Promise<AssetAdapterOutput | null> {
    if (req.type !== 'tilemap') return null;
    let entries: string[];
    try {
      entries = await fs.readdir(this.mapsDir);
    } catch {
      return null;
    }

    const tmjFiles = entries.filter((f) => f.toLowerCase().endsWith('.tmj'));
    if (tmjFiles.length === 0) return null;

    const match =
      tmjFiles.find((f) => path.basename(f, '.tmj').toLowerCase() === req.id.toLowerCase()) ??
      tmjFiles.find((f) => f.toLowerCase().includes(req.mechanic.toLowerCase())) ??
      tmjFiles[0];
    if (!match) return null;

    const fullPath = path.join(this.mapsDir, match);
    const content = await fs.readFile(fullPath, 'utf8');
    const parsed = parseTiledMapJson(content);

    return {
      buffer: Buffer.from(content, 'utf8'),
      format: 'tmj',
      provider: 'tiled',
      modelId: 'tiled-tmj',
      source: 'imported-user',
      licence: 'project-owned',
      attribution: `Tiled Map Editor (${match})`,
      commercialSafe: 'yes',
      width: parsed.width * parsed.tilewidth,
      height: parsed.height * parsed.tileheight,
      metadata: {
        fileName: match,
        layers: parsed.layers,
        collisionTileCount: parsed.collisionTileCount,
        collisionObjectCount: parsed.collisionObjectCount,
      },
    };
  }
}

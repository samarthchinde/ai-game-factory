import fs from 'node:fs/promises';
import path from 'node:path';
import type { ArtStyle, AssetFormat, MechanicType } from '@ai-game-factory/gdl';
import { resolveAssetsRoot } from '../paths.js';
import type {
  AdapterHealthStatus,
  AssetAdapter,
  AssetAdapterOutput,
  AssetRequest,
} from '../types.js';

export type KenneyAssetCategory =
  | 'sprite'
  | 'background'
  | 'tile'
  | 'character'
  | 'prop'
  | 'ui';

export interface KenneyCatalogEntry {
  id: string;
  name: string;
  category: KenneyAssetCategory;
  tags: string[];
  artStyles?: ArtStyle[];
  mechanics?: MechanicType[];
  file: string;
  packName?: string;
  sourceUrl?: string;
  format?: 'png' | 'webp' | 'svg';
  width?: number;
  height?: number;
  license?: string;
  attribution?: string;
}

export interface KenneyCatalogFile {
  version?: string;
  packName?: string;
  sourceUrl?: string;
  license?: string;
  attribution?: string;
  assets: KenneyCatalogEntry[];
}

export interface KenneySearchQuery {
  category?: KenneyAssetCategory;
  artStyle?: ArtStyle;
  mechanic?: MechanicType;
  tags?: string[];
  text?: string;
  limit?: number;
}

export interface KenneyAdapterOptions {
  dataDir?: string;
  packsDir?: string;
  catalogFileName?: string;
  preferredPackName?: string;
}

const DEFAULT_LICENSE = 'CC0-1.0';
const DEFAULT_ATTRIBUTION = 'Kenney.nl (CC0 1.0 Universal)';

function inferCategoryFromPath(relPath: string): KenneyAssetCategory {
  const lower = relPath.toLowerCase();
  if (lower.includes('background') || lower.includes('backdrop') || lower.includes('sky')) return 'background';
  if (lower.includes('tile') || lower.includes('ground') || lower.includes('platform')) return 'tile';
  if (lower.includes('character') || lower.includes('player') || lower.includes('hero') || lower.includes('enemy')) {
    return 'character';
  }
  if (lower.includes('ui') || lower.includes('button') || lower.includes('panel') || lower.includes('hud')) {
    return 'ui';
  }
  if (lower.includes('coin') || lower.includes('gem') || lower.includes('item')) return 'sprite';
  return 'prop';
}

export async function buildKenneyCatalogFromDirectory(packsDir: string): Promise<KenneyCatalogFile> {
  const resolvedRoot = path.resolve(packsDir);
  const entries: KenneyCatalogEntry[] = [];

  async function walk(dir: string): Promise<void> {
    let items;
    try {
      items = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        await walk(full);
        continue;
      }
      const ext = path.extname(item.name).toLowerCase();
      if (ext !== '.png' && ext !== '.webp' && ext !== '.svg') continue;
      const rel = path.relative(resolvedRoot, full).replace(/\\/g, '/');
      const base = path.basename(item.name, ext);
      const segments = rel.split('/');
      const packName = segments.length > 1 ? segments[0]! : 'Kenney Local Pack';
      const tags = rel
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 2);
      entries.push({
        id: base.toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
        name: base,
        category: inferCategoryFromPath(rel),
        tags: Array.from(new Set(tags)),
        packName,
        file: rel,
        format: ext.slice(1) as 'png' | 'webp' | 'svg',
        license: DEFAULT_LICENSE,
        attribution: `${packName} — ${DEFAULT_ATTRIBUTION}`,
      });
    }
  }

  await walk(resolvedRoot);
  return {
    version: '1.0',
    packName: 'Kenney Local Library',
    license: DEFAULT_LICENSE,
    attribution: DEFAULT_ATTRIBUTION,
    assets: entries,
  };
}

function resolveSafePackFile(packsDir: string, relativeFile: string): string {
  if (!relativeFile || path.isAbsolute(relativeFile)) {
    throw new Error(`Invalid Kenney asset path: ${relativeFile}`);
  }
  const normalizedRoot = path.resolve(packsDir);
  const resolved = path.resolve(normalizedRoot, relativeFile);
  if (resolved !== normalizedRoot && !resolved.startsWith(`${normalizedRoot}${path.sep}`)) {
    throw new Error(`Path traversal rejected for Kenney asset: ${relativeFile}`);
  }
  return resolved;
}

function inferFormatFromPath(filePath: string, explicit?: 'png' | 'webp' | 'svg'): AssetFormat {
  if (explicit) return explicit;
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.webp') return 'webp';
  if (ext === '.svg') return 'svg';
  return 'png';
}

function matchesCategory(reqType: AssetRequest['type'], category: KenneyAssetCategory): boolean {
  if (reqType === 'background') return category === 'background';
  if (reqType === 'ui') return category === 'ui';
  if (reqType === 'sprite' || reqType === 'spritesheet') {
    return category === 'sprite' || category === 'character' || category === 'prop' || category === 'tile';
  }
  return false;
}

function isArtStyleCompatible(entryStyles: ArtStyle[] | undefined, reqStyle: ArtStyle): boolean {
  if (!entryStyles || entryStyles.length === 0) return true;
  if (entryStyles.includes(reqStyle)) return true;
  if (reqStyle === 'fantasy' && (entryStyles.includes('cartoon') || entryStyles.includes('casual'))) {
    return true;
  }
  return false;
}

export class KenneyCatalogAdapter implements AssetAdapter {
  readonly id = 'kenney' as const;
  readonly gpuRequired = false;
  private readonly packsDir: string;
  private readonly catalogPath: string;
  private preferredPackName?: string;

  constructor(options: KenneyAdapterOptions = {}) {
    const assetsRoot = resolveAssetsRoot(options.dataDir);
    this.packsDir = path.resolve(options.packsDir ?? path.join(assetsRoot, 'packs', 'kenney'));
    this.catalogPath = path.join(this.packsDir, options.catalogFileName ?? 'catalog.json');
    this.preferredPackName = options.preferredPackName;
  }

  getPacksDir(): string {
    return this.packsDir;
  }

  private async loadCatalog(): Promise<KenneyCatalogFile | null> {
    try {
      const raw = await fs.readFile(this.catalogPath, 'utf8');
      const parsed = JSON.parse(raw) as KenneyCatalogFile;
      if (!parsed || !Array.isArray(parsed.assets)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async probe(): Promise<AdapterHealthStatus> {
    const checkedAt = new Date().toISOString();
    const catalog = await this.loadCatalog();
    if (!catalog) {
      return {
        id: this.id,
        configured: false,
        reachable: false,
        gpuRequired: false,
        checkedAt,
        error: `Kenney local catalog not found at ${this.catalogPath}. Place CC0 Kenney packs and catalog.json there to enable.`,
      };
    }

    return {
      id: this.id,
      configured: true,
      reachable: true,
      gpuRequired: false,
      checkedAt,
      note: `${catalog.packName ?? 'Kenney Local Library'} (${catalog.assets.length} assets, ${catalog.license ?? DEFAULT_LICENSE})`,
    };
  }

  async search(query: KenneySearchQuery = {}): Promise<KenneyCatalogEntry[]> {
    const catalog = await this.loadCatalog();
    if (!catalog) return [];

    const qText = (query.text ?? '').trim().toLowerCase();
    const qTags = (query.tags ?? []).map((t) => t.toLowerCase());

    const scored = catalog.assets
      .map((entry) => {
        if (query.category && entry.category !== query.category) return null;
        if (query.artStyle && entry.artStyles?.length && !entry.artStyles.includes(query.artStyle)) {
          return null;
        }
        if (query.mechanic && entry.mechanics?.length && !entry.mechanics.includes(query.mechanic)) {
          return null;
        }
        let score = 1;
        const entryTags = entry.tags.map((t) => t.toLowerCase());
        for (const tag of qTags) {
          if (entryTags.includes(tag) || entry.id.toLowerCase().includes(tag)) score += 3;
        }
        if (qText) {
          const hay = `${entry.id} ${entry.name} ${entryTags.join(' ')}`.toLowerCase();
          if (hay.includes(qText)) score += 4;
        }
        if (query.artStyle && entry.artStyles?.includes(query.artStyle)) score += 2;
        if (query.mechanic && entry.mechanics?.includes(query.mechanic)) score += 2;
        return { entry, score };
      })
      .filter((x): x is { entry: KenneyCatalogEntry; score: number } => x !== null)
      .sort((a, b) => b.score - a.score);

    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    return scored.slice(0, limit).map((x) => x.entry);
  }

  async generateOrFetch(req: AssetRequest): Promise<AssetAdapterOutput | null> {
    const catalog = await this.loadCatalog();
    if (!catalog || catalog.assets.length === 0) return null;

    const reqIdLower = req.id.toLowerCase();
    const promptWords = req.prompt
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3);
    const reqTags = new Set([
      ...(req.tags ?? []).map((t) => t.toLowerCase()),
      ...reqIdLower.split(/[^a-z0-9]+/).filter((w) => w.length >= 2),
      ...promptWords,
    ]);

    let best: { entry: KenneyCatalogEntry; score: number } | null = null;
    for (const entry of catalog.assets) {
      if (!matchesCategory(req.type, entry.category)) continue;
      if (!isArtStyleCompatible(entry.artStyles, req.artStyle)) continue;
      if (entry.mechanics?.length && !entry.mechanics.includes(req.mechanic)) continue;

      let score = 0;
      const entryIdLower = entry.id.toLowerCase();
      if (req.excludeCatalogIds?.includes(entry.id)) {
        score -= 30;
      }
      if (entryIdLower === reqIdLower) score += 20;
      if (entryIdLower.includes(reqIdLower) || reqIdLower.includes(entryIdLower)) {
        score += 8;
      }
      if (entry.artStyles?.includes(req.artStyle)) score += 3;
      if (entry.mechanics?.includes(req.mechanic)) score += 3;
      for (const tag of entry.tags) {
        if (reqTags.has(tag.toLowerCase())) score += 4;
      }
      for (const token of reqTags) {
        if (token.length >= 3 && entryIdLower.includes(token)) {
          score += 5;
        }
      }
      if (req.type === 'background' && entry.category === 'background') score += 4;
      if (reqIdLower.includes('player') && entry.category === 'character') {
        score += entry.tags.includes('enemies') ? -15 : 6;
        if (entryIdLower.includes('idle') || entryIdLower.includes('front')) score += 4;
      }
      if (reqIdLower.includes('enemy')) {
        if (
          entry.tags.includes('enemies') ||
          entryIdLower.includes('slime') ||
          entryIdLower.includes('bee') ||
          entryIdLower.includes('fly') ||
          entryIdLower.includes('bat') ||
          entryIdLower.includes('frog')
        ) {
          score += 12;
        } else if (entry.tags.includes('characters')) {
          score -= 12;
        }
      }
      if (reqIdLower.includes('collectible') || reqTags.has('crystal') || reqTags.has('gem')) {
        if (entryIdLower.startsWith('gem_') || entryIdLower.startsWith('coin_')) score += 14;
        else if (entryIdLower.includes('coin') || entryIdLower.includes('gem') || entryIdLower.includes('star')) score += 8;
      }
      if (reqIdLower.includes('hazard') && (entryIdLower.includes('spike') || entryIdLower.includes('saw') || entryIdLower.includes('danger'))) {
        score += 16;
      }
      if (reqIdLower.includes('goal') && (entryIdLower.includes('flag') || entryIdLower.includes('door') || entryIdLower.includes('exit'))) {
        score += 16;
      }
      if (reqIdLower.includes('structure') && (entryIdLower.includes('brick') || entryIdLower.includes('stone') || entryIdLower.includes('bridge'))) {
        score += 14;
      }
      if (reqIdLower.includes('platform') && entry.category === 'tile') {
        score += 6;
        if (entryIdLower.includes('terrain_grass_block') || entryIdLower.includes('terrain_grass_horizontal_middle') || entryIdLower.includes('grass_mid')) {
          score += 10;
        }
      }
      if (reqIdLower.includes('prop') && entry.category === 'prop') {
        score += 6;
        if (entryIdLower.includes('bush') || entryIdLower.includes('mushroom') || entryIdLower.includes('plant')) score += 6;
      }
      const entryPack = entry.packName ?? catalog.packName;
      if (this.preferredPackName && entryPack === this.preferredPackName) score += 6;

      if (score <= 0) continue;
      if (!best || score > best.score) {
        best = { entry, score };
      }
    }

    if (!best) return null;
    if (!this.preferredPackName) {
      this.preferredPackName = best.entry.packName ?? catalog.packName;
    }

    const safeFilePath = resolveSafePackFile(this.packsDir, best.entry.file);
    let buffer: Buffer;
    try {
      buffer = await fs.readFile(safeFilePath);
    } catch {
      return null;
    }

    const format = inferFormatFromPath(safeFilePath, best.entry.format);
    const packName = best.entry.packName ?? catalog.packName ?? 'Kenney Local Pack';
    const license = best.entry.license ?? catalog.license ?? DEFAULT_LICENSE;
    const attribution = best.entry.attribution ?? catalog.attribution ?? `${packName} — ${DEFAULT_ATTRIBUTION}`;

    return {
      buffer,
      format,
      provider: 'kenney',
      modelId: packName,
      source: 'curated-cc0',
      licence: license,
      attribution,
      commercialSafe: 'yes',
      width: best.entry.width,
      height: best.entry.height,
      metadata: {
        packName,
        sourceUrl: best.entry.sourceUrl ?? catalog.sourceUrl,
        catalogId: best.entry.id,
        category: best.entry.category,
        tags: best.entry.tags,
        file: best.entry.file,
      },
    };
  }
}

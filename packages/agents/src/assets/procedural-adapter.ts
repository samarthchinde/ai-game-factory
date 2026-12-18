import { generateProceduralSvgAssets } from '../providers/procedural-svg.js';
import type { AdapterHealthStatus, AssetAdapter, AssetAdapterOutput, AssetRequest } from './types.js';

function buildPlatformTileSvg(palette: { primary: string; accent: string; background: string }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="32" viewBox="0 0 96 32">
  <rect width="96" height="32" rx="4" fill="#1e293b"/>
  <rect x="0" y="0" width="96" height="8" rx="3" fill="${palette.primary}"/>
  <rect x="0" y="8" width="96" height="3" fill="${palette.accent}" opacity="0.65"/>
  <rect x="8" y="16" width="24" height="6" rx="2" fill="#334155"/>
  <rect x="44" y="18" width="32" height="5" rx="2" fill="#334155"/>
</svg>`;
}

function buildPropSvg(palette: { primary: string; accent: string; background: string }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <ellipse cx="24" cy="42" rx="14" ry="4" fill="#020617" opacity="0.35"/>
  <path d="M24 40 C24 28, 12 22, 10 12 C18 16, 22 22, 24 30 C26 20, 32 14, 38 10 C36 22, 28 28, 24 40 Z" fill="${palette.primary}"/>
  <circle cx="24" cy="14" r="5" fill="${palette.accent}"/>
</svg>`;
}

export class ProceduralSvgAdapter implements AssetAdapter {
  public readonly id = 'procedural' as const;
  public readonly gpuRequired = false;

  async probe(): Promise<AdapterHealthStatus> {
    return {
      id: this.id,
      configured: true,
      reachable: true,
      gpuRequired: false,
      checkedAt: new Date().toISOString(),
      note: 'Local CPU procedural SVG generator active (CC0-1.0)',
    };
  }

  async generateOrFetch(req: AssetRequest): Promise<AssetAdapterOutput | null> {
    const palette = req.palette ?? {
      primary: '#38bdf8',
      accent: '#facc15',
      background: '#0f172a',
      text: '#f8fafc',
    };
    if (req.id === 'platform') {
      const svg = buildPlatformTileSvg(palette);
      return {
        buffer: Buffer.from(svg, 'utf8'),
        format: 'svg',
        provider: 'procedural-svg',
        modelId: 'parivestra-procedural-v2',
        source: 'generated-procedural',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
        width: 96,
        height: 32,
      };
    }
    if (req.id === 'prop') {
      const svg = buildPropSvg(palette);
      return {
        buffer: Buffer.from(svg, 'utf8'),
        format: 'svg',
        provider: 'procedural-svg',
        modelId: 'parivestra-procedural-v2',
        source: 'generated-procedural',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
        width: 48,
        height: 48,
      };
    }

    const generated = generateProceduralSvgAssets({
      title: req.name,
      mechanic: req.mechanic,
      artStyle: req.artStyle,
      palette,
      icon: '🎮',
    });
    const aliasMap: Record<string, string> = {
      player: 'hero-sprite',
      collectible: 'collectible-sprite',
      enemy: 'obstacle-sprite',
      ui: 'ui-badge',
    };
    const targetId = aliasMap[req.id] ?? req.id;
    const matched = generated.find((g) => g.id === targetId) ?? generated.find((g) => g.id === req.id) ?? generated[0];
    if (!matched?.dataUri?.startsWith('data:image/svg+xml;utf8,')) {
      return null;
    }
    const svgText = decodeURIComponent(matched.dataUri.slice('data:image/svg+xml;utf8,'.length));
    return {
      buffer: Buffer.from(svgText, 'utf8'),
      format: 'svg',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      width: matched.width,
      height: matched.height,
    };
  }
}


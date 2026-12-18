import { generateProceduralSvgAssets } from '../providers/procedural-svg.js';
import type { AdapterHealthStatus, AssetAdapter, AssetAdapterOutput, AssetRequest } from './types.js';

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
    const generated = generateProceduralSvgAssets({
      title: req.name,
      mechanic: req.mechanic,
      artStyle: req.artStyle,
      palette,
      icon: '🎮',
    });
    const matched = generated.find((g) => g.id === req.id) ?? generated[0];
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


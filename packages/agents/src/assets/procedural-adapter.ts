import { generateProceduralSvgAssets } from '../providers/procedural-svg.js';
import type { AdapterHealthStatus, AssetAdapter, AssetAdapterOutput, AssetRequest } from './types.js';

function buildThemedBackdropSvg(
  palette: { primary: string; accent: string; background: string },
  prompt: string,
): string {
  const isJungle = /jungle|forest|tropical|island|nature|vine/i.test(prompt);
  if (isJungle) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="512" viewBox="0 0 768 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#064e3b"/>
      <stop offset="55%" stop-color="${palette.background}"/>
      <stop offset="100%" stop-color="#022c22"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.72" cy="0.22" r="0.35">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="768" height="512" fill="url(#sky)"/>
  <circle cx="550" cy="110" r="180" fill="url(#sun)"/>
  <path d="M0 320 Q130 230 260 300 T520 270 T768 310 L768 512 L0 512 Z" fill="#065f46" opacity="0.55"/>
  <path d="M0 370 Q180 300 360 360 T768 350 L768 512 L0 512 Z" fill="${palette.primary}" opacity="0.35"/>
  <path d="M55 0 Q70 70 48 135 M130 0 Q145 95 120 175 M670 0 Q650 85 680 155" stroke="#15803d" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.6"/>
  <ellipse cx="90" cy="460" rx="130" ry="65" fill="#14532d" opacity="0.7"/>
  <ellipse cx="660" cy="470" rx="150" ry="70" fill="#14532d" opacity="0.7"/>
</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="512" viewBox="0 0 768 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${palette.background}"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
  </defs>
  <rect width="768" height="512" fill="url(#bg)"/>
  <circle cx="540" cy="120" r="150" fill="${palette.primary}" opacity="0.22"/>
  <path d="M0 360 Q190 290 384 350 T768 330 L768 512 L0 512 Z" fill="${palette.primary}" opacity="0.25"/>
  <path d="M0 420 Q220 370 440 415 T768 400 L768 512 L0 512 Z" fill="${palette.accent}" opacity="0.14"/>
</svg>`;
}

function buildHeroSvg(palette: { primary: string; accent: string }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <ellipse cx="32" cy="58" rx="16" ry="4" fill="#020617" opacity="0.35"/>
  <rect x="20" y="42" width="9" height="14" rx="3" fill="#78350f"/>
  <rect x="35" y="42" width="9" height="14" rx="3" fill="#78350f"/>
  <rect x="18" y="24" width="28" height="22" rx="7" fill="${palette.primary}" stroke="#0f172a" stroke-width="2"/>
  <rect x="20" y="34" width="24" height="4" fill="${palette.accent}"/>
  <circle cx="32" cy="18" r="11" fill="#fde68a" stroke="#0f172a" stroke-width="2"/>
  <circle cx="28" cy="17" r="2" fill="#0f172a"/>
  <circle cx="36" cy="17" r="2" fill="#0f172a"/>
  <path d="M16 14 Q32 4 48 14 L52 16 L12 16 Z" fill="${palette.accent}" stroke="#0f172a" stroke-width="2"/>
</svg>`;
}

function buildEnemySvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <ellipse cx="32" cy="56" rx="18" ry="4" fill="#020617" opacity="0.35"/>
  <path d="M12 46 Q12 20 32 18 Q52 20 52 46 Q42 52 32 50 Q22 52 12 46 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5"/>
  <polygon points="18,22 23,11 28,20" fill="#fca5a5"/>
  <polygon points="36,20 41,11 46,22" fill="#fca5a5"/>
  <circle cx="25" cy="34" r="4" fill="#fef08a"/>
  <circle cx="39" cy="34" r="4" fill="#fef08a"/>
  <circle cx="26" cy="34" r="2" fill="#0f172a"/>
  <circle cx="38" cy="34" r="2" fill="#0f172a"/>
  <path d="M24 43 Q32 39 40 43" stroke="#7f1d1d" stroke-width="2.5" fill="none" stroke-linecap="round"/>
</svg>`;
}

function buildCoinSvg(palette: { accent: string }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="18" fill="${palette.accent}" stroke="#b45309" stroke-width="3"/>
  <circle cx="24" cy="24" r="12" fill="#fde047" stroke="#d97706" stroke-width="2"/>
  <path d="M24 15 L26.5 20.5 L32 21.5 L28 25.5 L29 31 L24 28 L19 31 L20 25.5 L16 21.5 L21.5 20.5 Z" fill="#b45309"/>
  <ellipse cx="18" cy="16" rx="4" ry="2" transform="rotate(-30 18 16)" fill="#ffffff" opacity="0.7"/>
</svg>`;
}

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
    if (req.id === 'backdrop') {
      const svg = buildThemedBackdropSvg(palette, `${req.prompt} ${req.styleBrief?.themeDirection ?? ''}`);
      return {
        buffer: Buffer.from(svg, 'utf8'),
        format: 'svg',
        provider: 'procedural-svg',
        modelId: 'parivestra-procedural-v2',
        source: 'generated-procedural',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
        width: 768,
        height: 512,
      };
    }
    if (req.id === 'player') {
      const svg = buildHeroSvg(palette);
      return {
        buffer: Buffer.from(svg, 'utf8'),
        format: 'svg',
        provider: 'procedural-svg',
        modelId: 'parivestra-procedural-v2',
        source: 'generated-procedural',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
        width: 64,
        height: 64,
      };
    }
    if (req.id === 'enemy') {
      const svg = buildEnemySvg();
      return {
        buffer: Buffer.from(svg, 'utf8'),
        format: 'svg',
        provider: 'procedural-svg',
        modelId: 'parivestra-procedural-v2',
        source: 'generated-procedural',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
        width: 64,
        height: 64,
      };
    }
    if (req.id === 'collectible') {
      const svg = buildCoinSvg(palette);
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


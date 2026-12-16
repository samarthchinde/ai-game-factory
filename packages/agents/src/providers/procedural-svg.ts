import type { ArtStyle, AssetManifestEntry, MechanicType } from '@ai-game-factory/gdl';

export interface ProceduralSvgInput {
  title: string;
  mechanic: MechanicType;
  artStyle: ArtStyle;
  palette: {
    primary: string;
    accent: string;
    background: string;
    text: string;
  };
  icon: string;
}

function toSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

function safeHex(color: string | undefined, fallback: string): string {
  if (color && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

function buildHeroSvg(artStyle: ArtStyle, primary: string, accent: string, text: string): string {
  if (artStyle === 'pixel') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <rect x="28" y="20" width="72" height="16" fill="${primary}"/>
  <rect x="20" y="36" width="88" height="48" fill="${primary}"/>
  <rect x="32" y="48" width="16" height="16" fill="${text}"/>
  <rect x="80" y="48" width="16" height="16" fill="${text}"/>
  <rect x="36" y="52" width="8" height="8" fill="#0f172a"/>
  <rect x="84" y="52" width="8" height="8" fill="#0f172a"/>
  <rect x="44" y="72" width="40" height="8" fill="${accent}"/>
  <rect x="32" y="84" width="24" height="24" fill="${accent}"/>
  <rect x="72" y="84" width="24" height="24" fill="${accent}"/>
</svg>`;
  }

  if (artStyle === 'futuristic') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="heroGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <polygon points="64,10 112,38 112,90 64,118 16,90 16,38" fill="url(#heroGrad)" stroke="${text}" stroke-width="4"/>
  <polygon points="64,26 96,46 96,82 64,102 32,82 32,46" fill="#020617" opacity="0.65"/>
  <rect x="38" y="52" width="52" height="16" rx="8" fill="${accent}"/>
  <circle cx="50" cy="60" r="4" fill="${text}"/>
  <circle cx="78" cy="60" r="4" fill="${text}"/>
</svg>`;
  }

  if (artStyle === 'fantasy') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <radialGradient id="gemGrad" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="${primary}"/>
    </radialGradient>
  </defs>
  <path d="M64 12 L106 46 L90 110 L38 110 L22 46 Z" fill="url(#gemGrad)" stroke="${text}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M64 24 L90 48 L64 96 L38 48 Z" fill="${text}" opacity="0.22"/>
  <circle cx="52" cy="44" r="6" fill="#ffffff" opacity="0.7"/>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="toonGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="${primary}"/>
    </linearGradient>
  </defs>
  <circle cx="64" cy="66" r="48" fill="url(#toonGrad)" stroke="${text}" stroke-width="5"/>
  <ellipse cx="48" cy="46" rx="14" ry="8" fill="#ffffff" opacity="0.3" transform="rotate(-25 48 46)"/>
  <circle cx="48" cy="62" r="7" fill="${text}"/>
  <circle cx="80" cy="62" r="7" fill="${text}"/>
  <circle cx="49" cy="63" r="3.5" fill="#0f172a"/>
  <circle cx="81" cy="63" r="3.5" fill="#0f172a"/>
  <path d="M46 80 Q64 94 82 80" fill="none" stroke="${text}" stroke-width="5" stroke-linecap="round"/>
</svg>`;
}

function buildCollectibleSvg(primary: string, accent: string, text: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <defs>
    <radialGradient id="starGrad" cx="35%" cy="35%" r="70%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="35%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="${primary}"/>
    </radialGradient>
  </defs>
  <polygon points="48,6 60,32 88,36 67,56 72,84 48,70 24,84 29,56 8,36 36,32" fill="url(#starGrad)" stroke="${text}" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="40" cy="34" r="5" fill="#ffffff" opacity="0.75"/>
</svg>`;
}

function buildObstacleSvg(primary: string, accent: string, text: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <polygon points="48,8 62,24 84,18 76,40 90,54 72,66 76,88 54,78 40,90 30,70 8,72 20,52 8,34 30,28" fill="#ef4444" stroke="${text}" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="48" cy="48" r="18" fill="${primary}" stroke="${accent}" stroke-width="3"/>
  <path d="M41 41 L55 55 M55 41 L41 55" stroke="${text}" stroke-width="4" stroke-linecap="round"/>
</svg>`;
}

function buildBackdropSvg(
  artStyle: ArtStyle,
  primary: string,
  accent: string,
  background: string,
): string {
  const deco =
    artStyle === 'pixel' || artStyle === 'futuristic'
      ? `<g opacity="0.18" stroke="${accent}" stroke-width="2">
  <line x1="0" y1="320" x2="720" y2="320"/><line x1="0" y1="640" x2="720" y2="640"/><line x1="0" y1="960" x2="720" y2="960"/>
  <line x1="180" y1="0" x2="180" y2="1280"/><line x1="360" y1="0" x2="360" y2="1280"/><line x1="540" y1="0" x2="540" y2="1280"/>
</g>`
      : `<path d="M0 980 Q180 900 360 980 T720 980 L720 1280 L0 1280 Z" fill="${primary}" opacity="0.22"/>
<path d="M0 1080 Q220 1010 440 1080 T720 1060 L720 1280 L0 1280 Z" fill="${accent}" opacity="0.15"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280" width="720" height="1280">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="28%" r="72%">
      <stop offset="0%" stop-color="${primary}" stop-opacity="0.45"/>
      <stop offset="55%" stop-color="${background}" stop-opacity="1"/>
      <stop offset="100%" stop-color="#020617" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="720" height="1280" fill="url(#bgGlow)"/>
  <circle cx="140" cy="210" r="6" fill="${accent}" opacity="0.6"/>
  <circle cx="580" cy="170" r="8" fill="${accent}" opacity="0.5"/>
  <circle cx="620" cy="430" r="5" fill="#ffffff" opacity="0.45"/>
  <circle cx="95" cy="540" r="7" fill="#ffffff" opacity="0.35"/>
  ${deco}
</svg>`;
}

function buildUiBadgeSvg(primary: string, accent: string, text: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 72" width="240" height="72">
  <defs>
    <linearGradient id="pillGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect x="4" y="8" width="232" height="58" rx="29" fill="#000000" opacity="0.35"/>
  <rect x="4" y="4" width="232" height="58" rx="29" fill="url(#pillGrad)" stroke="${text}" stroke-width="2.5"/>
  <rect x="16" y="10" width="208" height="14" rx="7" fill="#ffffff" opacity="0.2"/>
</svg>`;
}

export function generateProceduralSvgAssets(input: ProceduralSvgInput): AssetManifestEntry[] {
  const primary = safeHex(input.palette.primary, '#f97316');
  const accent = safeHex(input.palette.accent, '#facc15');
  const background = safeHex(input.palette.background, '#0f172a');
  const text = safeHex(input.palette.text, '#f8fafc');
  const promptBase = `${input.artStyle} ${input.mechanic} asset for ${input.title} (${input.icon})`;

  const heroFrame1 = buildHeroSvg(input.artStyle, primary, accent, text)
    .replace(/<svg[^>]*>/, '')
    .replace('</svg>', '');
  const heroSheetSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 128" width="256" height="128">
  <g transform="translate(0,0)">${heroFrame1}</g>
  <g transform="translate(128,-4) scale(1.04)">${heroFrame1}</g>
</svg>`;

  return [
    {
      id: 'backdrop',
      name: `${input.artStyle} layered backdrop`,
      type: 'background',
      path: 'assets/backdrop.svg',
      dataUri: toSvgDataUri(buildBackdropSvg(input.artStyle, primary, accent, background)),
      format: 'svg',
      width: 720,
      height: 1280,
      status: 'ready',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${promptBase} - scenic backdrop`,
    },
    {
      id: 'hero-sprite',
      name: `${input.artStyle} hero sprite`,
      type: 'sprite',
      path: 'assets/hero-sprite.svg',
      dataUri: toSvgDataUri(buildHeroSvg(input.artStyle, primary, accent, text)),
      format: 'svg',
      width: 128,
      height: 128,
      status: 'ready',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${promptBase} - transparent hero sprite`,
    },
    {
      id: 'hero-spritesheet',
      name: `${input.artStyle} hero 2-frame spritesheet`,
      type: 'spritesheet',
      path: 'assets/hero-spritesheet.svg',
      dataUri: toSvgDataUri(heroSheetSvg),
      format: 'svg',
      width: 256,
      height: 128,
      status: 'ready',
      spriteSheet: { frameWidth: 128, frameHeight: 128, frameCount: 2 },
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${promptBase} - 2-frame hero animation spritesheet`,
    },
    {
      id: 'collectible-sprite',
      name: `${input.artStyle} collectible sprite`,
      type: 'sprite',
      path: 'assets/collectible-sprite.svg',
      dataUri: toSvgDataUri(buildCollectibleSvg(primary, accent, text)),
      format: 'svg',
      width: 96,
      height: 96,
      status: 'ready',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${promptBase} - transparent collectible sprite`,
    },
    {
      id: 'obstacle-sprite',
      name: `${input.artStyle} obstacle sprite`,
      type: 'sprite',
      path: 'assets/obstacle-sprite.svg',
      dataUri: toSvgDataUri(buildObstacleSvg(primary, accent, text)),
      format: 'svg',
      width: 96,
      height: 96,
      status: 'ready',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${promptBase} - transparent obstacle sprite`,
    },
    {
      id: 'ui-badge',
      name: `${input.artStyle} UI pill & badge`,
      type: 'ui',
      path: 'assets/ui-badge.svg',
      dataUri: toSvgDataUri(buildUiBadgeSvg(primary, accent, text)),
      format: 'svg',
      width: 240,
      height: 72,
      status: 'ready',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v2',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${promptBase} - UI button badge`,
    },
  ];
}


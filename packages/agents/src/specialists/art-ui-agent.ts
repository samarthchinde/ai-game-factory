import type {
  ArtStyle,
  AssetManifestEntry,
  BackgroundStyle,
  MechanicType,
  WebSafeFontFamily,
} from '@ai-game-factory/gdl';
import { buildThemePrompt, type LLMRouter } from '@ai-game-factory/llm';
import { ComfyUIAdapter } from '../assets/adapters/comfyui-adapter.js';
import { KenneyCatalogAdapter } from '../assets/adapters/kenney-adapter.js';
import { PixeloramaCatalogAdapter } from '../assets/adapters/pixelorama-adapter.js';
import { TiledCatalogAdapter } from '../assets/adapters/tiled-adapter.js';
import { AssetOrchestrator } from '../assets/asset-orchestrator.js';
import { resolveDataDir } from '../assets/paths.js';
import type { AssetRequest, VisualStyleBrief } from '../assets/types.js';
import { generateGameAssetsWithFallback } from '../providers/flux-provider.js';

export interface ArtUIOutput {
  palette: {
    primary: string;
    accent: string;
    background: string;
    text: string;
  };
  fontFamily: WebSafeFontFamily;
  emoji: { icon: string };
  artStyle: ArtStyle;
  backgroundStyle: BackgroundStyle;
  animations: { enabled: boolean; intensity: 'subtle' | 'normal' | 'juicy' };
  assets: AssetManifestEntry[];
  attempts: number;
}

const STYLE_DEFAULTS: Record<
  ArtStyle,
  { backgroundStyle: BackgroundStyle; fontFamily: WebSafeFontFamily; primary: string; accent: string; background: string; text: string }
> = {
  cartoon: {
    backgroundStyle: 'waves',
    fontFamily: '"Trebuchet MS", sans-serif',
    primary: '#f97316',
    accent: '#facc15',
    background: '#1e1b4b',
    text: '#f8fafc',
  },
  pixel: {
    backgroundStyle: 'grid',
    fontFamily: '"Courier New", monospace',
    primary: '#22c55e',
    accent: '#eab308',
    background: '#090d16',
    text: '#ecfdf5',
  },
  minimalist: {
    backgroundStyle: 'gradient',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    primary: '#0f172a',
    accent: '#0284c7',
    background: '#f8fafc',
    text: '#0f172a',
  },
  fantasy: {
    backgroundStyle: 'particles',
    fontFamily: 'Georgia, serif',
    primary: '#9333ea',
    accent: '#f59e0b',
    background: '#1a1033',
    text: '#faf5ff',
  },
  futuristic: {
    backgroundStyle: 'starfield',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    primary: '#06b6d4',
    accent: '#a855f7',
    background: '#020617',
    text: '#e0f2fe',
  },
  casual: {
    backgroundStyle: 'gradient',
    fontFamily: 'Verdana, sans-serif',
    primary: '#ea580c',
    accent: '#0ea5e9',
    background: '#0f172a',
    text: '#f8fafc',
  },
};

export function createDefault2DAssetOrchestrator(dataDir?: string): AssetOrchestrator {
  const resolvedDataDir = resolveDataDir(dataDir);
  const orchestrator = new AssetOrchestrator({
    dataDir: resolvedDataDir,
    allowSimultaneousGpu: false,
    includeProceduralFallback: true,
  });
  orchestrator.registerAdapter(new PixeloramaCatalogAdapter({ dataDir: resolvedDataDir }));
  orchestrator.registerAdapter(new KenneyCatalogAdapter({ dataDir: resolvedDataDir }));
  orchestrator.registerAdapter(new TiledCatalogAdapter({ dataDir: resolvedDataDir }));
  orchestrator.registerAdapter(new ComfyUIAdapter());
  return orchestrator;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'game', 'create', 'make',
  '2d', 'play', 'player', 'levels', 'level', 'themed', 'style', 'containing', 'where',
]);

function extractConceptKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 14);
}

export function buildDynamicAssetRequests(input: {
  title: string;
  mechanic: MechanicType;
  artStyle: ArtStyle;
  themeDirection: string;
  prompt?: string;
  tone: string;
  palette: { primary: string; accent: string; background: string; text: string };
  styleBrief: VisualStyleBrief;
}): AssetRequest[] {
  const combinedText = `${input.title} ${input.prompt ?? ''} ${input.themeDirection}`.toLowerCase();
  const conceptTags = extractConceptKeywords(combinedText);
  const base = {
    artStyle: input.artStyle,
    mechanic: input.mechanic,
    palette: input.palette,
    styleBrief: input.styleBrief,
  };

  const backdropReq: AssetRequest = {
    id: 'backdrop',
    name: `${input.title} Backdrop`,
    type: 'background',
    prompt: `${input.themeDirection}, ${input.tone}, ${input.mechanic} game background`,
    ...base,
    width: 768,
    height: 512,
    tags: ['background', input.mechanic, input.artStyle, ...conceptTags.slice(0, 6)],
  };

  if (input.mechanic === 'platformer') {
    const requests: AssetRequest[] = [
      backdropReq,
      {
        id: 'player',
        name: `${input.title} Explorer`,
        type: 'sprite',
        prompt: `${input.themeDirection}, platformer explorer hero character`,
        ...base,
        width: 64,
        height: 64,
        tags: ['player', 'hero', 'character', 'explorer', 'idle', ...conceptTags.slice(0, 3)],
      },
      {
        id: 'platform',
        name: `${input.title} Platform Tile`,
        type: 'sprite',
        prompt: `${input.themeDirection}, ground platform tile`,
        ...base,
        width: 96,
        height: 32,
        tags: ['platform', 'tile', 'ground', ...conceptTags.filter((t) => /grass|stone|sand|dirt|snow|cave|jungle|temple/.test(t))],
      },
      {
        id: 'collectible',
        name: `${input.title} Collectible`,
        type: 'sprite',
        prompt: `${input.themeDirection}, collectible item`,
        ...base,
        width: 48,
        height: 48,
        tags: ['collectible', ...(/\b(crystal|gem|jewel|diamond)\b/.test(combinedText) ? ['gem', 'crystal'] : ['coin', 'gem'])],
      },
      {
        id: 'enemy',
        name: `${input.title} Primary Enemy`,
        type: 'sprite',
        prompt: `${input.themeDirection}, primary enemy creature`,
        ...base,
        width: 64,
        height: 64,
        tags: ['enemy', 'enemies', ...(/\bslime\b/.test(combinedText) ? ['slime'] : ['slime', 'bee'])],
      },
    ];

    if (/\b(bat|bats|fly|flying|bee|bird|drone)\b/.test(combinedText)) {
      requests.push({
        id: 'secondary_enemy',
        name: `${input.title} Flying Enemy`,
        type: 'sprite',
        prompt: `${input.themeDirection}, flying enemy bat bee`,
        ...base,
        width: 56,
        height: 56,
        tags: ['enemy', 'enemies', 'fly', 'bee', 'bat'],
      });
    }
    if (/\b(spike|spikes|trap|traps|hazard|hazards|saw|lava)\b/.test(combinedText)) {
      requests.push({
        id: 'hazard',
        name: `${input.title} Hazard`,
        type: 'sprite',
        prompt: `${input.themeDirection}, spikes trap hazard`,
        ...base,
        width: 48,
        height: 48,
        tags: ['hazard', 'spikes', 'spike', 'saw', 'danger', 'tile'],
      });
    }
    if (/\b(temple|ruin|ruins|castle|brick|bridge|structure|statue)\b/.test(combinedText)) {
      requests.push({
        id: 'structure',
        name: `${input.title} Structure`,
        type: 'sprite',
        prompt: `${input.themeDirection}, ancient temple brick structure`,
        ...base,
        width: 64,
        height: 64,
        tags: ['structure', 'brick', 'bricks', 'stone', 'prop'],
      });
    }
    requests.push({
      id: 'prop',
      name: `${input.title} Environmental Prop`,
      type: 'sprite',
      prompt: `${input.themeDirection}, environmental prop decoration`,
      ...base,
      width: 48,
      height: 48,
      tags: ['prop', 'decoration', ...conceptTags.filter((t) => /bush|tree|plant|mushroom|rock|torch|sign/.test(t))],
    });
    if (/\b(exit|goal|portal|door|flag|finish)\b/.test(combinedText)) {
      requests.push({
        id: 'goal',
        name: `${input.title} Exit Goal`,
        type: 'sprite',
        prompt: `${input.themeDirection}, level exit flag door goal`,
        ...base,
        width: 64,
        height: 64,
        tags: ['goal', 'flag', 'door', 'exit'],
      });
    }
    return requests;
  }

  if (input.mechanic === 'dodge') {
    const requests: AssetRequest[] = [
      backdropReq,
      {
        id: 'player',
        name: `${input.title} Player Craft`,
        type: 'sprite',
        prompt: `${input.themeDirection}, agile dodge player vehicle or character`,
        ...base,
        width: 64,
        height: 64,
        tags: ['player', 'hero', 'character', ...conceptTags.filter((t) => /spacecraft|ship|craft|jet|runner/.test(t))],
      },
      {
        id: 'enemy',
        name: `${input.title} Obstacle`,
        type: 'sprite',
        prompt: `${input.themeDirection}, falling obstacle hazard`,
        ...base,
        width: 64,
        height: 64,
        tags: ['obstacle', 'enemy', 'hazard', ...conceptTags.filter((t) => /asteroid|meteor|rock|laser|missile|bomb/.test(t))],
      },
      {
        id: 'collectible',
        name: `${input.title} Collectible`,
        type: 'sprite',
        prompt: `${input.themeDirection}, bonus collectible orb`,
        ...base,
        width: 48,
        height: 48,
        tags: ['collectible', 'star', 'energy', ...conceptTags.filter((t) => /energy|cell|orb|coin|crystal|star/.test(t))],
      },
    ];
    if (/\b(hazard|hazards|laser|mine|spike|shield|effect|debris)\b/.test(combinedText)) {
      requests.push({
        id: 'hazard_effect',
        name: `${input.title} Hazard Effect`,
        type: 'sprite',
        prompt: `${input.themeDirection}, hazard pulse or debris effect`,
        ...base,
        width: 48,
        height: 48,
        tags: ['hazard', 'effect', 'prop', ...conceptTags.slice(0, 4)],
      });
    }
    return requests;
  }

  if (input.mechanic === 'quiz' || input.mechanic === 'guess' || input.mechanic === 'match') {
    return [
      backdropReq,
      {
        id: 'ui_badge',
        name: `${input.title} Theme Badge`,
        type: 'ui',
        prompt: `${input.themeDirection}, ${input.mechanic} interface badge and feedback icon`,
        ...base,
        width: 128,
        height: 128,
        tags: ['ui', 'badge', 'icon', ...conceptTags.slice(0, 4)],
      },
      {
        id: 'illustration',
        name: `${input.title} Topic Illustration`,
        type: 'sprite',
        prompt: `${input.themeDirection}, ${input.mechanic} topic illustration`,
        ...base,
        width: 128,
        height: 128,
        tags: ['illustration', 'prop', ...conceptTags.slice(0, 5)],
      },
    ];
  }

  if (input.mechanic === 'race') {
    return [
      backdropReq,
      {
        id: 'player',
        name: `${input.title} Player Vehicle`,
        type: 'sprite',
        prompt: `${input.themeDirection}, racing vehicle`,
        ...base,
        width: 64,
        height: 64,
        tags: ['player', 'racer', 'vehicle', ...conceptTags.slice(0, 4)],
      },
      {
        id: 'enemy',
        name: `${input.title} Rival Vehicle`,
        type: 'sprite',
        prompt: `${input.themeDirection}, rival racing vehicle`,
        ...base,
        width: 64,
        height: 64,
        tags: ['enemy', 'rival', 'vehicle'],
      },
      {
        id: 'collectible',
        name: `${input.title} Nitro Pickup`,
        type: 'sprite',
        prompt: `${input.themeDirection}, boost pickup`,
        ...base,
        width: 48,
        height: 48,
        tags: ['collectible', 'boost', 'coin'],
      },
    ];
  }

  if (input.mechanic === 'tower-defense') {
    return [
      backdropReq,
      {
        id: 'player',
        name: `${input.title} Defense Tower`,
        type: 'sprite',
        prompt: `${input.themeDirection}, defense tower`,
        ...base,
        width: 64,
        height: 64,
        tags: ['tower', 'structure', 'prop'],
      },
      {
        id: 'enemy',
        name: `${input.title} Invader`,
        type: 'sprite',
        prompt: `${input.themeDirection}, wave invader enemy`,
        ...base,
        width: 64,
        height: 64,
        tags: ['enemy', 'enemies', ...conceptTags.slice(0, 3)],
      },
      {
        id: 'platform',
        name: `${input.title} Path Tile`,
        type: 'sprite',
        prompt: `${input.themeDirection}, defense path tile`,
        ...base,
        width: 64,
        height: 64,
        tags: ['tile', 'path', 'stone'],
      },
    ];
  }

  // stack / draw / fallback
  return [
    backdropReq,
    {
      id: 'prop',
      name: `${input.title} Theme Accent`,
      type: 'sprite',
      prompt: `${input.themeDirection}, ${input.mechanic} visual accent`,
      ...base,
      width: 64,
      height: 64,
      tags: ['prop', input.mechanic, ...conceptTags.slice(0, 4)],
    },
  ];
}

export async function runArtAndUIPolishAgent(input: {
  jobId: string;
  title: string;
  mechanic: MechanicType;
  artStyle: ArtStyle;
  themeDirection: string;
  prompt?: string;
  tone: string;
  animationEnabled: boolean;
  visualPolishEnabled: boolean;
  router: LLMRouter;
  dataDir?: string;
  assetOrchestrator?: AssetOrchestrator;
}): Promise<ArtUIOutput> {
  const stylePreset = STYLE_DEFAULTS[input.artStyle] ?? STYLE_DEFAULTS.casual;
  const themePrompt = buildThemePrompt(
    input.title,
    `${input.themeDirection} (art style: ${input.artStyle})`,
    input.tone,
  );

  const themeRes = await input.router.callJSON<{
    palette: { primary: string; accent: string; background: string; text: string };
    fontFamily: WebSafeFontFamily;
    emoji: { icon: string };
  }>({
    jobId: input.jobId,
    task: 'theme',
    system: themePrompt.system,
    user: themePrompt.user,
    maxTokens: themePrompt.maxTokens,
    validate: (v) => {
      if (!v || typeof v !== 'object') return { ok: false, issues: ['Expected object'] };
      const obj = v as Record<string, unknown>;
      if (!obj.palette || typeof obj.palette !== 'object') return { ok: false, issues: ['Missing palette'] };
      if (!obj.emoji || typeof obj.emoji !== 'object') return { ok: false, issues: ['Missing emoji'] };
      return { ok: true, data: obj as never };
    },
  });

  const palette = themeRes.data.palette;
  let assets: AssetManifestEntry[] = [];

  if (input.mechanic !== 'prototype3d') {
    try {
      const orchestrator = input.assetOrchestrator ?? createDefault2DAssetOrchestrator(input.dataDir);
      const styleBrief: VisualStyleBrief = {
        artStyle: input.artStyle,
        themeDirection: input.themeDirection,
        lighting:
          input.artStyle === 'futuristic'
            ? 'neon rim lighting with high-contrast highlights'
            : 'warm top-left key light with crisp cartoon rim highlights',
        proportions:
          input.artStyle === 'pixel'
            ? 'compact 16-bit chibi sprite proportions'
            : 'expressive readable 2D cartoon proportions with bold silhouettes',
        palette,
        seed: Math.abs(
          Array.from(input.title).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 17),
        ),
      };
      const requests = buildDynamicAssetRequests({
        title: input.title,
        mechanic: input.mechanic,
        artStyle: input.artStyle,
        themeDirection: input.themeDirection,
        prompt: input.prompt,
        tone: input.tone,
        palette,
        styleBrief,
      });

      const usedCatalogIds: string[] = [];
      for (const req of requests) {
        const resolved = await orchestrator.resolveAsset(
          { ...req, excludeCatalogIds: [...usedCatalogIds] },
          ['pixelorama', 'kenney', 'comfyui', 'procedural'],
        );
        const catalogId = resolved.metadata?.catalogId;
        if (typeof catalogId === 'string' && catalogId.length > 0) {
          usedCatalogIds.push(catalogId);
        }
        assets.push(resolved.entry);
      }

      if (input.mechanic === 'platformer') {
        try {
          const tilemapResolved = await orchestrator.resolveAsset(
            {
              id: 'level_tilemap',
              name: `${input.title} Level Tilemap`,
              type: 'tilemap',
              prompt: `${input.themeDirection} platformer level`,
              artStyle: input.artStyle,
              mechanic: input.mechanic,
              palette,
            },
            ['tiled'],
          );
          assets.push(tilemapResolved.entry);
        } catch {
          // Optional: only attached when a matching .tmj map is present
        }
      }
    } catch {
      assets = [];
    }
  }

  if (assets.length === 0) {
    const assetResult = await generateGameAssetsWithFallback({
      title: input.title,
      mechanic: input.mechanic,
      artStyle: input.artStyle,
      palette,
      icon: themeRes.data.emoji.icon || '🎮',
      visualPolishEnabled: input.visualPolishEnabled,
    });
    assets = assetResult.assets;
  }

  return {
    palette,
    fontFamily: themeRes.data.fontFamily || stylePreset.fontFamily,
    emoji: themeRes.data.emoji,
    artStyle: input.artStyle,
    backgroundStyle: input.visualPolishEnabled ? stylePreset.backgroundStyle : 'gradient',
    animations: {
      enabled: input.animationEnabled,
      intensity: input.animationEnabled ? (input.artStyle === 'minimalist' ? 'subtle' : 'juicy') : 'subtle',
    },
    assets,
    attempts: themeRes.attempts,
  };
}


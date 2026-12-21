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

export async function runArtAndUIPolishAgent(input: {
  jobId: string;
  title: string;
  mechanic: MechanicType;
  artStyle: ArtStyle;
  themeDirection: string;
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
      const requests: AssetRequest[] = [
        {
          id: 'backdrop',
          name: `${input.title} Backdrop`,
          type: 'background',
          prompt: `${input.themeDirection}, ${input.tone}, ${input.mechanic} game background`,
          artStyle: input.artStyle,
          mechanic: input.mechanic,
          palette,
          styleBrief,
          width: 768,
          height: 512,
          tags: ['background', input.mechanic, input.artStyle],
        },
        {
          id: 'player',
          name: `${input.title} Player`,
          type: 'sprite',
          prompt: `${input.themeDirection}, ${input.mechanic} hero character sprite`,
          artStyle: input.artStyle,
          mechanic: input.mechanic,
          palette,
          styleBrief,
          width: 64,
          height: 64,
          tags: ['player', 'hero', 'character', input.mechanic],
        },
        {
          id: 'platform',
          name: `${input.title} Platform Tile`,
          type: 'sprite',
          prompt: `${input.themeDirection}, ground platform tile`,
          artStyle: input.artStyle,
          mechanic: input.mechanic,
          palette,
          styleBrief,
          width: 96,
          height: 32,
          tags: ['platform', 'tile', 'ground'],
        },
        {
          id: 'collectible',
          name: `${input.title} Collectible`,
          type: 'sprite',
          prompt: `${input.themeDirection}, collectible coin gem item`,
          artStyle: input.artStyle,
          mechanic: input.mechanic,
          palette,
          styleBrief,
          width: 48,
          height: 48,
          tags: ['collectible', 'coin', 'item'],
        },
        {
          id: 'enemy',
          name: `${input.title} Enemy`,
          type: 'sprite',
          prompt: `${input.themeDirection}, enemy hazard obstacle sprite`,
          artStyle: input.artStyle,
          mechanic: input.mechanic,
          palette,
          styleBrief,
          width: 64,
          height: 64,
          tags: ['enemy', 'obstacle', 'hazard'],
        },
        {
          id: 'prop',
          name: `${input.title} Prop`,
          type: 'sprite',
          prompt: `${input.themeDirection}, environmental prop decoration`,
          artStyle: input.artStyle,
          mechanic: input.mechanic,
          palette,
          styleBrief,
          width: 48,
          height: 48,
          tags: ['prop', 'decoration'],
        },
      ];

      for (const req of requests) {
        const resolved = await orchestrator.resolveAsset(req, ['pixelorama', 'kenney', 'comfyui', 'procedural']);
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


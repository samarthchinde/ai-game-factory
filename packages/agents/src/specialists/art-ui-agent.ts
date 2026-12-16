import type {
  ArtStyle,
  AssetManifestEntry,
  BackgroundStyle,
  MechanicType,
  WebSafeFontFamily,
} from '@ai-game-factory/gdl';
import { buildThemePrompt, type LLMRouter } from '@ai-game-factory/llm';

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
  const assets: AssetManifestEntry[] = [
    {
      id: `bg-${input.artStyle}`,
      name: `${input.artStyle} layered backdrop`,
      type: 'background',
      provider: 'procedural-canvas',
      modelId: 'parivestra-procedural-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${input.artStyle} ${stylePreset.backgroundStyle} background for ${input.title}`,
    },
    {
      id: `ui-theme-${input.artStyle}`,
      name: `${input.artStyle} UI kit & buttons`,
      type: 'ui',
      provider: 'procedural-canvas',
      modelId: 'parivestra-procedural-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
    },
    {
      id: `sprite-${input.mechanic}`,
      name: `${input.mechanic} hero & collectible sprites`,
      type: 'sprite',
      provider: 'procedural-svg',
      modelId: 'parivestra-procedural-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `${input.artStyle} character and icon sprites (${themeRes.data.emoji.icon})`,
    },
  ];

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


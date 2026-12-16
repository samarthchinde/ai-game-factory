import type { ArtStyle, AssetManifestEntry, MechanicType } from '@ai-game-factory/gdl';
import { validateAssetEntry } from './asset-validator.js';
import { generateProceduralSvgAssets } from './procedural-svg.js';

export type ImageProviderKind = 'procedural' | 'flux';

export interface ImageProviderConfig {
  provider: ImageProviderKind;
  apiUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export interface ImageProviderStatus {
  provider: ImageProviderKind;
  configured: boolean;
  reachable: boolean;
  model: string;
  endpoint: string;
  hardwareNote: string;
  fallbackActive: boolean;
  error?: string;
}

export interface GenerateAssetsResult {
  assets: AssetManifestEntry[];
  providerUsed: ImageProviderKind;
  fallbackUsed: boolean;
  failedCount: number;
  warnings: string[];
}

export function readImageProviderConfig(env: NodeJS.ProcessEnv = process.env): ImageProviderConfig {
  const rawProvider = (env.IMAGE_PROVIDER ?? 'procedural').trim().toLowerCase();
  const provider: ImageProviderKind = rawProvider === 'flux' ? 'flux' : 'procedural';
  const apiUrl = (env.IMAGE_API_URL ?? '').trim().replace(/\/+$/, '');
  const apiKey = (env.IMAGE_API_KEY ?? '').trim();
  const model = (env.IMAGE_MODEL ?? 'black-forest-labs/FLUX.2-klein-4B').trim();
  const timeoutRaw = Number(env.IMAGE_TIMEOUT_MS ?? 30000);
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : 30000;

  return { provider, apiUrl, apiKey, model, timeoutMs };
}

export async function getImageProviderStatus(
  env: NodeJS.ProcessEnv = process.env,
): Promise<ImageProviderStatus> {
  const cfg = readImageProviderConfig(env);
  const hardwareNote =
    'FLUX.2-klein-4B (Apache 2.0) needs quantization + CPU offload on 6 GB VRAM (RTX 3050); procedural SVG fallback is active whenever FLUX is offline.';

  if (cfg.provider !== 'flux') {
    return {
      provider: 'procedural',
      configured: true,
      reachable: true,
      model: 'parivestra-procedural-v2',
      endpoint: 'local://procedural-svg',
      hardwareNote,
      fallbackActive: false,
    };
  }

  if (!cfg.apiUrl) {
    return {
      provider: 'flux',
      configured: false,
      reachable: false,
      model: cfg.model,
      endpoint: '(unset)',
      hardwareNote,
      fallbackActive: true,
      error: 'IMAGE_PROVIDER=flux but IMAGE_API_URL is not set. Falling back to procedural SVG.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const headers: Record<string, string> = {};
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    const res = await fetch(`${cfg.apiUrl}/models`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        provider: 'flux',
        configured: true,
        reachable: false,
        model: cfg.model,
        endpoint: cfg.apiUrl,
        hardwareNote,
        fallbackActive: true,
        error: `FLUX endpoint returned HTTP ${res.status}; procedural SVG fallback active.`,
      };
    }
    return {
      provider: 'flux',
      configured: true,
      reachable: true,
      model: cfg.model,
      endpoint: cfg.apiUrl,
      hardwareNote,
      fallbackActive: false,
    };
  } catch (err) {
    return {
      provider: 'flux',
      configured: true,
      reachable: false,
      model: cfg.model,
      endpoint: cfg.apiUrl,
      hardwareNote,
      fallbackActive: true,
      error: err instanceof Error ? err.message : 'Unable to reach FLUX endpoint',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function tryGenerateFluxImage(
  cfg: ImageProviderConfig,
  prompt: string,
  size: '512x512' | '768x1024',
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

    const res = await fetch(`${cfg.apiUrl}/images/generations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        prompt,
        size,
        response_format: 'b64_json',
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const first = json.data?.[0];
    if (first?.b64_json) {
      return `data:image/png;base64,${first.b64_json}`;
    }
    if (first?.url && first.url.startsWith('data:image/')) {
      return first.url;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateGameAssetsWithFallback(
  input: {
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
    visualPolishEnabled: boolean;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<GenerateAssetsResult> {
  const procedural = generateProceduralSvgAssets({
    title: input.title,
    mechanic: input.mechanic,
    artStyle: input.artStyle,
    palette: input.palette,
    icon: input.icon,
  });

  const cfg = readImageProviderConfig(env);
  if (cfg.provider !== 'flux' || !input.visualPolishEnabled) {
    return {
      assets: procedural,
      providerUsed: 'procedural',
      fallbackUsed: false,
      failedCount: 0,
      warnings: [],
    };
  }

  if (!cfg.apiUrl) {
    return {
      assets: procedural.map((a) => ({ ...a, status: 'fallback' as const })),
      providerUsed: 'procedural',
      fallbackUsed: true,
      failedCount: procedural.length,
      warnings: ['FLUX requested (IMAGE_PROVIDER=flux) without IMAGE_API_URL; used procedural SVG fallback.'],
    };
  }

  const slotPrompts: Record<string, { size: '512x512' | '768x1024'; prompt: string; w: number; h: number }> = {
    backdrop: {
      size: '768x1024',
      w: 768,
      h: 1024,
      prompt: `${input.artStyle} 2D game background illustration for "${input.title}", rich atmospheric lighting, no text, palette ${input.palette.primary} and ${input.palette.accent}`,
    },
    'hero-sprite': {
      size: '512x512',
      w: 512,
      h: 512,
      prompt: `${input.artStyle} 2D game hero character sprite for "${input.title}" (${input.mechanic}), centered, isolated on solid clean background, palette ${input.palette.primary} and ${input.palette.accent}`,
    },
    'collectible-sprite': {
      size: '512x512',
      w: 512,
      h: 512,
      prompt: `${input.artStyle} 2D game collectible item icon for "${input.title}", glowing gem or token, centered, isolated, palette ${input.palette.accent}`,
    },
    'obstacle-sprite': {
      size: '512x512',
      w: 512,
      h: 512,
      prompt: `${input.artStyle} 2D game hazard obstacle sprite for "${input.title}", distinct silhouette, centered, isolated`,
    },
    'ui-badge': {
      size: '512x512',
      w: 512,
      h: 512,
      prompt: `${input.artStyle} 2D game ornamental UI crest badge for "${input.title}", centered, no text`,
    },
  };

  const warnings: string[] = [];
  let fluxSucceeded = 0;
  let failedCount = 0;
  const merged: AssetManifestEntry[] = [];

  for (const asset of procedural) {
    const slot = slotPrompts[asset.id];
    if (!slot) {
      merged.push(asset);
      continue;
    }

    const imgUri = await tryGenerateFluxImage(cfg, slot.prompt, slot.size);
    if (!imgUri) {
      failedCount++;
      warnings.push(`FLUX generation failed for ${asset.id}; using procedural SVG fallback.`);
      merged.push({ ...asset, status: 'fallback' });
      continue;
    }

    const candidate: AssetManifestEntry = {
      ...asset,
      path: `assets/${asset.id}.png`,
      dataUri: imgUri,
      format: 'png',
      width: slot.w,
      height: slot.h,
      status: 'ready',
      provider: 'flux-klein-4b',
      modelId: cfg.model,
      source: 'generated-ai',
      licence: 'Apache-2.0',
      commercialSafe: 'unknown',
      prompt: slot.prompt,
    };

    const valid = validateAssetEntry(candidate);
    if (!valid.ok) {
      failedCount++;
      warnings.push(`FLUX asset ${asset.id} failed validation (${valid.issues.join('; ')}); using procedural SVG fallback.`);
      merged.push({ ...asset, status: 'fallback' });
      continue;
    }

    fluxSucceeded++;
    merged.push(candidate);
  }

  return {
    assets: merged,
    providerUsed: fluxSucceeded > 0 ? 'flux' : 'procedural',
    fallbackUsed: failedCount > 0,
    failedCount,
    warnings,
  };
}


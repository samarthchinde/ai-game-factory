import { describe, expect, it } from 'vitest';
import { validateAssetBatch, validateAssetEntry } from './asset-validator.js';
import {
  generateGameAssetsWithFallback,
  getImageProviderStatus,
} from './flux-provider.js';
import { generateProceduralSvgAssets } from './procedural-svg.js';

describe('V2 asset providers', () => {
  it('generates 6 transparent procedural SVG assets including spritesheet with CC0 commercial rights', () => {
    const assets = generateProceduralSvgAssets({
      title: 'Space Dash',
      mechanic: 'dodge',
      artStyle: 'futuristic',
      palette: {
        primary: '#06b6d4',
        accent: '#a855f7',
        background: '#020617',
        text: '#e0f2fe',
      },
      icon: '🚀',
    });

    expect(assets).toHaveLength(6);
    expect(assets.map((a) => a.id)).toEqual([
      'backdrop',
      'hero-sprite',
      'hero-spritesheet',
      'collectible-sprite',
      'obstacle-sprite',
      'ui-badge',
    ]);
    for (const a of assets) {
      expect(a.dataUri?.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      expect(a.licence).toBe('CC0-1.0');
      expect(a.commercialSafe).toBe('yes');
    }
    expect(validateAssetBatch(assets).ok).toBe(true);
  });

  it('catches broken spritesheet config and invalid image dataUri in asset validator', () => {
    const res = validateAssetEntry({
      id: 'bad-sheet',
      name: 'Broken Sheet',
      type: 'spritesheet',
      dataUri: 'data:image/png;base64,AAAA',
      provider: 'test',
      modelId: 'test',
      source: 'test',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
    });
    expect(res.ok).toBe(false);
    expect(res.issues.length).toBeGreaterThanOrEqual(2);
  });

  it('falls back to procedural SVG when FLUX is requested without IMAGE_API_URL', async () => {
    const res = await generateGameAssetsWithFallback(
      {
        title: 'Star Match',
        mechanic: 'match',
        artStyle: 'cartoon',
        palette: {
          primary: '#f97316',
          accent: '#facc15',
          background: '#1e1b4b',
          text: '#f8fafc',
        },
        icon: '⭐',
        visualPolishEnabled: true,
      },
      { IMAGE_PROVIDER: 'flux' } as NodeJS.ProcessEnv,
    );

    expect(res.providerUsed).toBe('procedural');
    expect(res.fallbackUsed).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.assets).toHaveLength(6);
  });

  it('reports image provider status accurately for procedural and unconfigured flux', async () => {
    const procStatus = await getImageProviderStatus({} as NodeJS.ProcessEnv);
    expect(procStatus.provider).toBe('procedural');
    expect(procStatus.reachable).toBe(true);
    expect(procStatus.fallbackActive).toBe(false);

    const fluxStatus = await getImageProviderStatus({
      IMAGE_PROVIDER: 'flux',
    } as NodeJS.ProcessEnv);
    expect(fluxStatus.provider).toBe('flux');
    expect(fluxStatus.reachable).toBe(false);
    expect(fluxStatus.fallbackActive).toBe(true);
    expect(fluxStatus.error).toContain('IMAGE_API_URL');
  });
});


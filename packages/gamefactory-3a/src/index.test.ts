import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getTemplateById, type Prototype3DSpec } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import { GameFactory3AAdapter, validateGlbFile } from './index.js';

describe('@ai-game-factory/gamefactory-3a', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('probes local Python & GameFactory-3A capabilities honestly', async () => {
    const adapter = new GameFactory3AAdapter();
    const caps = await adapter.probeCapabilities();
    expect(caps.ok).toBe(true);
    expect(caps.vendorPresent).toBe(true);
    expect(caps.codeAssetReady).toBe(true);
    expect(caps.capabilities.find((c) => c.id === '3d_object_code_glb')?.status).toBe('available_locally');
  });

  it('generates and validates real GLB meshes via GameFactory-3A code_asset', async () => {
    const tpl = getTemplateById('prototype3d')!;
    const spec = structuredClone(tpl.spec) as Prototype3DSpec;
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-3a-'));
    tempDirs.push(outDir);

    const adapter = new GameFactory3AAdapter();
    const res = await adapter.generate3DAssets({
      spec,
      prompt: 'Create a 3D fantasy exploration game with a third-person character, forest environment, and collectible crystals',
      outDir,
    });

    expect(res.ok).toBe(true);
    expect(res.themeBiome).toBe('fantasy_forest');
    expect(res.assets).toHaveLength(4);
    for (const asset of res.assets) {
      expect(asset.ok).toBe(true);
      expect(asset.glbPath).toBeTruthy();
      expect(asset.triangles).toBeGreaterThan(0);
      expect(validateGlbFile(asset.glbPath!, outDir).ok).toBe(true);
    }
    expect(res.manifestEntries).toHaveLength(4);
  }, 20_000);
});


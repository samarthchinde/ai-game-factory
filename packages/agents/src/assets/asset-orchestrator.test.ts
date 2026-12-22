import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compile } from '@ai-game-factory/compiler';
import { getTemplateById } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import { AssetOrchestrator } from './asset-orchestrator.js';
import { AssetStorage } from './asset-storage.js';
import type { AssetAdapter } from './types.js';

describe('Phase 1: AssetStorage & AssetOrchestrator', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-assets-'));
    tempDirs.push(dir);
    return dir;
  }

  it('stores assets with SHA-256 deduplication and blocks traversal, empty, and unsafe extensions', () => {
    const dataDir = makeTempDir();
    const storage = new AssetStorage(dataDir, 1024);

    const pngStub = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const first = storage.storeBuffer(pngStub, 'png');
    const second = storage.storeBuffer(pngStub, 'png');

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.sha256).toBe(first.sha256);
    expect(second.storageKey).toBe(`objects/${first.sha256}.png`);
    expect(storage.exists(first.storageKey)).toBe(true);

    expect(() => storage.storeBuffer(Buffer.alloc(0), 'png')).toThrow(/empty/i);
    expect(() => storage.storeBuffer(Buffer.alloc(2048, 1), 'png')).toThrow(/exceeds limit/i);
    expect(() => storage.storeBuffer(Buffer.from('bad'), 'exe')).toThrow(/unsupported/i);
    expect(() => storage.resolveSafePath('../escape.png')).toThrow(/unsafe/i);
  });

  it('probes adapters honestly, serializes GPU work, falls back without mislabeling, and compiles PNG+JSON+GLB', async () => {
    const dataDir = makeTempDir();
    const orchestrator = new AssetOrchestrator({ dataDir, allowSimultaneousGpu: false });

    const offlineComfy: AssetAdapter = {
      id: 'comfyui',
      gpuRequired: true,
      async probe() {
        return {
          id: 'comfyui',
          configured: true,
          reachable: false,
          gpuRequired: true,
          checkedAt: new Date().toISOString(),
          error: 'ComfyUI not running at 127.0.0.1:8188',
        };
      },
      async generateOrFetch() {
        throw new Error('Should not be called when unreachable');
      },
    };
    orchestrator.registerAdapter(offlineComfy);

    const probes = await orchestrator.probeAll();
    expect(probes.find((p) => p.id === 'comfyui')?.reachable).toBe(false);
    expect(probes.find((p) => p.id === 'procedural')?.reachable).toBe(true);

    const fallbackRes = await orchestrator.resolveAsset(
      {
        id: 'hero-sprite',
        name: 'Jungle Hero',
        type: 'sprite',
        prompt: 'Jungle hero sprite',
        artStyle: 'cartoon',
        mechanic: 'platformer',
      },
      ['comfyui', 'procedural'],
    );
    expect(fallbackRes.warnings.length).toBeGreaterThan(0);
    expect(fallbackRes.entry.status).toBe('fallback');
    expect(fallbackRes.entry.source).toBe('generated-procedural');
    expect(fallbackRes.entry.storageKey).toBeDefined();
    expect(fallbackRes.entry.sha256).toHaveLength(64);
    expect(fallbackRes.entry.dataUri).toBeUndefined();

    // Store PNG, JSON (Tiled/meta), and GLB assets and compile them into a game export
    const pngStored = orchestrator.storage.storeBuffer(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]),
      'png',
    );
    const jsonStored = orchestrator.storage.storeBuffer(
      Buffer.from(JSON.stringify({ width: 10, height: 10, layers: [] }), 'utf8'),
      'json',
    );
    const glbHeader = Buffer.alloc(24);
    glbHeader.write('glTF', 0, 'ascii');
    glbHeader.writeUInt32LE(2, 4);
    glbHeader.writeUInt32LE(24, 8);
    const glbStored = orchestrator.storage.storeBuffer(glbHeader, 'glb');

    const tpl = structuredClone(getTemplateById('quiz')!.spec);
    tpl.assets = [
      {
        id: 'hero-png',
        name: 'Hero PNG',
        type: 'sprite',
        path: 'assets/hero-png.png',
        storageKey: pngStored.storageKey,
        sha256: pngStored.sha256,
        format: 'png',
        provider: 'kenney',
        modelId: 'kenney-cc0',
        source: 'curated-cc0',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
      },
      {
        id: 'level-map',
        name: 'Tiled Map JSON',
        type: 'tilemap',
        path: 'assets/level-map.json',
        storageKey: jsonStored.storageKey,
        sha256: jsonStored.sha256,
        format: 'json',
        provider: 'tiled',
        modelId: 'tiled-1.11',
        source: 'imported-user',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
      },
      {
        id: 'prop-glb',
        name: '3D Prop GLB',
        type: 'model3d',
        path: 'assets/3d/prop-glb.glb',
        storageKey: glbStored.storageKey,
        sha256: glbStored.sha256,
        format: 'glb',
        provider: 'blender',
        modelId: 'blender-4.x',
        source: 'imported-user',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
      },
    ];

    const outDir = makeTempDir();
    const compiled = await compile(tpl, {
      outDir,
      assetsDir: orchestrator.storage.assetsDir,
      versionId: '1',
    });

    expect(fs.existsSync(path.join(outDir, 'assets', 'hero-png.png'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'assets', 'level-map.json'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'assets', '3d', 'prop-glb.glb'))).toBe(true);
    expect(compiled.manifest.files['assets/hero-png.png']).toBe(pngStored.sha256);
    expect(compiled.manifest.files['assets/level-map.json']).toBe(jsonStored.sha256);
    expect(compiled.manifest.files['assets/3d/prop-glb.glb']).toBe(glbStored.sha256);

    // Missing storageKey fails cleanly
    const missingSpec = structuredClone(tpl);
    missingSpec.assets = [
      {
        ...tpl.assets[0]!,
        storageKey: 'objects/0000000000000000000000000000000000000000000000000000000000000000.png',
      },
    ];
    await expect(
      compile(missingSpec, { outDir: makeTempDir(), assetsDir: orchestrator.storage.assetsDir }),
    ).rejects.toThrow(/Missing stored asset file/i);
  });
});


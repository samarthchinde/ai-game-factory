import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { compile } from '@ai-game-factory/compiler';
import type { GdlSpec } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildComfy2DWorkflowPrompt,
  ComfyUIAdapter,
} from './adapters/comfyui-adapter.js';
import {
  buildKenneyCatalogFromDirectory,
  KenneyCatalogAdapter,
} from './adapters/kenney-adapter.js';
import {
  importPixeloramaSpritesheet,
  parsePixeloramaMetadata,
} from './adapters/pixelorama-adapter.js';
import { importTiledMap, parseTiledMapJson } from './adapters/tiled-adapter.js';
import { AssetOrchestrator } from './asset-orchestrator.js';
import { AssetStorage } from './asset-storage.js';
import { findRepoRoot, resolveAssetsRoot, resolveDataDir } from './paths.js';
import { ProceduralSvgAdapter } from './procedural-adapter.js';
import { buildDynamicAssetRequests } from '../specialists/art-ui-agent.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('Phase 2 2D Asset Integration', () => {
  it('discovers and fetches Kenney local catalog assets with CC0 licence and handles missing packs', async () => {
    const missingDir = path.join(await makeTempDir('kenney-missing-'), 'nope');
    const missingAdapter = new KenneyCatalogAdapter({ packsDir: missingDir });
    const missingProbe = await missingAdapter.probe();
    expect(missingProbe.reachable).toBe(false);
    expect(missingProbe.configured).toBe(false);

    const packsDir = await makeTempDir('kenney-pack-');
    await fs.mkdir(path.join(packsDir, 'sprites'), { recursive: true });
    await fs.writeFile(path.join(packsDir, 'sprites', 'hero.png'), TINY_PNG);
    await fs.writeFile(
      path.join(packsDir, 'catalog.json'),
      JSON.stringify({
        packName: 'Kenney Platformer Pack',
        license: 'CC0-1.0',
        attribution: 'Kenney.nl',
        assets: [
          {
            id: 'player',
            name: 'Jungle Hero',
            category: 'character',
            tags: ['player', 'hero', 'platformer'],
            artStyles: ['cartoon', 'pixel'],
            mechanics: ['platformer'],
            file: 'sprites/hero.png',
            width: 32,
            height: 32,
          },
        ],
      }),
    );

    const adapter = new KenneyCatalogAdapter({ packsDir });
    const probe = await adapter.probe();
    expect(probe.reachable).toBe(true);

    const searchResults = await adapter.search({ category: 'character', artStyle: 'cartoon' });
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0]?.id).toBe('player');

    const dataDir = await makeTempDir('kenney-data-');
    const orchestrator = new AssetOrchestrator({ dataDir });
    orchestrator.registerAdapter(adapter);

    const resolved = await orchestrator.resolveAsset(
      {
        id: 'player',
        name: 'Player',
        type: 'sprite',
        prompt: 'jungle platformer hero',
        artStyle: 'cartoon',
        mechanic: 'platformer',
      },
      ['kenney'],
    );
    expect(resolved.entry.source).toBe('curated-cc0');
    expect(resolved.entry.licence).toBe('CC0-1.0');
    expect(resolved.entry.attribution).toBe('Kenney.nl');
    expect(resolved.entry.storageKey).toBeTruthy();
  });

  it('reports ComfyUI unavailable honestly when offline', async () => {
    const adapter = new ComfyUIAdapter({ baseUrl: 'http://127.0.0.1:59999', useWebSocket: false });
    const probe = await adapter.probe();
    expect(probe.reachable).toBe(false);
    expect(probe.error).toContain('not reachable');
    const out = await adapter.generateOrFetch({
      id: 'backdrop',
      name: 'Backdrop',
      type: 'background',
      prompt: 'neon city',
      artStyle: 'futuristic',
      mechanic: 'dodge',
    });
    expect(out).toBeNull();
  });

  it('handles ComfyUI available state, generation success, failure, and GPU serialization', async () => {
    let failNextPrompt = false;
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/system_stats') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            system: { comfyui_version: '0.3.0' },
            devices: [{ name: 'RTX 3050', type: 'cuda', vram_total: 6442450944, vram_free: 4294967296 }],
          }),
        );
        return;
      }
      if (url.pathname === '/object_info/CheckpointLoaderSimple') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            CheckpointLoaderSimple: {
              input: { required: { ckpt_name: [['sd_turbo_test.safetensors']] } },
            },
          }),
        );
        return;
      }
      if (url.pathname === '/prompt' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ prompt_id: failNextPrompt ? 'prompt-fail' : 'prompt-ok' }));
        return;
      }
      if (url.pathname === '/history/prompt-ok') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            'prompt-ok': {
              status: { completed: true, status_str: 'success' },
              outputs: {
                '9': { images: [{ filename: 'gen.png', subfolder: '', type: 'output' }] },
              },
            },
          }),
        );
        return;
      }
      if (url.pathname === '/history/prompt-fail') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            'prompt-fail': {
              status: { completed: true, status_str: 'error' },
              outputs: {},
            },
          }),
        );
        return;
      }
      if (url.pathname === '/view') {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(TINY_PNG);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const comfy = new ComfyUIAdapter({ baseUrl, pollIntervalMs: 10, useWebSocket: false });
      const probe = await comfy.probe();
      expect(probe.error).toBeUndefined();
      expect(probe.reachable).toBe(true);
      expect(probe.note).toContain('1 checkpoints');

      const dataDir = await makeTempDir('comfy-data-');
      const orchestrator = new AssetOrchestrator({ dataDir, allowSimultaneousGpu: false });
      const scheduler = orchestrator.gpuScheduler;
      orchestrator.registerAdapter(comfy);

      // Verify GPU scheduler serializes concurrent GPU jobs
      let activeGpu = 0;
      let maxActiveGpu = 0;
      const trackGpu = scheduler.run(async () => {
        activeGpu += 1;
        maxActiveGpu = Math.max(maxActiveGpu, activeGpu);
        await new Promise((r) => setTimeout(r, 30));
        activeGpu -= 1;
        return 'ok';
      });
      const genPromise = orchestrator.resolveAsset(
        {
          id: 'backdrop',
          name: 'Backdrop',
          type: 'background',
          prompt: 'jungle temple',
          artStyle: 'cartoon',
          mechanic: 'platformer',
          width: 512,
          height: 512,
        },
        ['comfyui', 'procedural'],
      );
      const [, resolved] = await Promise.all([trackGpu, genPromise]);
      expect(maxActiveGpu).toBe(1);
      expect(resolved.entry.source).toBe('generated-ai');
      expect(resolved.entry.provider).toBe('comfyui');
      expect(resolved.entry.modelId).toBe('sd_turbo_test.safetensors');

      // Failure falls back cleanly to procedural without crashing
      failNextPrompt = true;
      const fallbackResolved = await orchestrator.resolveAsset(
        {
          id: 'player',
          name: 'Player',
          type: 'sprite',
          prompt: 'hero',
          artStyle: 'cartoon',
          mechanic: 'platformer',
        },
        ['comfyui', 'procedural'],
      );
      expect(fallbackResolved.entry.source).toBe('generated-procedural');
      expect(fallbackResolved.warnings.length).toBeGreaterThan(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('imports Tiled .tmj maps and Pixelorama spritesheets and compiles them into game export', async () => {
    const dataDir = await makeTempDir('tiled-pixel-data-');
    const storage = new AssetStorage(dataDir);

    const tmjContent = JSON.stringify({
      width: 10,
      height: 6,
      tilewidth: 32,
      tileheight: 32,
      layers: [
        {
          name: 'GroundCollision',
          type: 'tilelayer',
          visible: true,
          data: [0, 0, 1, 1, 1, 1, 0, 0, 1, 1],
          properties: [{ name: 'collision', type: 'bool', value: true }],
        },
        {
          name: 'Spawns',
          type: 'objectgroup',
          visible: true,
          objects: [{ id: 1, name: 'player_spawn', x: 64, y: 128 }],
        },
      ],
    });
    const parsedMap = parseTiledMapJson(tmjContent);
    expect(parsedMap.collisionTileCount).toBe(6);
    expect(parsedMap.layers).toHaveLength(2);

    const importedMap = await importTiledMap({
      storage,
      id: 'level_tilemap',
      tmjContent,
    });
    expect(importedMap.result.entry.format).toBe('tmj');
    expect(importedMap.result.entry.type).toBe('tilemap');

    const pixelMeta = JSON.stringify({
      frames: [
        { frame: { x: 0, y: 0, w: 32, h: 32 }, duration: 100 },
        { frame: { x: 32, y: 0, w: 32, h: 32 }, duration: 100 },
        { frame: { x: 64, y: 0, w: 32, h: 32 }, duration: 80 },
      ],
      meta: {
        frameTags: [
          { name: 'idle', from: 0, to: 1, direction: 'forward' },
          { name: 'run', from: 1, to: 2, direction: 'forward' },
        ],
      },
    });
    const parsedSheet = parsePixeloramaMetadata(pixelMeta);
    expect(parsedSheet.frameWidth).toBe(32);
    expect(parsedSheet.animations.idle?.frameRate).toBe(10);
    expect(parsedSheet.animations.run?.start).toBe(1);

    const importedSheet = await importPixeloramaSpritesheet({
      storage,
      id: 'player',
      pngBuffer: TINY_PNG,
      metadataJson: pixelMeta,
    });
    expect(importedSheet.result.entry.type).toBe('spritesheet');
    expect(importedSheet.result.entry.spriteSheet?.animations?.run?.end).toBe(2);

    // Verify compiler copies both storageKey-backed assets into build outDir
    const spec: GdlSpec = {
      gdlVersion: '1.0',
      identity: {
        id: 'phase2-export-test',
        title: { en: 'Phase 2 Export Test' },
        description: { en: 'Tests compiler export with Tiled + Pixelorama assets' },
        locales: ['en'],
        ageRating: 'all',
      },
      mechanic: {
        type: 'platformer',
        params: {
          levels: 2,
          gravity: 920,
          jumpForce: 430,
          moveSpeed: 230,
          lives: 3,
          coinsPerLevel: 5,
          enemiesPerLevel: 2,
          spikesPerLevel: 2,
          movingPlatforms: 1,
          playerColor: '#38bdf8',
          enemyColor: '#ef4444',
          platformColor: '#334155',
        },
      },
      scoring: { pointsPerCorrect: 10, timeBonus: false, streakBonus: false },
      input: ['keyboard', 'touch'],
      theme: {
        palette: {
          primary: '#38bdf8',
          accent: '#facc15',
          background: '#0f172a',
          text: '#f8fafc',
        },
        fontFamily: 'system-ui, sans-serif',
        emoji: { icon: '🚀' },
      },
      audio: { preset: 'arcade' },
      assets: [importedSheet.result.entry, importedMap.result.entry],
    };

    const outDir = await makeTempDir('phase2-build-');
    const compiled = await compile(spec, {
      outDir,
      assetsDir: path.join(dataDir, 'assets'),
    });
    expect(compiled.sizeBytes).toBeGreaterThan(0);

    const exportedSheet = await fs.readFile(path.join(outDir, 'assets', 'player.png'));
    expect(crypto.createHash('sha256').update(exportedSheet).digest('hex')).toBe(
      importedSheet.result.entry.sha256,
    );
    const exportedMap = await fs.readFile(path.join(outDir, 'assets', 'level_tilemap.tmj'), 'utf8');
    expect(JSON.parse(exportedMap).tilewidth).toBe(32);
  });

  it('builds role-aware ComfyUI prompts, auto-discovers Kenney directory packs, and generates distinct cohesive procedural SVG assets', async () => {
    const brief = {
      artStyle: 'cartoon' as const,
      themeDirection: 'lush tropical jungle ruins',
      lighting: 'warm top-left sunlight',
      proportions: 'expressive 2D cartoon proportions',
      palette: { primary: '#22c55e', accent: '#facc15', background: '#052e16', text: '#f8fafc' },
      seed: 4242,
    };
    const bgPrompt = buildComfy2DWorkflowPrompt({
      id: 'backdrop',
      name: 'Backdrop',
      type: 'background',
      prompt: 'jungle canopy',
      artStyle: 'cartoon',
      mechanic: 'platformer',
      styleBrief: brief,
    });
    expect(bgPrompt.role).toBe('background');
    expect(bgPrompt.width).toBe(768);
    expect(bgPrompt.seed).toBe(4242);
    expect(bgPrompt.positive).toContain('#22c55e');

    const tilePrompt = buildComfy2DWorkflowPrompt({
      id: 'platform',
      name: 'Platform',
      type: 'sprite',
      prompt: 'mossy stone',
      artStyle: 'cartoon',
      mechanic: 'platformer',
      styleBrief: brief,
    });
    expect(tilePrompt.role).toBe('tile');
    expect(tilePrompt.seed).toBe(4242);

    // Kenney directory discovery
    const kenneyRoot = await makeTempDir('kenney-auto-');
    await fs.mkdir(path.join(kenneyRoot, 'jungle-pack', 'characters'), { recursive: true });
    await fs.mkdir(path.join(kenneyRoot, 'jungle-pack', 'tiles'), { recursive: true });
    await fs.writeFile(path.join(kenneyRoot, 'jungle-pack', 'characters', 'hero.png'), TINY_PNG);
    await fs.writeFile(path.join(kenneyRoot, 'jungle-pack', 'tiles', 'ground.png'), TINY_PNG);
    const autoCat = await buildKenneyCatalogFromDirectory(kenneyRoot);
    expect(autoCat.assets).toHaveLength(2);
    expect(autoCat.assets.find((a) => a.id === 'hero')?.category).toBe('character');
    expect(autoCat.assets.find((a) => a.id === 'ground')?.category).toBe('tile');

    // Distinct procedural SVG outputs
    const proc = new ProceduralSvgAdapter();
    const outputs = await Promise.all(
      ['backdrop', 'player', 'platform', 'collectible', 'enemy', 'prop'].map((id) =>
        proc.generateOrFetch({
          id,
          name: id,
          type: id === 'backdrop' ? 'background' : 'sprite',
          prompt: 'colourful jungle platformer',
          artStyle: 'cartoon',
          mechanic: 'platformer',
          palette: brief.palette,
          styleBrief: brief,
        }),
      ),
    );
    const uniqueSvgs = new Set(outputs.map((o) => o?.buffer.toString('utf8')));
    expect(uniqueSvgs.size).toBe(6);
    expect(outputs.every((o) => o?.source === 'generated-procedural')).toBe(true);
  });

  it('resolves relative DATA_DIR to repository root, preserves absolute DATA_DIR, and handles missing catalog/files', async () => {
    const repoRoot = findRepoRoot();
    expect(repoRoot).toBeTruthy();

    // Relative DATA_DIR=./data from apps/server must resolve to <repoRoot>/data
    const serverSubdir = path.join(repoRoot!, 'apps', 'server');
    const resolvedRelative = resolveDataDir('./data', serverSubdir);
    expect(resolvedRelative).toBe(path.join(repoRoot!, 'data'));
    expect(resolveAssetsRoot('./data', serverSubdir)).toBe(path.join(repoRoot!, 'data', 'assets'));

    // Explicit absolute DATA_DIR is preserved verbatim
    const absTemp = await makeTempDir('abs-data-dir-');
    expect(resolveDataDir(absTemp, serverSubdir)).toBe(path.resolve(absTemp));

    // Repository Kenney pack discovery (433 PNGs)
    const kenneyRepo = new KenneyCatalogAdapter({ dataDir: resolvedRelative });
    const repoProbe = await kenneyRepo.probe();
    expect(repoProbe.reachable).toBe(true);
    expect(repoProbe.note).toContain('433');

    // Missing catalog returns reachable=false
    const emptyDir = await makeTempDir('kenney-empty-');
    const kenneyMissing = new KenneyCatalogAdapter({ dataDir: emptyDir });
    const missingProbe = await kenneyMissing.probe();
    expect(missingProbe.reachable).toBe(false);

    // Missing asset file returns null and orchestrator falls back to procedural
    const brokenPackDir = path.join(emptyDir, 'assets', 'packs', 'kenney');
    await fs.mkdir(brokenPackDir, { recursive: true });
    await fs.writeFile(
      path.join(brokenPackDir, 'catalog.json'),
      JSON.stringify({
        version: '1.0',
        packName: 'Broken Pack',
        license: 'CC0-1.0',
        assets: [
          {
            id: 'missing-hero',
            name: 'Missing Hero',
            category: 'character',
            tags: ['player', 'hero'],
            file: 'nonexistent/hero.png',
            format: 'png',
          },
        ],
      }),
    );
    const kenneyBrokenFile = new KenneyCatalogAdapter({ dataDir: emptyDir });
    expect((await kenneyBrokenFile.probe()).reachable).toBe(true);
    const missingFileOut = await kenneyBrokenFile.generateOrFetch({
      id: 'player',
      name: 'Player',
      type: 'sprite',
      prompt: 'hero',
      artStyle: 'cartoon',
      mechanic: 'platformer',
      tags: ['player', 'hero'],
    });
    expect(missingFileOut).toBeNull();

    const orchestrator = new AssetOrchestrator({ dataDir: emptyDir, includeProceduralFallback: true });
    orchestrator.registerAdapter(kenneyBrokenFile);
    const fallbackRes = await orchestrator.resolveAsset(
      {
        id: 'player',
        name: 'Player',
        type: 'sprite',
        prompt: 'hero',
        artStyle: 'cartoon',
        mechanic: 'platformer',
        tags: ['player', 'hero'],
      },
      ['kenney', 'procedural'],
    );
    expect(fallbackRes.entry.provider).toBe('procedural-svg');
    expect(fallbackRes.entry.status).toBe('fallback');
    expect(fallbackRes.warnings.length).toBeGreaterThan(0);
  });

  it('derives genre-aware, prompt-driven asset requests and deduplicates Kenney matches', async () => {
    const palette = {
      primary: '#059669',
      accent: '#facc15',
      background: '#0f172a',
      text: '#f8fafc',
    };
    const styleBrief = {
      artStyle: 'fantasy' as const,
      themeDirection: 'ancient jungle temple',
      lighting: 'warm key light',
      proportions: 'readable 2D proportions',
      palette,
    };

    const platReqs = buildDynamicAssetRequests({
      title: 'Lost Temple',
      mechanic: 'platformer',
      artStyle: 'fantasy',
      themeDirection: 'ancient jungle temple',
      prompt: 'An explorer fights slimes and bats, collects crystals, avoids spikes, and reaches the temple exit.',
      tone: 'adventurous',
      palette,
      styleBrief,
    });
    const platIds = platReqs.map((r) => r.id);
    expect(platIds).toContain('backdrop');
    expect(platIds).toContain('player');
    expect(platIds).toContain('platform');
    expect(platIds).toContain('collectible');
    expect(platIds).toContain('enemy');
    expect(platIds).toContain('secondary_enemy');
    expect(platIds).toContain('hazard');
    expect(platIds).toContain('structure');
    expect(platIds).toContain('goal');
    expect(platReqs.find((r) => r.id === 'collectible')?.tags).toContain('gem');

    const dodgeReqs = buildDynamicAssetRequests({
      title: 'Neon Asteroid Run',
      mechanic: 'dodge',
      artStyle: 'futuristic',
      themeDirection: 'deep space neon',
      prompt: 'A spacecraft weaves through asteroids, energy collectibles, and laser hazards.',
      tone: 'intense',
      palette,
      styleBrief: { ...styleBrief, artStyle: 'futuristic' },
    });
    const dodgeIds = dodgeReqs.map((r) => r.id);
    expect(dodgeIds).not.toContain('platform');
    expect(dodgeIds).toContain('hazard_effect');
    expect(dodgeReqs.find((r) => r.id === 'player')?.tags).toContain('spacecraft');

    const quizReqs = buildDynamicAssetRequests({
      title: 'Ocean Quiz',
      mechanic: 'quiz',
      artStyle: 'cartoon',
      themeDirection: 'underwater coral reef',
      prompt: 'Marine life trivia quiz',
      tone: 'playful',
      palette,
      styleBrief: { ...styleBrief, artStyle: 'cartoon' },
    });
    expect(quizReqs.map((r) => r.id)).toEqual(['backdrop', 'ui_badge', 'illustration']);

    // Deduplication: resolving enemy and secondary_enemy from repo Kenney pack yields distinct catalogIds
    const repoDataDir = resolveDataDir('./data');
    const kenney = new KenneyCatalogAdapter({ dataDir: repoDataDir });
    const firstEnemy = await kenney.generateOrFetch(platReqs.find((r) => r.id === 'enemy')!);
    expect(firstEnemy).not.toBeNull();
    const firstId = String(firstEnemy!.metadata?.catalogId);
    const secondEnemy = await kenney.generateOrFetch({
      ...platReqs.find((r) => r.id === 'secondary_enemy')!,
      excludeCatalogIds: [firstId],
    });
    expect(secondEnemy).not.toBeNull();
    expect(secondEnemy!.metadata?.catalogId).not.toBe(firstId);

    // Futuristic artStyle avoids cartoon/casual Kenney pack and falls back to procedural-svg
    const futuristicOut = await kenney.generateOrFetch(dodgeReqs.find((r) => r.id === 'player')!);
    expect(futuristicOut).toBeNull();
  });
});

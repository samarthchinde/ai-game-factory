import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compile } from '@ai-game-factory/compiler';
import { getTemplateById, type QuizSpec } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import { checkTextSafety, runGates } from './index.js';

describe('@ai-game-factory/qa', () => {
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
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-qa-'));
    tempDirs.push(dir);
    return dir;
  }

  it('passes a known-good build and skips browser gate cleanly when disabled or missing chromium', async () => {
    const tpl = getTemplateById('quiz')!;
    const outDir = makeTempDir();
    await compile(tpl.spec, { outDir, versionId: '1' });

    const report = await runGates(outDir, tpl.spec, { browser: false });
    expect(report.passed).toBe(true);
    expect(report.gates.find((g) => g.id === 'browser_smoke')?.status).toBe('skipped');
    // Without browser verification, publishReadiness must be needs_review (not ready)
    expect(report.publishReadiness).toBe('needs_review');
    expect(report.gameplayScore).toBeLessThanOrEqual(55);
    expect(report.metrics.sizeBytes).toBeGreaterThan(0);

    // Also verify browser gate skips cleanly if enabled without chromium installed
    const browserSkip = await runGates(outDir, tpl.spec, { browser: true });
    expect(['skipped', 'pass']).toContain(browserSkip.gates.find((g) => g.id === 'browser_smoke')?.status);
  }, 15_000);

  it('catches broken answerIndex, external URLs in index.html, manifest tampering, and unsafe content', async () => {
    const tpl = getTemplateById('quiz')!;
    const outDir = makeTempDir();
    await compile(tpl.spec, { outDir, versionId: '1' });

    // 1. Broken answerIndex
    const badSpec = structuredClone(tpl.spec) as QuizSpec;
    badSpec.content.questions[0]!.answerIndex = 9;
    const r1 = await runGates(outDir, badSpec, { browser: false });
    expect(r1.passed).toBe(false);
    expect(r1.gates.find((g) => g.id === 'spec_validation')?.status).toBe('fail');

    // 2. External URL injected into index.html (and manifest updated or caught by hash/URL check)
    const htmlPath = path.join(outDir, 'index.html');
    const origHtml = fs.readFileSync(htmlPath, 'utf8');
    fs.writeFileSync(htmlPath, `${origHtml}\n<!-- https://evil.example.com/tracker.js -->`);
    const r2 = await runGates(outDir, tpl.spec, { browser: false });
    expect(r2.passed).toBe(false);
    expect(r2.gates.find((g) => g.id === 'bundle_integrity')?.status).toBe('fail');

    // 3. Unsafe word & PII checks
    expect(checkTextSafety('A fun quiz about Indian food').ok).toBe(true);
    expect(checkTextSafety('This contains chutiya slur').ok).toBe(false);
    expect(checkTextSafety('Contact me at user@example.com').ok).toBe(false);

    const unsafeSpec = structuredClone(tpl.spec) as QuizSpec;
    unsafeSpec.content.questions[0]!.prompt = { en: 'Contact admin@example.com for answers?' };
    const r3 = await runGates(outDir, unsafeSpec, { browser: false });
    expect(r3.passed).toBe(false);
    expect(r3.gates.find((g) => g.id === 'content_safety')?.status).toBe('fail');
  });

  it('fails genre alignment when a racing title uses dodge mechanic and caps procedural 3D visualScore', async () => {
    const dodgeTpl = getTemplateById('dodge')!;
    const fakeRacing = structuredClone(dodgeTpl.spec);
    fakeRacing.identity.title = { en: 'Turbo Highway Racing' };
    const outDir = makeTempDir();
    await compile(fakeRacing, { outDir, versionId: '1' });
    const fakeReport = await runGates(outDir, fakeRacing, { browser: false });
    expect(fakeReport.passed).toBe(false);
    expect(fakeReport.gates.find((g) => g.id === 'genre_mechanic_alignment')?.status).toBe('fail');
    expect(fakeReport.gameplayScore).toBe(0);
    expect(fakeReport.publishReadiness).toBe('blocked');

    const p3d = getTemplateById('prototype3d')!;
    const p3dDir = makeTempDir();
    await compile(p3d.spec, { outDir: p3dDir, versionId: '1' });
    const p3dReport = await runGates(p3dDir, p3d.spec, { browser: false });
    expect(p3dReport.visualScore).toBeLessThanOrEqual(74);

    // Space mode with fantasy golem asset must cap visualScore <= 55
    const spaceBad = structuredClone(p3d.spec);
    if (spaceBad.mechanic.type === 'prototype3d') {
      spaceBad.mechanic.params.mode = 'space';
      spaceBad.mechanic.params.biome = 'deep_space';
    }
    spaceBad.assets = [
      {
        id: 'enemy-3d',
        name: 'shadow_golem (enemy) 3D GLB',
        type: 'sprite',
        provider: 'gamefactory-3a/code_asset',
        modelId: 'code_asset-v1',
        source: 'generated-procedural',
        licence: 'Apache-2.0',
        commercialSafe: 'yes',
      },
    ];
    const spaceDir = makeTempDir();
    await compile(spaceBad, { outDir: spaceDir, versionId: '1' });
    const spaceReport = await runGates(spaceDir, spaceBad, { browser: false });
    expect(spaceReport.visualScore).toBeLessThanOrEqual(55);
    expect(spaceReport.repairHints.some((h) => h.includes('fantasy assets'))).toBe(true);
  });

  it('passes QA gates for guess, match, dodge, stack, draw, and prototype3d starter templates with honest scores', async () => {
    for (const id of ['guess', 'match', 'dodge', 'stack', 'draw', 'prototype3d']) {
      const tpl = getTemplateById(id)!;
      const outDir = makeTempDir();
      await compile(tpl.spec, { outDir, versionId: '1' });
      const report = await runGates(outDir, tpl.spec, { browser: false });
      expect(report.passed, `Template ${id} failed QA`).toBe(true);
      expect(report.browserStatus).toBe('NOT_RUN');
      expect(report.qualityScore).toBeLessThan(80);
      expect(report.publishReadiness).toBe('needs_review');
    }
  }, 15_000);

  it('scores Fixture A (distinct Kenney PNGs) higher visually than Fixture B (repeated procedural SVGs)', async () => {
    const baseSpec: GdlSpec = {
      gdlVersion: '1.0',
      gameType: '2d',
      identity: {
        id: 'qa-fixture-platformer',
        title: { en: 'QA Fixture Platformer' },
        description: { en: 'Platformer QA scoring comparison' },
        locales: ['en'],
        ageRating: 'all',
      },
      mechanic: {
        type: 'platformer',
        params: {
          playerColor: '#38bdf8',
          enemyColor: '#ef4444',
          platformColor: '#334155',
          gravity: 900,
          jumpForce: 450,
          moveSpeed: 220,
          lives: 3,
          levels: 2,
          coinsPerLevel: 6,
          enemiesPerLevel: 2,
        },
      },
      scoring: { pointsPerCorrect: 100, timeBonus: 20, streakBonus: 25 },
      input: ['move', 'action', 'tap'],
      theme: {
        palette: { primary: '#059669', accent: '#facc15', background: '#0f172a', text: '#f8fafc' },
        fontFamily: '"Trebuchet MS", sans-serif',
        emoji: { icon: '🌿' },
        artStyle: 'cartoon',
        backgroundStyle: 'waves',
        animations: { enabled: true, intensity: 'juicy' },
      },
      audio: { preset: 'arcade', sfxVolume: 0.75, music: { enabled: true, genre: 'arcade', volume: 0.3 } },
      strings: {},
      social: { scorecard: true, shareText: { en: 'Play' } },
      monetisation: { adMoments: [] },
      distribution: { targets: ['web'] },
    };

    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const h = (ch: string) => ch.repeat(64);
    const fixtureA: GdlSpec = {
      ...baseSpec,
      assets: [
        { id: 'backdrop', name: 'Backdrop', type: 'background', format: 'png', dataUri: tinyPng, sha256: h('1'), provider: 'kenney', modelId: 'New Platformer Pack', source: 'curated-cc0', licence: 'CC0-1.0', commercialSafe: 'yes' },
        { id: 'player', name: 'Player', type: 'sprite', format: 'png', dataUri: tinyPng, sha256: h('2'), provider: 'kenney', modelId: 'New Platformer Pack', source: 'curated-cc0', licence: 'CC0-1.0', commercialSafe: 'yes' },
        { id: 'platform', name: 'Platform', type: 'sprite', format: 'png', dataUri: tinyPng, sha256: h('3'), provider: 'kenney', modelId: 'New Platformer Pack', source: 'curated-cc0', licence: 'CC0-1.0', commercialSafe: 'yes' },
        { id: 'collectible', name: 'Coin', type: 'sprite', format: 'png', dataUri: tinyPng, sha256: h('4'), provider: 'kenney', modelId: 'New Platformer Pack', source: 'curated-cc0', licence: 'CC0-1.0', commercialSafe: 'yes' },
      ],
    };

    const tinySvg = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E';
    const fixtureB: GdlSpec = {
      ...baseSpec,
      assets: [
        { id: 'player', name: 'Placeholder 1', type: 'sprite', format: 'svg', dataUri: tinySvg, sha256: h('d'), provider: 'procedural-svg', modelId: 'v1', source: 'generated-procedural', licence: 'CC0-1.0', commercialSafe: 'yes' },
        { id: 'enemy', name: 'Placeholder 2', type: 'sprite', format: 'svg', dataUri: tinySvg, sha256: h('d'), provider: 'procedural-svg', modelId: 'v1', source: 'generated-procedural', licence: 'CC0-1.0', commercialSafe: 'yes' },
      ],
    };

    const dirA = makeTempDir();
    const dirB = makeTempDir();
    const dirC = makeTempDir();
    await compile(fixtureA, { outDir: dirA, versionId: '1' });
    await compile(fixtureB, { outDir: dirB, versionId: '1' });
    await compile(fixtureA, { outDir: dirC, versionId: '1' });

    // Fixture C: good visual assets, but browser QA fails (runtime error injected in index.html + manifest updated)
    const idxC = fs.readFileSync(path.join(dirC, 'index.html'), 'utf8');
    const brokenIdx = idxC.replace('</body>', '<script>console.error("Injected runtime failure");</script></body>');
    fs.writeFileSync(path.join(dirC, 'index.html'), brokenIdx);
    const manC = JSON.parse(fs.readFileSync(path.join(dirC, 'manifest.json'), 'utf8')) as { files: Record<string, string> };
    const crypto = await import('node:crypto');
    manC.files['index.html'] = crypto.createHash('sha256').update(brokenIdx).digest('hex');
    fs.writeFileSync(path.join(dirC, 'manifest.json'), JSON.stringify(manC, null, 2));

    const repA = await runGates(dirA, fixtureA, { browser: true });
    const repB = await runGates(dirB, fixtureB, { browser: true });
    const repC = await runGates(dirC, fixtureA, { browser: true });

    // Fixture A: strong visual + functional gameplay -> high overall score & publish-ready
    expect(repA.browserStatus).toBe('PASSED');
    expect(repA.assetQualityScore).toBe(100);
    expect(repA.visualScore).toBe(100);
    expect(repA.qualityScore).toBeGreaterThanOrEqual(90);
    expect(repA.publishReadiness).toBe('ready');

    // Fixture B: weak repeated placeholders + functional gameplay -> overall score constrained & NOT publish-ready
    expect(repB.browserStatus).toBe('PASSED');
    expect(repB.gameplayScore).toBe(100);
    expect(repB.assetQualityScore).toBeLessThan(50);
    expect(repB.visualScore).toBeLessThan(70);
    expect(repB.qualityScore).toBeLessThan(75);
    expect(repB.evidence.duplicateAssetCount).toBe(1);
    expect(repB.publishReadiness).toBe('needs_review');

    // Fixture C: good visual assets + failed browser QA -> blocked & NOT publish-ready
    expect(repC.browserStatus).toBe('FAILED');
    expect(repC.passed).toBe(false);
    expect(repC.qualityScore).toBeLessThanOrEqual(49);
    expect(repC.publishReadiness).toBe('blocked');
  }, 30_000);
});

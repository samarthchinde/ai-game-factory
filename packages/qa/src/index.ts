import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_MAX_BYTES, DEFAULT_WARN_BYTES, type GameManifest } from '@ai-game-factory/compiler';
import { validateSpec, type GdlSpec } from '@ai-game-factory/gdl';
import { runBrowserSmokeGate } from './browser-gate.js';
import { checkSpecSafety } from './safety.js';

export const QA_PACKAGE_NAME = '@ai-game-factory/qa';
export { checkSpecSafety, checkTextSafety, type SafetyCheckResult } from './safety.js';
export { runBrowserSmokeGate, type BrowserGateResult } from './browser-gate.js';

export type GateStatus = 'pass' | 'fail' | 'warn' | 'skipped';

export interface QAGateResult {
  id: string;
  name: string;
  status: GateStatus;
  durationMs: number;
  details: string;
}

export type PublishReadiness = 'ready' | 'needs_review' | 'blocked';

export interface QARubric24Of30 {
  total: number;
  max: 30;
  minDimension: number;
  passed24of30: boolean;
  dimensions: {
    technical: number;
    visual: number;
    gameplay: number;
    progression: number;
    performance: number;
    platformReadiness: number;
  };
}

export type BrowserQAStatus = 'PASSED' | 'FAILED' | 'NOT_RUN';

export interface QAEvidenceSummary {
  assetCount: number;
  curatedOrRasterCount: number;
  proceduralCount: number;
  uniqueAssetHashes: number;
  duplicateAssetCount: number;
  hasBackground: boolean;
  hasSprites: boolean;
  screenshotsCount: number;
  viewportsTested: string[];
  browserStatus: BrowserQAStatus;
}

export interface QAReport {
  passed: boolean;
  qualityScore: number;
  technicalScore: number;
  visualScore: number;
  assetQualityScore: number;
  gameplayScore: number;
  responsivenessScore: number;
  progressionScore: number;
  platformReadinessScore: number;
  browserStatus: BrowserQAStatus;
  evidence: QAEvidenceSummary;
  rubric24of30: QARubric24Of30;
  publishReadiness: PublishReadiness;
  repairHints: string[];
  screenshots: string[];
  gates: QAGateResult[];
  metrics: {
    loadMs: number | null;
    fps: number | null;
    sizeBytes: number;
  };
}

export interface RunGatesOptions {
  browser?: boolean;
  screenshotsDir?: string;
  warnBytes?: number;
  maxBytes?: number;
}

function sha256File(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export async function runGates(
  buildDir: string,
  spec: unknown,
  opts: RunGatesOptions = {},
): Promise<QAReport> {
  const gates: QAGateResult[] = [];
  let sizeBytes = 0;

  // Gate 1: Spec validation
  const t1 = Date.now();
  const specValidation = validateSpec(spec);
  gates.push({
    id: 'spec_validation',
    name: 'GDL Spec Validation',
    status: specValidation.ok ? 'pass' : 'fail',
    durationMs: Date.now() - t1,
    details: specValidation.ok
      ? 'Spec passed GDL 1.0 schema and semantic checks'
      : specValidation.issues.map((i) => `${i.path}: ${i.message}`).join('; '),
  });

  // Gate 2: Semantic / build-spec consistency
  const t2 = Date.now();
  const gameJsonPath = path.join(buildDir, 'game.json');
  const manifestPath = path.join(buildDir, 'manifest.json');
  if (!fs.existsSync(gameJsonPath) || !fs.existsSync(manifestPath)) {
    gates.push({
      id: 'semantic_checks',
      name: 'Build & Spec Consistency',
      status: 'fail',
      durationMs: Date.now() - t2,
      details: 'Missing game.json or manifest.json in build directory',
    });
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as GameManifest;
    const gameSpec = JSON.parse(fs.readFileSync(gameJsonPath, 'utf8')) as GdlSpec;
    const expectedId =
      spec && typeof spec === 'object' && 'identity' in spec
        ? (spec as GdlSpec).identity?.id
        : undefined;
    const consistent = manifest.gameId === gameSpec.identity.id && (!expectedId || expectedId === manifest.gameId);
    gates.push({
      id: 'semantic_checks',
      name: 'Build & Spec Consistency',
      status: consistent ? 'pass' : 'fail',
      durationMs: Date.now() - t2,
      details: consistent
        ? `Manifest gameId "${manifest.gameId}" matches compiled game.json`
        : 'Manifest gameId does not match spec identity.id',
    });
  }

  // Gate 3: Bundle integrity
  const t3 = Date.now();
  const required = ['index.html', 'runtime.js', 'game.json', 'manifest.json'];
  const missing = required.filter((f) => !fs.existsSync(path.join(buildDir, f)));
  if (missing.length > 0) {
    gates.push({
      id: 'bundle_integrity',
      name: 'Bundle Integrity & Security',
      status: 'fail',
      durationMs: Date.now() - t3,
      details: `Missing required build files: ${missing.join(', ')}`,
    });
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as GameManifest;
    const hashMismatches: string[] = [];
    for (const [fileName, expectedHash] of Object.entries(manifest.files)) {
      const target = path.join(buildDir, fileName);
      if (!fs.existsSync(target)) {
        hashMismatches.push(`${fileName} (missing)`);
      } else if (sha256File(target) !== expectedHash) {
        hashMismatches.push(`${fileName} (hash mismatch)`);
      }
    }

    for (const fileName of fs.readdirSync(buildDir)) {
      const full = path.join(buildDir, fileName);
      if (fs.statSync(full).isFile()) {
        sizeBytes += fs.statSync(full).size;
      }
    }

    const html = fs.readFileSync(path.join(buildDir, 'index.html'), 'utf8');
    const hasExternalUrl = /https?:\/\//i.test(html);
    const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;
    const warnBytes = opts.warnBytes ?? DEFAULT_WARN_BYTES;

    if (hashMismatches.length > 0) {
      gates.push({
        id: 'bundle_integrity',
        name: 'Bundle Integrity & Security',
        status: 'fail',
        durationMs: Date.now() - t3,
        details: `Manifest integrity failed: ${hashMismatches.join(', ')}`,
      });
    } else if (hasExternalUrl) {
      gates.push({
        id: 'bundle_integrity',
        name: 'Bundle Integrity & Security',
        status: 'fail',
        durationMs: Date.now() - t3,
        details: 'External http(s) URL detected in index.html',
      });
    } else if (sizeBytes > maxBytes) {
      gates.push({
        id: 'bundle_integrity',
        name: 'Bundle Integrity & Security',
        status: 'fail',
        durationMs: Date.now() - t3,
        details: `Bundle size ${sizeBytes} bytes exceeds max budget ${maxBytes} bytes`,
      });
    } else if (sizeBytes > warnBytes) {
      gates.push({
        id: 'bundle_integrity',
        name: 'Bundle Integrity & Security',
        status: 'warn',
        durationMs: Date.now() - t3,
        details: `Bundle size ${sizeBytes} bytes exceeds warning threshold ${warnBytes} bytes`,
      });
    } else {
      gates.push({
        id: 'bundle_integrity',
        name: 'Bundle Integrity & Security',
        status: 'pass',
        durationMs: Date.now() - t3,
        details: `All hashes verified, ${sizeBytes} bytes, zero external URLs`,
      });
    }
  }

  // Gate 4: Content safety
  const t4 = Date.now();
  const safety = checkSpecSafety(spec);
  gates.push({
    id: 'content_safety',
    name: 'Content Safety & PII',
    status: safety.ok ? 'pass' : 'fail',
    durationMs: Date.now() - t4,
    details: safety.ok ? 'No unsafe terms or PII patterns found' : safety.reasons.join('; '),
  });

  // Gate 5: Asset availability, sprite-sheet validation & rights check
  const t5 = Date.now();
  const typedSpec = spec && typeof spec === 'object' ? (spec as GdlSpec) : null;
  const assets = typedSpec?.assets ?? [];
  const restrictedAssets = assets.filter((a) => a.commercialSafe === 'restricted');
  const unknownAssets = assets.filter((a) => a.commercialSafe === 'unknown');
  const brokenRefs: string[] = [];
  const invalidSheets: string[] = [];
  for (const a of assets) {
    if (a.type !== 'audio' && (a.dataUri || a.storageKey) && a.path) {
      const target = path.join(buildDir, a.path);
      if (!fs.existsSync(target) || fs.statSync(target).size === 0) {
        brokenRefs.push(a.path);
      }
    }
    if (a.type === 'spritesheet') {
      if (
        !a.spriteSheet ||
        a.spriteSheet.frameWidth <= 0 ||
        a.spriteSheet.frameHeight <= 0 ||
        a.spriteSheet.frameCount < 1
      ) {
        invalidSheets.push(a.id);
      }
    }
  }

  if (restrictedAssets.length > 0) {
    gates.push({
      id: 'asset_availability',
      name: 'Asset Availability & Rights',
      status: 'fail',
      durationMs: Date.now() - t5,
      details: `Restricted commercial rights on assets: ${restrictedAssets.map((a) => a.name).join(', ')}`,
    });
  } else if (brokenRefs.length > 0 || invalidSheets.length > 0) {
    gates.push({
      id: 'asset_availability',
      name: 'Asset Availability & Rights',
      status: 'fail',
      durationMs: Date.now() - t5,
      details: [
        brokenRefs.length > 0 ? `Missing/empty asset files: ${brokenRefs.join(', ')}` : '',
        invalidSheets.length > 0 ? `Invalid spritesheet config: ${invalidSheets.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('; '),
    });
  } else if (unknownAssets.length > 0) {
    gates.push({
      id: 'asset_availability',
      name: 'Asset Availability & Rights',
      status: 'warn',
      durationMs: Date.now() - t5,
      details: `Unknown commercial rights on assets: ${unknownAssets.map((a) => a.name).join(', ')}`,
    });
  } else {
    gates.push({
      id: 'asset_availability',
      name: 'Asset Availability & Rights',
      status: 'pass',
      durationMs: Date.now() - t5,
      details:
        assets.length > 0
          ? `${assets.length} verified assets (SVG/spritesheet/audio) registered (commercialSafe=yes)`
          : 'Procedural runtime visuals & WebAudio fallback active',
    });
  }

  // Gate 6: Audio & animation config check
  const t6 = Date.now();
  const audioOk = Boolean(typedSpec?.audio?.preset);
  gates.push({
    id: 'audio_animation_check',
    name: 'Audio & Animation Config',
    status: audioOk ? 'pass' : 'warn',
    durationMs: Date.now() - t6,
    details: audioOk
      ? `Audio preset "${typedSpec!.audio.preset}", music=${typedSpec!.audio.music?.enabled ? typedSpec!.audio.music.genre : 'off'}, artStyle=${typedSpec!.theme.artStyle ?? 'default'}`
      : 'Missing audio preset configuration',
  });

  // Gate 7: Genre & Core Mechanic Alignment
  const t7 = Date.now();
  const titleStr =
    typeof typedSpec?.identity?.title === 'string'
      ? typedSpec.identity.title
      : Object.values(typedSpec?.identity?.title ?? {}).join(' ');
  const descStr =
    typeof typedSpec?.identity?.description === 'string'
      ? typedSpec.identity.description
      : Object.values(typedSpec?.identity?.description ?? {}).join(' ');
  const combinedText = `${titleStr} ${descStr}`;
  const isRacingTheme = /\b(racing|racer|grand prix|speedway|kart|rally|motorsport)\b/i.test(combinedText);
  const mechanic = typedSpec?.mechanic?.type ?? 'quiz';
  const paramsObj = (typedSpec?.mechanic?.params ?? {}) as Record<string, unknown>;

  const isValid3dRace = mechanic === 'prototype3d' && paramsObj.mode === 'racing3d';
  if (isRacingTheme && mechanic !== 'race' && !isValid3dRace) {
    gates.push({
      id: 'genre_mechanic_alignment',
      name: 'Genre & Core Mechanic Alignment',
      status: 'fail',
      durationMs: Date.now() - t7,
      details: `Racing title/concept "${titleStr}" uses "${mechanic}" mechanic instead of real "race" mechanic (no steering/drift/laps/opponents).`,
    });
  } else if (mechanic === 'race') {
    const laps = Number(paramsObj.laps ?? 0);
    const opponents = Number(paramsObj.opponents ?? 0);
    const tracks = Array.isArray(paramsObj.tracks) ? paramsObj.tracks.length : 0;
    const hasRaceCore = laps >= 1 && opponents >= 1 && tracks >= 1 && Number(paramsObj.maxSpeed ?? 0) > 0;
    gates.push({
      id: 'genre_mechanic_alignment',
      name: 'Genre & Core Mechanic Alignment',
      status: hasRaceCore ? 'pass' : 'fail',
      durationMs: Date.now() - t7,
      details: hasRaceCore
        ? `Real arcade racing verified (${laps} laps, ${opponents} opponents, ${tracks} tracks)`
        : 'Race mechanic missing required laps, opponents, tracks, or maxSpeed configuration',
    });
  } else {
    gates.push({
      id: 'genre_mechanic_alignment',
      name: 'Genre & Core Mechanic Alignment',
      status: 'pass',
      durationMs: Date.now() - t7,
      details: `Mechanic "${mechanic}" aligns with game concept`,
    });
  }

  // Gate 8: Browser smoke test (optional)
  const browserRes = await runBrowserSmokeGate(buildDir, mechanic, {
    enabled: opts.browser ?? false,
    screenshotsDir: opts.screenshotsDir,
  });
  gates.push({
    id: 'browser_smoke',
    name: 'Browser Smoke Test (Playwright)',
    status: browserRes.status,
    durationMs: browserRes.durationMs,
    details: browserRes.details,
  });

  const passed = gates.every((g) => g.status !== 'fail');
  const browserGate = gates.find((g) => g.id === 'browser_smoke');
  const browserStatus: BrowserQAStatus =
    browserGate?.status === 'pass'
      ? 'PASSED'
      : browserGate?.status === 'fail'
        ? 'FAILED'
        : 'NOT_RUN';

  const gateScore = (id: string, skippedFactor = 0): number => {
    const g = gates.find((item) => item.id === id);
    if (!g) return 0;
    if (g.status === 'pass') return 1;
    if (g.status === 'warn') return 0.5;
    if (g.status === 'skipped') return skippedFactor;
    return 0;
  };

  const technicalScore = Math.round(
    gateScore('spec_validation') * 30 +
      gateScore('semantic_checks') * 15 +
      gateScore('bundle_integrity') * 25 +
      gateScore('content_safety') * 15 +
      gateScore('genre_mechanic_alignment') * 15,
  );

  // Measurable asset-quality evaluation (no genre boosts or artificial floors)
  const visualAssets = assets.filter((a) => a.type !== 'audio');
  const verifiedVisualAssets = visualAssets.filter((a) => {
    if (a.dataUri) return true;
    if (a.path) return fs.existsSync(path.join(buildDir, a.path));
    return false;
  });
  const curatedOrRasterCount = verifiedVisualAssets.filter(
    (a) =>
      a.source === 'curated-cc0' ||
      a.source === 'imported-user' ||
      a.source === 'generated-ai' ||
      a.format === 'png' ||
      a.format === 'webp' ||
      a.format === 'glb',
  ).length;
  const proceduralCount = verifiedVisualAssets.filter(
    (a) => a.source === 'generated-procedural' || a.provider === 'procedural-svg',
  ).length;
  const hashKeys = verifiedVisualAssets
    .map((a) => a.sha256 || a.storageKey || a.dataUri || a.path || a.id)
    .filter(Boolean);
  const uniqueAssetHashes = new Set(hashKeys).size;
  const duplicateAssetCount = Math.max(0, verifiedVisualAssets.length - uniqueAssetHashes);
  const hasBackground = verifiedVisualAssets.some((a) => a.type === 'background' || a.id.includes('backdrop'));
  const hasSprites = verifiedVisualAssets.some(
    (a) => a.type === 'sprite' || a.type === 'spritesheet' || a.id.includes('player'),
  );

  const expectedMinVisuals = mechanic === 'quiz' || mechanic === 'guess' || mechanic === 'match' ? 2 : 4;
  const provenanceRatio =
    verifiedVisualAssets.length > 0
      ? (curatedOrRasterCount * 1.0 + proceduralCount * 0.45) / verifiedVisualAssets.length
      : 0;
  const uniquenessRatio =
    verifiedVisualAssets.length > 0 ? uniqueAssetHashes / verifiedVisualAssets.length : 0;
  const coverageRatio = Math.min(1, uniqueAssetHashes / expectedMinVisuals);

  const assetQualityScore = Math.round(
    provenanceRatio * 45 +
      uniquenessRatio * 25 +
      coverageRatio * 20 +
      (hasBackground ? 5 : 0) +
      (hasSprites ? 5 : 0),
  );

  const usesEmojiGameplay = mechanic === 'dodge';
  const is3d = mechanic === 'prototype3d';
  const hasProcedural3dOnly =
    is3d &&
    (!assets.some((a) => a.dataUri?.startsWith('data:model/gltf-binary')) ||
      assets.every((a) => a.source === 'generated-procedural' || a.modelId === 'code_asset-v1'));

  const hasFantasyInSpace =
    is3d &&
    paramsObj.mode === 'space' &&
    assets.some((a) => /golem|pine_tree|tropical_totem/i.test(a.name));
  const missingRaceHero3d =
    is3d &&
    paramsObj.mode === 'racing3d' &&
    assets.length > 0 &&
    !assets.some((a) => /turbo_gt_racer/i.test(a.name));

  let visualScore = Math.round(
    assetQualityScore * 0.55 +
      gateScore('audio_animation_check') * 15 +
      (browserStatus === 'PASSED' ? 30 : 0),
  );
  if (usesEmojiGameplay) {
    visualScore = Math.min(visualScore, 60);
  }
  if (hasProcedural3dOnly) {
    visualScore = Math.min(visualScore, assets.length > 0 ? 74 : 45);
  }
  if (hasFantasyInSpace) {
    visualScore = Math.min(visualScore, 55);
  }
  if (missingRaceHero3d) {
    visualScore = Math.min(visualScore, 60);
  }

  let gameplayScore = Math.round(
    gateScore('spec_validation') * 20 +
      gateScore('genre_mechanic_alignment') * 25 +
      gateScore('audio_animation_check') * 10 +
      (browserStatus === 'PASSED' ? 45 : 0),
  );
  if (gateScore('genre_mechanic_alignment') === 0) {
    gameplayScore = 0;
  } else if (browserStatus !== 'PASSED') {
    gameplayScore = Math.min(gameplayScore, 55);
  }

  const hasResponsiveInput = Array.isArray(typedSpec?.input) && typedSpec.input.length > 0;
  const responsivenessScore = Math.round(
    (browserStatus === 'PASSED' ? 80 : 0) + (hasResponsiveInput ? 20 : 0),
  );

  // Progression score: scoring bonuses, difficulty ramp, multi-round/level depth
  const scoring = typedSpec?.scoring;
  const hasBonusProgression = Boolean(scoring && scoring.pointsPerCorrect > 0 && (scoring.timeBonus > 0 || scoring.streakBonus > 0));
  const hasRampOrGoal =
    typeof paramsObj.speedRamp === 'number' ||
    typeof paramsObj.targetLevel === 'number' ||
    typeof paramsObj.goalScore === 'number' ||
    typeof paramsObj.timeLimitSeconds === 'number' ||
    typeof paramsObj.secondsPerQuestion === 'number' ||
    typeof paramsObj.pointsDecayPerClue === 'number' ||
    (typeof paramsObj.trackCount === 'number' && paramsObj.trackCount > 1) ||
    (typeof paramsObj.laps === 'number' && paramsObj.laps >= 1);
  const progressionScore = Math.round(
    gateScore('spec_validation') * 35 +
      gateScore('genre_mechanic_alignment') * 15 +
      (hasBonusProgression ? 25 : 0) +
      (hasRampOrGoal ? 25 : 0),
  );

  // Performance & platform readiness (under 5 MB budget, clean assets, browser pass)
  const under5Mb = sizeBytes > 0 && sizeBytes <= 5 * 1024 * 1024;
  const performanceScore = Math.round((under5Mb ? 60 : 20) + (browserStatus === 'PASSED' ? 40 : 0));
  let platformReadinessScore = Math.round(
    gateScore('bundle_integrity') * 35 +
      gateScore('content_safety') * 20 +
      gateScore('asset_availability') * 20 +
      (browserStatus === 'PASSED' ? 25 : 0),
  );
  if (browserStatus !== 'PASSED') {
    platformReadinessScore = Math.min(platformReadinessScore, 65);
  }

  let qualityScore = Math.round(
    technicalScore * 0.2 +
      visualScore * 0.25 +
      assetQualityScore * 0.15 +
      gameplayScore * 0.25 +
      responsivenessScore * 0.15,
  );
  // Prevent strong gameplay/responsiveness from hiding weak visual or asset quality
  if (visualScore < 70 || assetQualityScore < 60) {
    qualityScore = Math.min(qualityScore, Math.round((visualScore + assetQualityScore) / 2) + 12);
  }
  if (visualScore < 50) {
    qualityScore = Math.min(qualityScore, visualScore + 15);
  }
  if (!passed) {
    qualityScore = Math.min(qualityScore, 49);
  }

  const toFive = (s: number): number => Math.max(1, Math.min(5, Math.round(s / 20)));
  const dimensions = {
    technical: toFive(technicalScore),
    visual: toFive(Math.max(0, Math.min(100, visualScore))),
    gameplay: toFive(gameplayScore),
    progression: toFive(progressionScore),
    performance: toFive(performanceScore),
    platformReadiness: toFive(platformReadinessScore),
  };
  const dimValues = Object.values(dimensions);
  const total24 = dimValues.reduce((a, b) => a + b, 0);
  const minDimension = Math.min(...dimValues);
  const rubric24of30: QARubric24Of30 = {
    total: total24,
    max: 30,
    minDimension,
    passed24of30: passed && total24 >= 24 && minDimension >= 3,
    dimensions,
  };

  const repairHints: string[] = [];
  for (const g of gates) {
    if (g.status === 'fail' || g.status === 'warn') {
      repairHints.push(`${g.name}: ${g.details}`);
    } else if (g.status === 'skipped' && g.id === 'browser_smoke') {
      repairHints.push('Enable QA_BROWSER=on to run Playwright visual & gameplay verification.');
    }
  }
  if (usesEmojiGameplay) {
    repairHints.push('Gameplay uses emoji sprites instead of original SVG/canvas artwork (visualScore capped at 60).');
  }
  if (hasProcedural3dOnly) {
    repairHints.push('3D scene uses procedural GLB/mesh primitives (not neural AI meshes); visualScore capped.');
  }
  if (hasFantasyInSpace) {
    repairHints.push('Space mode contains fantasy assets (golem/pine_tree) instead of space-themed assets.');
  }
  if (missingRaceHero3d) {
    repairHints.push('3D racing mode missing turbo_gt_racer hero vehicle GLB.');
  }
  if (verifiedVisualAssets.length === 0) {
    repairHints.push('No verified visual assets found in build.');
  } else if (curatedOrRasterCount === 0 && proceduralCount > 0) {
    repairHints.push(`All ${proceduralCount} visual assets are procedural SVG placeholders (lower visual score).`);
  }
  if (duplicateAssetCount > 0) {
    repairHints.push(`${duplicateAssetCount} duplicate visual asset(s) detected.`);
  }

  const browserPassed = browserStatus === 'PASSED';
  const hasWarnings = gates.some((g) => g.status === 'warn');
  const meetsPublishThresholds =
    passed &&
    !hasWarnings &&
    browserPassed &&
    qualityScore >= 80 &&
    visualScore >= 75 &&
    assetQualityScore >= 70 &&
    gameplayScore >= 75 &&
    responsivenessScore >= 80 &&
    duplicateAssetCount === 0;
  const publishReadiness: PublishReadiness = !passed
    ? 'blocked'
    : meetsPublishThresholds
      ? 'ready'
      : 'needs_review';

  return {
    passed,
    qualityScore,
    technicalScore: Math.max(0, Math.min(100, technicalScore)),
    visualScore: Math.max(0, Math.min(100, visualScore)),
    assetQualityScore: Math.max(0, Math.min(100, assetQualityScore)),
    gameplayScore: Math.max(0, Math.min(100, gameplayScore)),
    responsivenessScore: Math.max(0, Math.min(100, responsivenessScore)),
    progressionScore: Math.max(0, Math.min(100, progressionScore)),
    platformReadinessScore: Math.max(0, Math.min(100, platformReadinessScore)),
    browserStatus,
    evidence: {
      assetCount: verifiedVisualAssets.length,
      curatedOrRasterCount,
      proceduralCount,
      uniqueAssetHashes,
      duplicateAssetCount,
      hasBackground,
      hasSprites,
      screenshotsCount: (browserRes.screenshots ?? []).length,
      viewportsTested: browserStatus === 'PASSED' ? ['390x844', '844x390', '1280x720'] : [],
      browserStatus,
    },
    rubric24of30,
    publishReadiness,
    repairHints,
    screenshots: browserRes.screenshots ?? [],
    gates,
    metrics: {
      loadMs: browserRes.loadMs ?? null,
      fps: browserRes.fps ?? null,
      sizeBytes,
    },
  };
}

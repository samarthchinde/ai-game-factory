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

export interface QAReport {
  passed: boolean;
  qualityScore: number;
  technicalScore: number;
  visualScore: number;
  gameplayScore: number;
  progressionScore: number;
  platformReadinessScore: number;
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
    if (a.type !== 'audio' && a.dataUri && a.path) {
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

  // Gate 7: Browser smoke test (optional)
  const mechanic = typedSpec?.mechanic?.type ?? 'quiz';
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

  const weights: Record<string, number> = {
    spec_validation: 25,
    semantic_checks: 15,
    bundle_integrity: 20,
    content_safety: 15,
    asset_availability: 10,
    audio_animation_check: 5,
    browser_smoke: 10,
  };
  let qualityScore = 0;
  for (const g of gates) {
    const w = weights[g.id] ?? 0;
    if (g.status === 'pass') qualityScore += w;
    else if (g.status === 'warn') qualityScore += Math.round(w * 0.5);
    else if (g.status === 'skipped' && g.id === 'browser_smoke' && passed) qualityScore += 5;
  }

  const gateScore = (id: string, skippedFactor = 0.5): number => {
    const g = gates.find((item) => item.id === id);
    if (!g) return 0;
    if (g.status === 'pass') return 1;
    if (g.status === 'warn') return 0.5;
    if (g.status === 'skipped') return skippedFactor;
    return 0;
  };

  const technicalScore = Math.round(
    gateScore('spec_validation') * 35 +
      gateScore('semantic_checks') * 20 +
      gateScore('bundle_integrity') * 30 +
      gateScore('content_safety') * 15,
  );

  const hasSvgOrAiAssets = (typedSpec?.assets ?? []).some((a) => Boolean(a.dataUri));
  const visualScore = Math.round(
    gateScore('asset_availability') * 45 +
      gateScore('audio_animation_check') * 25 +
      gateScore('browser_smoke', 0.4) * 30 -
      (hasSvgOrAiAssets ? 0 : 10),
  );

  const gameplayScore = Math.round(
    gateScore('spec_validation') * 25 +
      gateScore('audio_animation_check') * 15 +
      gateScore('browser_smoke', 0.35) * 60,
  );

  // Progression score: scoring bonuses, difficulty ramp, multi-round/level depth
  const scoring = typedSpec?.scoring;
  const paramsObj = (typedSpec?.mechanic?.params ?? {}) as Record<string, unknown>;
  const hasBonusProgression = Boolean(scoring && scoring.pointsPerCorrect > 0 && (scoring.timeBonus > 0 || scoring.streakBonus > 0));
  const hasRampOrGoal =
    typeof paramsObj.speedRamp === 'number' ||
    typeof paramsObj.targetLevel === 'number' ||
    typeof paramsObj.goalScore === 'number' ||
    typeof paramsObj.timeLimitSeconds === 'number' ||
    typeof paramsObj.secondsPerQuestion === 'number' ||
    typeof paramsObj.pointsDecayPerClue === 'number';
  const progressionScore = Math.round(
    gateScore('spec_validation') * 40 + (hasBonusProgression ? 30 : 0) + (hasRampOrGoal ? 30 : 0),
  );

  // Performance & platform readiness (under 5 MB budget, clean assets, browser pass)
  const under5Mb = sizeBytes > 0 && sizeBytes <= 5 * 1024 * 1024;
  const performanceScore = Math.round((under5Mb ? 60 : 20) + gateScore('browser_smoke', 0.6) * 40);
  const platformReadinessScore = Math.round(
    gateScore('bundle_integrity') * 40 +
      gateScore('content_safety') * 20 +
      gateScore('asset_availability') * 20 +
      gateScore('browser_smoke', 0.5) * 20,
  );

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
    passed24of30: total24 >= 24 && minDimension >= 3,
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
  if (!hasSvgOrAiAssets) {
    repairHints.push('Art & UI agent did not attach inline SVG/image assets (fallback procedural rendering only).');
  }

  const hasWarnings = gates.some((g) => g.status === 'warn');
  const publishReadiness: PublishReadiness = !passed
    ? 'blocked'
    : hasWarnings || qualityScore < 80
      ? 'needs_review'
      : 'ready';

  return {
    passed,
    qualityScore,
    technicalScore: Math.max(0, Math.min(100, technicalScore)),
    visualScore: Math.max(0, Math.min(100, visualScore)),
    gameplayScore: Math.max(0, Math.min(100, gameplayScore)),
    progressionScore: Math.max(0, Math.min(100, progressionScore)),
    platformReadinessScore: Math.max(0, Math.min(100, platformReadinessScore)),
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

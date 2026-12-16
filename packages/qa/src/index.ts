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

export interface QAReport {
  passed: boolean;
  qualityScore: number;
  publishReadiness: PublishReadiness;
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

  // Gate 5: Asset availability & rights check
  const t5 = Date.now();
  const typedSpec = spec && typeof spec === 'object' ? (spec as GdlSpec) : null;
  const assets = typedSpec?.assets ?? [];
  const restrictedAssets = assets.filter((a) => a.commercialSafe === 'restricted');
  const unknownAssets = assets.filter((a) => a.commercialSafe === 'unknown');
  if (restrictedAssets.length > 0) {
    gates.push({
      id: 'asset_availability',
      name: 'Asset Availability & Rights',
      status: 'fail',
      durationMs: Date.now() - t5,
      details: `Restricted commercial rights on assets: ${restrictedAssets.map((a) => a.name).join(', ')}`,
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
          ? `${assets.length} procedural/verified assets registered (commercialSafe=yes)`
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

  const hasWarnings = gates.some((g) => g.status === 'warn');
  const publishReadiness: PublishReadiness = !passed
    ? 'blocked'
    : hasWarnings || qualityScore < 80
      ? 'needs_review'
      : 'ready';

  return {
    passed,
    qualityScore,
    publishReadiness,
    gates,
    metrics: {
      loadMs: browserRes.loadMs ?? null,
      fps: browserRes.fps ?? null,
      sizeBytes,
    },
  };
}

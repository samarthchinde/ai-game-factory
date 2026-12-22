import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  normalizeSpec,
  validateSpec,
  type GdlSpec,
  type LocalizedText,
  type ValidationIssue,
} from '@ai-game-factory/gdl';
import { RUNTIME_VERSION } from '@ai-game-factory/runtime';

export const COMPILER_PACKAGE_NAME = '@ai-game-factory/compiler';
export const DEFAULT_WARN_BYTES = 3 * 1024 * 1024;
export const DEFAULT_MAX_BYTES = 6 * 1024 * 1024;

export interface CompileOptions {
  outDir: string;
  runtimeDist?: string;
  assetsDir?: string;
  analyticsUrl?: string;
  platform?: string;
  versionId?: string;
  warnBytes?: number;
  maxBytes?: number;
}

export interface CompileResult {
  hash: string;
  files: string[];
  sizeBytes: number;
  warnings: string[];
  manifest: GameManifest;
}

export interface GameManifest {
  files: Record<string, string>;
  gameId: string;
  runtimeVersion: string;
  specHash: string;
  versionId: string;
}

export class CompilerValidationError extends Error {
  constructor(public readonly issues: ValidationIssue[]) {
    super(`Cannot compile invalid GDL spec: ${issues.map((i) => i.message).join('; ')}`);
    this.name = 'CompilerValidationError';
  }
}

export class CompilerBudgetError extends Error {
  constructor(sizeBytes: number, maxBytes: number) {
    super(`Compiled game size (${sizeBytes} bytes) exceeds maximum budget (${maxBytes} bytes)`);
    this.name = 'CompilerBudgetError';
  }
}

export function canonicalSort(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalSort);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort((a, b) => a.localeCompare(b))) {
      const val = record[key];
      if (val !== undefined) {
        sorted[key] = canonicalSort(val);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return `${JSON.stringify(canonicalSort(value), null, 2)}\n`;
}

function sha256(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pickTitle(text: LocalizedText, locales: string[]): string {
  if (typeof text === 'string') return text;
  const primary = locales[0] ?? 'en';
  return text[primary] ?? Object.values(text)[0] ?? 'AI Game';
}

function buildIndexHtml(spec: GdlSpec): string {
  const title = escapeHtml(pickTitle(spec.identity.title, spec.identity.locales));
  const description = escapeHtml(pickTitle(spec.identity.description, spec.identity.locales));
  const icon = escapeHtml(spec.theme.emoji.icon);
  const bg = escapeHtml(spec.theme.palette.background);
  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text y="50" font-size="48">${icon}</text></svg>`,
  );

  return `<!doctype html>
<html lang="${escapeHtml(spec.identity.locales[0] ?? 'en')}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none';" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <link rel="icon" href="data:image/svg+xml,${faviconSvg}" />
    <title>${title}</title>
    <style>
      html, body, #game-root {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: ${bg};
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    <div id="game-root"></div>
    <script src="./runtime.js"></script>
    <script>
      (async function () {
        function showRuntimeError(msg) {
          var root = document.getElementById('game-root');
          if (root) {
            root.innerHTML = '<div style="color:#fecaca;background:#7f1d1d;padding:16px;margin:16px;border-radius:8px;font-family:sans-serif;font-size:14px;"><strong>Game Runtime Error:</strong> ' + String(msg) + '</div>';
          }
          try {
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({ type: 'gf:error', message: String(msg) }, '*');
            }
          } catch (e) {}
        }

        window.addEventListener('error', function (ev) {
          showRuntimeError(ev.message || 'Script error');
        });
        window.addEventListener('unhandledrejection', function (ev) {
          showRuntimeError(ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason || 'Unhandled promise rejection'));
        });

        try {
          var gameRes = await fetch('./game.json');
          if (!gameRes.ok) {
            throw new Error('Failed to load game.json (HTTP ' + gameRes.status + ')');
          }
          var spec = await gameRes.json();
          var cfg = {};
          try {
            var cfgRes = await fetch('./runtime-config.json');
            if (cfgRes.ok) cfg = await cfgRes.json();
          } catch (e) {}
          if (!window.GameFactory || typeof window.GameFactory.start !== 'function') {
            throw new Error('GameFactory runtime bundle did not initialize');
          }
          window.GameFactory.start({
            spec: spec,
            container: 'game-root',
            versionId: cfg.versionId,
            analyticsUrl: cfg.analyticsUrl,
            platform: cfg.platform ? { id: cfg.platform } : undefined
          });
        } catch (err) {
          showRuntimeError(err && err.message ? err.message : String(err));
        }
      })();
    </script>
  </body>
</html>
`;
}

export function resolveDefaultRuntimeDist(): string {
  const req = createRequire(import.meta.url);
  const pkgJsonPath = req.resolve('@ai-game-factory/runtime/package.json');
  return path.resolve(path.dirname(pkgJsonPath), 'dist', 'runtime.js');
}

export async function compile(rawSpec: unknown, options: CompileOptions): Promise<CompileResult> {
  const { spec, repairs } = normalizeSpec(rawSpec);
  const validation = validateSpec(spec);
  if (!validation.ok) {
    throw new CompilerValidationError(validation.issues);
  }

  const runtimeDist = options.runtimeDist ?? resolveDefaultRuntimeDist();
  if (!fs.existsSync(runtimeDist)) {
    throw new Error(`Runtime bundle not found at ${runtimeDist}. Run "npm run build -w packages/runtime" first.`);
  }

  const warnings: string[] = [];
  if (repairs.length > 0) {
    warnings.push(`Normalized spec (${repairs.length} repair(s))`);
  }

  const runtimeBytes = fs.readFileSync(runtimeDist);
  const gameJsonStr = canonicalJson(spec);
  const indexHtmlStr = buildIndexHtml(spec);
  const runtimeConfigStr = canonicalJson({
    versionId: options.versionId ?? '1',
    analyticsUrl: options.analyticsUrl ?? null,
    platform: options.platform ?? null,
  });

  const fileBuffers: Record<string, Buffer> = {
    'index.html': Buffer.from(indexHtmlStr, 'utf8'),
    'runtime.js': runtimeBytes,
    'game.json': Buffer.from(gameJsonStr, 'utf8'),
    'runtime-config.json': Buffer.from(runtimeConfigStr, 'utf8'),
  };

  const assetsRoot = options.assetsDir
    ? path.resolve(options.assetsDir)
    : process.env.DATA_DIR
      ? path.resolve(process.env.DATA_DIR, 'assets')
      : undefined;

  // Write inline dataUri assets or copy storageKey-referenced assets from DATA_DIR/assets
  for (const asset of spec.assets ?? []) {
    const safeId = asset.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (asset.dataUri) {
      if (asset.dataUri.startsWith('data:image/svg+xml;utf8,')) {
        const svgText = decodeURIComponent(asset.dataUri.slice('data:image/svg+xml;utf8,'.length));
        fileBuffers[`assets/${safeId}.svg`] = Buffer.from(svgText, 'utf8');
      } else if (asset.dataUri.startsWith('data:image/png;base64,')) {
        const b64 = asset.dataUri.slice('data:image/png;base64,'.length);
        fileBuffers[`assets/${safeId}.png`] = Buffer.from(b64, 'base64');
      } else if (asset.dataUri.startsWith('data:image/webp;base64,')) {
        const b64 = asset.dataUri.slice('data:image/webp;base64,'.length);
        fileBuffers[`assets/${safeId}.webp`] = Buffer.from(b64, 'base64');
      } else if (asset.dataUri.startsWith('data:model/gltf-binary;base64,')) {
        const b64 = asset.dataUri.slice('data:model/gltf-binary;base64,'.length);
        fileBuffers[`assets/3d/${safeId}.glb`] = Buffer.from(b64, 'base64');
      }
    } else if (asset.storageKey) {
      if (!assetsRoot) {
        throw new Error(`Asset "${asset.id}" references storageKey "${asset.storageKey}" but assetsDir is not configured`);
      }
      if (path.isAbsolute(asset.storageKey) || asset.storageKey.includes('..')) {
        throw new Error(`Unsafe storageKey "${asset.storageKey}" for asset "${asset.id}"`);
      }
      const srcPath = path.resolve(assetsRoot, asset.storageKey);
      if (!srcPath.startsWith(assetsRoot + path.sep)) {
        throw new Error(`Path traversal detected in storageKey "${asset.storageKey}"`);
      }
      if (!fs.existsSync(srcPath) || !fs.statSync(srcPath).isFile()) {
        throw new Error(`Missing stored asset file for "${asset.id}" at "${asset.storageKey}"`);
      }
      const buf = fs.readFileSync(srcPath);
      if (buf.byteLength === 0) {
        throw new Error(`Stored asset "${asset.id}" at "${asset.storageKey}" is empty`);
      }
      if (asset.sha256 && sha256(buf) !== asset.sha256) {
        throw new Error(`SHA-256 mismatch for stored asset "${asset.id}"`);
      }
      const ext = path.extname(srcPath) || (asset.format ? `.${asset.format}` : '');
      const destRel =
        asset.path && !asset.path.includes('..') && !path.isAbsolute(asset.path)
          ? asset.path.replace(/\\/g, '/')
          : asset.format === 'glb' || asset.format === 'gltf'
            ? `assets/3d/${safeId}${ext}`
            : `assets/${safeId}${ext}`;
      fileBuffers[destRel] = buf;
    }
  }

  const fileHashes: Record<string, string> = {};
  for (const [name, buf] of Object.entries(fileBuffers)) {
    fileHashes[name] = sha256(buf);
  }

  const manifest: GameManifest = {
    files: fileHashes,
    gameId: spec.identity.id,
    runtimeVersion: RUNTIME_VERSION,
    specHash: fileHashes['game.json']!,
    versionId: options.versionId ?? '1',
  };
  const manifestStr = canonicalJson(manifest);
  fileBuffers['manifest.json'] = Buffer.from(manifestStr, 'utf8');

  const sizeBytes = Object.values(fileBuffers).reduce((sum, b) => sum + b.byteLength, 0);
  const warnBytes = options.warnBytes ?? DEFAULT_WARN_BYTES;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;

  if (sizeBytes > maxBytes) {
    throw new CompilerBudgetError(sizeBytes, maxBytes);
  }
  if (sizeBytes > warnBytes) {
    warnings.push(`Bundle size (${sizeBytes} bytes) exceeds warning threshold (${warnBytes} bytes)`);
  }

  fs.mkdirSync(options.outDir, { recursive: true });
  const writtenFiles: string[] = [];
  for (const [name, buf] of Object.entries(fileBuffers)) {
    const dest = path.join(options.outDir, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    writtenFiles.push(name);
  }

  const hash = sha256(manifestStr);

  return {
    hash,
    files: writtenFiles.sort(),
    sizeBytes,
    warnings,
    manifest,
  };
}

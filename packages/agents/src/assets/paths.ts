import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function hasMonorepoMarkers(dir: string): boolean {
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return false;
  try {
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as { workspaces?: unknown };
    return Array.isArray(parsed.workspaces);
  } catch {
    return false;
  }
}

/**
 * Walk up from `startDir` (or this module's directory) to locate the monorepo root.
 * Returns null if no workspace root is found (e.g. standalone packaged deployment).
 */
export function findRepoRoot(startDir?: string): string | null {
  const initial = startDir
    ? path.resolve(startDir)
    : path.dirname(fileURLToPath(import.meta.url));
  let current = initial;
  for (let i = 0; i < 10; i++) {
    if (hasMonorepoMarkers(current)) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

/**
 * Resolve `DATA_DIR` consistently regardless of `process.cwd()` (e.g. `npm run dev`
 * launching `apps/server` from a workspace subdirectory).
 * - Absolute paths are returned as-is (`path.resolve(raw)`).
 * - Relative paths (such as `./data`) or omitted values are resolved against the
 *   monorepo root when present, or `process.cwd()` otherwise.
 */
export function resolveDataDir(
  explicitOrEnv: string | undefined = process.env.DATA_DIR,
  startDir?: string,
): string {
  const raw = explicitOrEnv?.trim();
  if (raw && path.isAbsolute(raw)) {
    return path.resolve(raw);
  }
  const base = findRepoRoot(startDir) ?? process.cwd();
  return path.resolve(base, raw && raw.length > 0 ? raw : 'data');
}

/**
 * Resolve the root `assets/` directory inside the resolved `DATA_DIR`.
 */
export function resolveAssetsRoot(
  explicitDataDir?: string,
  startDir?: string,
): string {
  return path.join(resolveDataDir(explicitDataDir, startDir), 'assets');
}


import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PythonWorkerOptions {
  pythonBin?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export function resolveWorkerScriptPath(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../python/worker.py'),
    path.resolve(here, '../../../python/worker.py'),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(`GameFactory-3A Python worker not found (checked: ${candidates.join(', ')})`);
  }
  return found;
}

export function runPythonWorker<T>(
  action: 'probe_capabilities' | 'generate_3d_bundle',
  payload: Record<string, unknown>,
  opts: PythonWorkerOptions = {},
): Promise<T> {
  const pythonBin = opts.pythonBin ?? (process.env.PYTHON_BIN || 'python');
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const workerPath = resolveWorkerScriptPath();

  return new Promise<T>((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new Error('Python worker aborted before start'));
      return;
    }

    const child = spawn(pythonBin, [workerPath], {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      cleanup();
      reject(new Error('Python worker cancelled'));
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      cleanup();
      reject(new Error(`Python worker timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    opts.signal?.addEventListener('abort', onAbort);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Failed to spawn Python worker (${pythonBin}): ${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      cleanup();
      const trimmed = stdout.trim();
      if (!trimmed) {
        reject(new Error(`Python worker exited with code ${code}: ${stderr.trim() || 'no output'}`));
        return;
      }
      try {
        const parsed = JSON.parse(trimmed) as T & { ok?: boolean; error?: string };
        if (code !== 0 && parsed.error) {
          reject(new Error(parsed.error));
          return;
        }
        resolve(parsed);
      } catch (err) {
        reject(
          new Error(
            `Invalid JSON from Python worker: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
      }
    });

    child.stdin.write(JSON.stringify({ action, payload }));
    child.stdin.end();
  });
}


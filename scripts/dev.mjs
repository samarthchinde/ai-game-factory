import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';

const children = [
  spawn('npm', ['run', 'dev', '-w', 'apps/server'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
  }),
  spawn('npm', ['run', 'dev', '-w', 'apps/web'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
  }),
];

let exiting = false;

function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  process.exit(code);
}

for (const child of children) {
  child.on('exit', (code) => {
    if (!exiting) {
      shutdown(code ?? 0);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));


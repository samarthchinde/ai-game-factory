import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log('==> Installing workspace dependencies...');
run('npm', ['install']);

console.log('\n==> Building workspaces...');
run('npm', ['run', 'build']);

const envExamplePath = path.join(rootDir, '.env.example');
const envPath = path.join(rootDir, '.env');
if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('\n==> Created .env from .env.example (default: LLM_PROVIDER=mock).');
} else {
  console.log('\n==> .env already exists; keeping existing configuration.');
}

console.log('\nSetup complete! Next steps:');
console.log('  1. Run "npm run doctor" to verify your environment.');
console.log('  2. Run "npm run dev" to start the API server and web app.');
console.log('  3. Open http://localhost:5173 in your browser.');


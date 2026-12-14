import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.resolve(rootDir, process.env.DATA_DIR || './data');
const buildsDir = path.join(dataDir, 'builds');
const keepLatest = Number(process.argv[2] || 3);

if (!fs.existsSync(buildsDir)) {
  console.log('No builds directory found; nothing to clean.');
  process.exit(0);
}

let removed = 0;
for (const projectId of fs.readdirSync(buildsDir)) {
  const projDir = path.join(buildsDir, projectId);
  if (!fs.statSync(projDir).isDirectory()) continue;
  const versions = fs
    .readdirSync(projDir)
    .filter((v) => /^\d+$/.test(v))
    .sort((a, b) => Number(a) - Number(b));

  if (versions.length > keepLatest) {
    const toRemove = versions.slice(0, versions.length - keepLatest);
    for (const v of toRemove) {
      fs.rmSync(path.join(projDir, v), { recursive: true, force: true });
      removed += 1;
    }
  }
}

console.log(`Cleanup complete. Removed ${removed} old build folder(s) (kept latest ${keepLatest} per project).`);


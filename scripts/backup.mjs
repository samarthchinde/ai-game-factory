import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.resolve(rootDir, process.env.DATA_DIR || './data');
const dbPath = path.join(dataDir, 'factory.db');

if (!fs.existsSync(dbPath)) {
  console.log(`No database found at ${dbPath}; nothing to back up.`);
  process.exit(0);
}

const ts = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(dataDir, 'backups', ts);
fs.mkdirSync(backupDir, { recursive: true });

fs.copyFileSync(dbPath, path.join(backupDir, 'factory.db'));
for (const suffix of ['-wal', '-shm']) {
  if (fs.existsSync(dbPath + suffix)) {
    fs.copyFileSync(dbPath + suffix, path.join(backupDir, `factory.db${suffix}`));
  }
}

console.log(`Backup created at ${backupDir}`);


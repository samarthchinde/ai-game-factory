import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

let hasFailure = false;

function report(level, name, detail, hint) {
  const tag = level.padEnd(4, ' ');
  console.log(`[${tag}] ${name}: ${detail}`);
  if (hint) {
    console.log(`       Hint: ${hint}`);
  }
  if (level === 'FAIL') {
    hasFailure = true;
  }
}

function parseDotEnv(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => {
      srv.close(() => resolve(true));
    });
    srv.listen(port, '127.0.0.1');
  });
}

async function main() {
  const envPath = path.join(rootDir, '.env');
  const fileEnv = parseDotEnv(envPath);
  const env = { ...fileEnv, ...process.env };

  // 1. Node >= 20
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 20) {
    report('PASS', 'Node.js', `v${process.versions.node}`);
  } else {
    report('FAIL', 'Node.js', `v${process.versions.node} (< 20)`, 'Install Node.js 20+ LTS.');
  }

  // 2. .env present
  if (fs.existsSync(envPath)) {
    report('PASS', '.env file', 'Found at repository root');
  } else {
    report('FAIL', '.env file', 'Missing .env at repository root', 'Run "npm run setup" or copy .env.example to .env.');
  }

  // 3. Ports free
  const apiPort = Number(env.PORT || 8787);
  const gamesPort = Number(env.GAMES_PORT || 8788);
  const webPort = 5173;
  for (const [label, port] of [
    ['API port', apiPort],
    ['Games port', gamesPort],
    ['Web dev port', webPort],
  ]) {
    const free = await isPortFree(port);
    if (free) {
      report('PASS', `${label} (${port})`, 'Available');
    } else {
      report(
        'WARN',
        `${label} (${port})`,
        'Currently in use',
        `Stop the process using port ${port} or update .env if needed.`,
      );
    }
  }

  // 4. DATA_DIR writable
  const dataDir = path.resolve(rootDir, env.DATA_DIR || './data');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const probe = path.join(dataDir, `.doctor-write-test-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', 'utf8');
    fs.unlinkSync(probe);
    report('PASS', 'DATA_DIR', `Writable (${dataDir})`);
  } catch (err) {
    report(
      'FAIL',
      'DATA_DIR',
      `Not writable (${dataDir}): ${err instanceof Error ? err.message : String(err)}`,
      'Check directory permissions or set DATA_DIR in .env.',
    );
  }

  // 5. better-sqlite3 loads
  try {
    const serverPkgDir = path.join(rootDir, 'apps', 'server');
    const sqlitePath = require.resolve('better-sqlite3', { paths: [serverPkgDir, rootDir] });
    const Database = require(sqlitePath);
    const db = new Database(':memory:');
    db.prepare('SELECT 1').get();
    db.close();
    report('PASS', 'better-sqlite3', 'Loaded and executed SELECT 1');
  } catch (err) {
    report(
      'FAIL',
      'better-sqlite3',
      `Failed to load: ${err instanceof Error ? err.message : String(err)}`,
      'Run "npm install" and ensure Node 20+ LTS is active.',
    );
  }

  // 6. LLM endpoint
  const provider = env.LLM_PROVIDER || 'mock';
  if (provider === 'mock') {
    report('PASS', 'LLM provider', 'Using mock provider (no local model server required)');
  } else {
    const baseUrl = (env.LLM_MAIN_URL || '').replace(/\/+$/, '');
    const apiKey = env.LLM_MAIN_KEY || '';
    if (!baseUrl) {
      report('FAIL', 'LLM endpoint', 'LLM_MAIN_URL is empty', 'Set LLM_MAIN_URL in .env or switch to LLM_PROVIDER=mock.');
    } else {
      try {
        const res = await fetch(`${baseUrl}/models`, {
          headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
          report(
            'FAIL',
            'LLM endpoint',
            `GET ${baseUrl}/models returned HTTP ${res.status}`,
            'Check LLM_MAIN_URL and LLM_MAIN_KEY in .env.',
          );
        } else {
          const json = await res.json();
          const ids = Array.isArray(json?.data) ? json.data.map((m) => m.id).filter(Boolean) : [];
          report('PASS', 'LLM endpoint', `Reachable at ${baseUrl}; models: ${ids.join(', ') || '(none listed)'}`);
        }
      } catch (err) {
        report(
          'FAIL',
          'LLM endpoint',
          `Unreachable at ${baseUrl}: ${err instanceof Error ? err.message : String(err)}`,
          'Start your local LLM server (Unsloth / Ollama / llama.cpp) or set LLM_PROVIDER=mock in .env.',
        );
      }
    }
  }

  // 7. Playwright chromium (warn only)
  try {
    const playwrightPath = require.resolve('playwright', { paths: [path.join(rootDir, 'packages', 'qa'), rootDir] });
    const { chromium } = require(playwrightPath);
    const execPath = chromium.executablePath();
    if (execPath && fs.existsSync(execPath)) {
      report('PASS', 'Playwright Chromium', `Installed (${execPath})`);
    } else {
      report(
        'WARN',
        'Playwright Chromium',
        'Browser binary not found',
        'Run "npx playwright install chromium" when you enable QA_BROWSER=on.',
      );
    }
  } catch {
    report(
      'WARN',
      'Playwright Chromium',
      'Playwright not installed yet (expected on foundation branch)',
      'Will be added in the QA milestone; browser QA is disabled by default (QA_BROWSER=off).',
    );
  }

  console.log('');
  if (hasFailure) {
    console.error('Doctor check failed. Fix the FAIL items above and re-run "npm run doctor".');
    process.exit(1);
  }
  console.log('Doctor check passed!');
}

main().catch((err) => {
  console.error('Doctor script error:', err);
  process.exit(1);
});


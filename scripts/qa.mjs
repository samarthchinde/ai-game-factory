import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGates } from '../packages/qa/dist/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  const buildDirArg = process.argv[2];
  if (!buildDirArg) {
    console.error('Usage: npm run qa -- <buildDir>');
    process.exit(1);
  }

  const buildDir = path.resolve(process.cwd(), buildDirArg);
  const gameJsonPath = path.join(buildDir, 'game.json');
  if (!fs.existsSync(gameJsonPath)) {
    console.error(`Missing game.json in ${buildDir}`);
    process.exit(1);
  }

  const spec = JSON.parse(fs.readFileSync(gameJsonPath, 'utf8'));
  const report = await runGates(buildDir, spec, {
    browser: process.env.QA_BROWSER === 'on',
  });

  console.table(
    report.gates.map((g) => ({
      id: g.id,
      status: g.status.toUpperCase(),
      durationMs: g.durationMs,
      details: g.details.slice(0, 80),
    })),
  );

  const outDir = path.join(rootDir, 'data', 'qa');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `qa-${Date.now()}.json`);
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`QA report saved to ${outPath}`);

  if (!report.passed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


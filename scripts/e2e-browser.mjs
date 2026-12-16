import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

async function main() {
  let chromium;
  try {
    const pw = require('playwright');
    if (pw?.chromium && fs.existsSync(pw.chromium.executablePath())) {
      chromium = pw.chromium;
    }
  } catch {
    chromium = null;
  }

  if (!chromium) {
    console.log('[SKIP] Playwright Chromium is not installed. Run "npx playwright install chromium" to run e2e:browser.');
    process.exit(0);
  }

  console.log('Playwright Chromium found; run with an active dev server at http://localhost:5173.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EXPORT_TARGETS } from '../packages/adapters/dist/index.js';
import { buildApp } from '../apps/server/dist/app.js';
import { loadConfig } from '../apps/server/dist/config.js';
import JSZip from 'jszip';

async function main() {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-e2e-'));
  console.log(`==> Running E2E with MockProvider in ${tmpData}`);

  try {
    const config = loadConfig({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATA_DIR: tmpData,
      LLM_PROVIDER: 'mock',
      QA_BROWSER: 'off',
    });
    const app = buildApp(config);

    // 1. Create game through API
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { 'x-user': 'e2e-runner' },
      payload: { prompt: 'A two-minute quiz about Indian cities' },
    });
    assert.equal(createRes.statusCode, 201, 'POST /api/projects should return 201');
    const { project, jobId } = createRes.json();

    // 2. Wait for job completion
    let status = 'queued';
    for (let i = 0; i < 60; i++) {
      const jobRes = await app.inject({ method: 'GET', url: `/api/jobs/${jobId}` });
      const body = jobRes.json();
      status = body.job.status;
      if (status === 'completed' || status === 'failed') {
        if (status === 'failed') {
          throw new Error(`Job failed: ${body.job.error}`);
        }
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(status, 'completed', 'Generation job must complete');

    // 3. Approve version 1
    const reviewRes = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/versions/1/review`,
      payload: { decision: 'approve', notes: 'E2E approved', reviewer: 'e2e-runner' },
    });
    assert.equal(reviewRes.statusCode, 201, 'Human approval must return 201');

    // 4. Export every target & assert ZIPs
    const expRes = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/versions/1/exports`,
      payload: { targets: [...EXPORT_TARGETS], rightsReviewed: true },
    });
    assert.equal(expRes.statusCode, 201, 'Export must return 201');
    const { exports: exportedList } = expRes.json();
    assert.equal(exportedList.length, EXPORT_TARGETS.length);

    for (const ex of exportedList) {
      assert.ok(fs.existsSync(ex.path), `ZIP should exist at ${ex.path}`);
      const zip = await JSZip.loadAsync(fs.readFileSync(ex.path));
      assert.ok(zip.file('index.html'), `${ex.target}.zip must contain index.html at root`);
      assert.ok(zip.file('platform.js'), `${ex.target}.zip must contain platform.js`);
    }

    await app.close();
    console.log(`==> E2E PASSED: created project, completed 12-step job, approved, exported & verified all ${EXPORT_TARGETS.length} ZIP targets.`);
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});


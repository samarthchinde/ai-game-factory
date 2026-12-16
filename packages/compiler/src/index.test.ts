import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getTemplateById } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import { compile, CompilerBudgetError, CompilerValidationError } from './index.js';

describe('@ai-game-factory/compiler', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-compiler-'));
    tempDirs.push(dir);
    return dir;
  }

  it('compiles deterministically (same spec + runtime = same hash) with expected files and no external URLs', async () => {
    const tpl = getTemplateById('quiz');
    expect(tpl).not.toBeNull();

    const out1 = makeTempDir();
    const out2 = makeTempDir();

    const r1 = await compile(tpl!.spec, { outDir: out1, versionId: '1' });
    const r2 = await compile(tpl!.spec, { outDir: out2, versionId: '1' });

    expect(r1.hash).toBe(r2.hash);
    expect(r1.files).toEqual(['game.json', 'index.html', 'manifest.json', 'runtime-config.json', 'runtime.js']);
    expect(fs.existsSync(path.join(out1, 'index.html'))).toBe(true);
    expect(fs.existsSync(path.join(out1, 'runtime.js'))).toBe(true);
    expect(fs.existsSync(path.join(out1, 'game.json'))).toBe(true);
    expect(fs.existsSync(path.join(out1, 'manifest.json'))).toBe(true);

    const html = fs.readFileSync(path.join(out1, 'index.html'), 'utf8');
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).toContain('Content-Security-Policy');
  });

  it('refuses invalid specs with CompilerValidationError', async () => {
    const out = makeTempDir();
    await expect(compile({ gdlVersion: '1.0', identity: { id: 'bad' } }, { outDir: out })).rejects.toThrow(
      CompilerValidationError,
    );
  });

  it('enforces size budget warnings and max byte failures', async () => {
    const tpl = getTemplateById('quiz');
    const out1 = makeTempDir();
    const warnRes = await compile(tpl!.spec, { outDir: out1, warnBytes: 100 });
    expect(warnRes.warnings.some((w) => w.includes('warning threshold'))).toBe(true);

    const out2 = makeTempDir();
    await expect(compile(tpl!.spec, { outDir: out2, maxBytes: 100 })).rejects.toThrow(CompilerBudgetError);
  });
});

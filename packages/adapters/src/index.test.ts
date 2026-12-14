import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getTemplateById } from '@ai-game-factory/gdl';
import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { EXPORT_TARGETS, exportGame, rightsCheck } from './index.js';

describe('@ai-game-factory/adapters', () => {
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
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-adapters-'));
    tempDirs.push(dir);
    return dir;
  }

  it('exports ZIP packages for every target with index.html at root and telegram ready()', async () => {
    const tpl = getTemplateById('quiz')!;
    const buildDir = makeTempDir();
    fs.writeFileSync(path.join(buildDir, 'index.html'), '<html></html>');
    fs.writeFileSync(path.join(buildDir, 'runtime.js'), '// runtime');
    fs.writeFileSync(path.join(buildDir, 'game.json'), JSON.stringify(tpl.spec));
    fs.writeFileSync(path.join(buildDir, 'runtime-config.json'), '{}');

    const outDir = makeTempDir();

    for (const target of EXPORT_TARGETS) {
      const res = await exportGame({
        versionId: 'v-1',
        projectId: 'p-1',
        versionNumber: 1,
        buildDir,
        outDir,
        target,
        spec: tpl.spec,
        playUrl: 'http://localhost:8788/play/p-1/1/',
      });

      expect(fs.existsSync(res.zipPath)).toBe(true);
      expect(res.files).toContain('index.html');
      expect(res.files).toContain('platform.js');
      expect(res.files).toContain('README.txt');
      expect(res.files).toContain('listing.json');
      expect(res.files).toContain('rights.json');

      const zip = await JSZip.loadAsync(fs.readFileSync(res.zipPath));
      expect(zip.file('index.html')).not.toBeNull();
      if (target === 'telegram') {
        const shim = await zip.file('telegram-bridge.js')?.async('string');
        expect(shim).toContain('ready()');
        expect(zip.file('BOTFATHER_SETUP.md')).not.toBeNull();
      }
    }
  });

  it('triggers Poki exclusivity warning when combined with other web portals', () => {
    const tpl = getTemplateById('quiz')!;
    const notes = rightsCheck(tpl.spec, ['poki', 'itch.io']);
    expect(notes.some((n) => n.code === 'POKI_EXCLUSIVITY_WARNING')).toBe(true);
  });
});

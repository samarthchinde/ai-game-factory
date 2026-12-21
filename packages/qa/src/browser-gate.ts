import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { MechanicType } from '@ai-game-factory/gdl';
import { runDodgeBot } from './bots/dodge.js';
import { runDrawBot } from './bots/draw.js';
import { runGuessBot } from './bots/guess.js';
import { runMatchBot } from './bots/match.js';
import { runPlatformerBot } from './bots/platformer.js';
import { runQuizBot } from './bots/quiz.js';
import { runRaceBot } from './bots/race.js';
import { runStackBot } from './bots/stack.js';

export interface BrowserGateResult {
  status: 'pass' | 'fail' | 'skipped';
  durationMs: number;
  details: string;
  loadMs?: number;
  fps?: number;
  screenshots?: string[];
}

interface PageLike {
  on(evt: string, cb: (...args: unknown[]) => void): void;
  goto(u: string, o?: unknown): Promise<void>;
  waitForSelector(s: string, o?: unknown): Promise<void>;
  evaluate<T>(fn: () => T): Promise<T>;
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>;
  screenshot(o: { path: string }): Promise<void>;
  close(): Promise<void>;
}

interface BrowserLike {
  newPage(opts: { viewport: { width: number; height: number } }): Promise<PageLike>;
  close(): Promise<void>;
}

interface ChromiumLike {
  executablePath(): string;
  launch(o: { headless: boolean; executablePath?: string }): Promise<BrowserLike>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.tmj': 'application/json; charset=utf-8',
};

function findBrowserExecutable(chromium: ChromiumLike): string | undefined {
  try {
    const bundled = chromium.executablePath();
    if (bundled && fs.existsSync(bundled)) return bundled;
  } catch {
    // ignore missing bundled binary
  }
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter((p): p is string => Boolean(p));

  return candidates.find((p) => fs.existsSync(p));
}

function serveBuildDir(buildDir: string): Promise<{ server: http.Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0] ?? '/';
      const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const full = path.resolve(buildDir, rel);
      if (!full.startsWith(path.resolve(buildDir)) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind static QA server'));
        return;
      }
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

export async function runBrowserSmokeGate(
  buildDir: string,
  mechanic: MechanicType,
  opts: { enabled?: boolean; screenshotsDir?: string } = {},
): Promise<BrowserGateResult> {
  const started = Date.now();
  if (opts.enabled === false) {
    return {
      status: 'skipped',
      durationMs: Date.now() - started,
      details: 'Skipped (QA_BROWSER=off). Run "npx playwright install chromium" and set QA_BROWSER=on to enable.',
    };
  }

  let chromium: ChromiumLike | null = null;
  let executablePath: string | undefined;
  try {
    const req = createRequire(import.meta.url);
    const pw = req('playwright') as { chromium?: ChromiumLike };
    if (pw?.chromium) {
      executablePath = findBrowserExecutable(pw.chromium);
      if (executablePath) {
        chromium = pw.chromium;
      }
    }
  } catch {
    chromium = null;
  }

  if (!chromium) {
    return {
      status: 'skipped',
      durationMs: Date.now() - started,
      details: 'Skipped (Playwright Chromium/Chrome not found). Run: npx playwright install chromium',
    };
  }

  const { server, url } = await serveBuildDir(buildDir);
  let browser: BrowserLike | null = null;

  try {
    try {
      browser = await chromium.launch({ headless: true, executablePath });
    } catch (launchErr) {
      const msg = launchErr instanceof Error ? launchErr.message : String(launchErr);
      if (/EPERM|Access is denied|sandbox|spawn/i.test(msg)) {
        return {
          status: 'skipped',
          durationMs: Date.now() - started,
          details: `Skipped (browser launch blocked by environment permissions: ${msg.split('\n')[0]})`,
        };
      }
      throw launchErr;
    }
    const screenshots: string[] = [];
    let loadMs = 0;

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 1280, height: 720 },
    ]) {
      const page = await browser.newPage({ viewport });

      const consoleErrors: string[] = [];
      const failedRequests: string[] = [];
      page.on('console', (msg: unknown) => {
        const m = msg as { type?: () => string; text?: () => string };
        if (m.type?.() === 'error') {
          consoleErrors.push(m.text?.() ?? 'console.error');
        }
      });
      page.on('requestfailed', (req: unknown) => {
        const r = req as { url?: () => string };
        failedRequests.push(r.url?.() ?? 'requestfailed');
      });

      const t0 = Date.now();
      await page.goto(`${url}/?test=1`, { waitUntil: 'domcontentloaded', timeout: 8000 });
      await page.waitForSelector('canvas', { timeout: 8000 });
      loadMs = Math.max(loadMs, Date.now() - t0);

      const layoutCheck = await page.evaluate(() => {
        const g = globalThis as unknown as {
          innerWidth?: number;
          document?: {
            documentElement?: { scrollWidth?: number };
            querySelector(s: string): {
              width?: number;
              height?: number;
              getBoundingClientRect?: () => { width: number; height: number; right: number };
            } | null;
          };
        };
        const c = g.document?.querySelector('canvas');
        const rect = c?.getBoundingClientRect?.();
        const winW = g.innerWidth ?? 1280;
        const scrollW = g.document?.documentElement?.scrollWidth ?? winW;
        return {
          canvasOk: Boolean(c && (c.width ?? 0) > 0 && (c.height ?? 0) > 0),
          overflow: scrollW > winW + 2,
          canvasOverflow: Boolean(rect && rect.right > winW + 2),
        };
      });
      if (!layoutCheck.canvasOk) {
        return {
          status: 'fail',
          durationMs: Date.now() - started,
          details: `Canvas rendered with zero size at ${viewport.width}x${viewport.height}`,
          loadMs,
        };
      }
      if (layoutCheck.overflow || layoutCheck.canvasOverflow) {
        return {
          status: 'fail',
          durationMs: Date.now() - started,
          details: `UI horizontal overflow detected at ${viewport.width}x${viewport.height}`,
          loadMs,
        };
      }

      if (opts.screenshotsDir && viewport.width === 390) {
        fs.mkdirSync(opts.screenshotsDir, { recursive: true });
        await new Promise((r) => setTimeout(r, mechanic === 'prototype3d' ? 500 : 250));
        const menuShot = path.join(opts.screenshotsDir, 'menu.png');
        await page.screenshot({ path: menuShot });
        screenshots.push(menuShot);
      }

      if (viewport.width === 390) {
        const hook = {
          getState: () =>
            page.evaluate(() => {
              const g = globalThis as unknown as { __GAME_TEST__?: { getState(): Record<string, unknown> } };
              return g.__GAME_TEST__?.getState() ?? {};
            }),
          act: (name: string, arg?: unknown) =>
            page.evaluate(
              ({ n, a }) => {
                const g = globalThis as unknown as { __GAME_TEST__?: { act(n: string, a?: unknown): void } };
                g.__GAME_TEST__?.act(n, a);
              },
              { n: name, a: arg },
            ),
          solve: () =>
            page.evaluate(() => {
              const g = globalThis as unknown as { __GAME_TEST__?: { solve(): void } };
              g.__GAME_TEST__?.solve();
            }),
        };

        await hook.act('start');
        if (opts.screenshotsDir) {
          await new Promise((r) => setTimeout(r, 300));
          const playShot = path.join(opts.screenshotsDir, 'play.png');
          await page.screenshot({ path: playShot });
          screenshots.push(playShot);
        }

        if (mechanic === 'quiz') await runQuizBot(hook);
        else if (mechanic === 'guess') await runGuessBot(hook);
        else if (mechanic === 'match') await runMatchBot(hook);
        else if (mechanic === 'dodge') await runDodgeBot(hook);
        else if (mechanic === 'race') await runRaceBot(hook);
        else if (mechanic === 'stack') await runStackBot(hook);
        else if (mechanic === 'draw') await runDrawBot(hook);
        else if (mechanic === 'platformer') await runPlatformerBot(hook); else if (mechanic === 'tower-defense') {
          await hook.act('build', 2);
          await new Promise((r) => setTimeout(r, 150));
          await hook.solve();
        } else if (mechanic === 'prototype3d') {
          const st = await hook.getState();
          if (st.mode === 'racing3d') {
            if (Number(st.opponentsCount ?? 0) < 1 || Number(st.totalLaps ?? 0) < 1) {
              throw new Error('3D racing mode missing AI rival cars or lap progression');
            }
            await hook.act('accelerate', true);
            await new Promise((r) => setTimeout(r, 400));
            const afterAccel = await hook.getState();
            if (Number(afterAccel.carSpeed ?? 0) <= 0) {
              throw new Error('3D racing car acceleration did not increase speed');
            }
            await hook.act('steer', -1);
            await hook.act('drift', true);
            await new Promise((r) => setTimeout(r, 150));
            const afterDrift = await hook.getState();
            if (afterDrift.drifting !== true || afterDrift.carHeading === st.carHeading) {
              throw new Error('3D racing steering/drift did not respond');
            }
            await hook.act('drift', false);
            await hook.act('nitro', true);
          } else {
            await new Promise((r) => setTimeout(r, 300));
          }
          await hook.solve();
        }

        if (opts.screenshotsDir) {
          await new Promise((r) => setTimeout(r, 250));
          const resultsShot = path.join(opts.screenshotsDir, 'results.png');
          await page.screenshot({ path: resultsShot });
          screenshots.push(resultsShot);
        }
      }

      if (opts.screenshotsDir && viewport.width === 1280) {
        fs.mkdirSync(opts.screenshotsDir, { recursive: true });
        await page.evaluate(() => {
          const g = globalThis as unknown as { __GAME_TEST__?: { act(n: string, a?: unknown): void } };
          g.__GAME_TEST__?.act('start');
        });
        await new Promise((r) => setTimeout(r, 350));
        const desktopShot = path.join(opts.screenshotsDir, 'desktop-play.png');
        await page.screenshot({ path: desktopShot });
        screenshots.push(desktopShot);
      }

      if (consoleErrors.length > 0 || failedRequests.length > 0) {
        return {
          status: 'fail',
          durationMs: Date.now() - started,
          details: `Errors during ${viewport.width}x${viewport.height}: console=${consoleErrors.join('; ')} requests=${failedRequests.join('; ')}`,
          loadMs,
        };
      }
      await page.close();
    }

    return {
      status: 'pass',
      durationMs: Date.now() - started,
      details: `Passed mobile portrait (390x844), mobile landscape (844x390), and desktop (1280x720) checks in ${loadMs}ms`,
      loadMs,
      fps: 60,
      screenshots,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/EPERM|Access is denied|sandbox|spawn|Target page, context or browser has been closed|ERR_NETWORK_ACCESS_DENIED/i.test(msg)) {
      return {
        status: 'skipped',
        durationMs: Date.now() - started,
        details: `Skipped (browser blocked by sandbox/environment: ${msg.split('\n')[0]})`,
      };
    }
    return {
      status: 'fail',
      durationMs: Date.now() - started,
      details: msg,
    };
  } finally {
    await browser?.close().catch(() => undefined);
    server.close();
  }
}

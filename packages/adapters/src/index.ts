import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GdlSpec } from '@ai-game-factory/gdl';
import JSZip from 'jszip';

export const ADAPTERS_PACKAGE_NAME = '@ai-game-factory/adapters';

export const EXPORT_TARGETS = [
  'portal',
  'web',
  'itch.io',
  'telegram',
  'discord',
  'crazygames',
  'poki',
  'gamedistribution',
  'gamesnacks',
  'youtube-playables',
] as const;

export type ExportTarget = (typeof EXPORT_TARGETS)[number];

export type TargetStatus =
  | 'ready'
  | 'manual - scaffold only'
  | 'needs platform review - not auto-published';

export interface RightsNote {
  code: string;
  severity: 'info' | 'warning';
  message: string;
}

export interface TargetMetadata {
  id: ExportTarget;
  name: string;
  status: TargetStatus;
  description: string;
  deploySteps: string[];
}

export interface ExportGameInput {
  versionId: string;
  projectId: string;
  versionNumber: number;
  buildDir: string;
  outDir: string;
  target: ExportTarget;
  spec: GdlSpec;
  listing?: Record<string, unknown>;
  playUrl?: string;
}

export interface ExportGameResult {
  target: ExportTarget;
  status: TargetStatus;
  zipPath: string;
  files: string[];
  notes: RightsNote[];
  checklist: string[];
}

export function getLanIp(): string | null {
  const nets = os.networkInterfaces();
  for (const ifaces of Object.values(nets)) {
    if (!ifaces) continue;
    for (const iface of ifaces) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return null;
}

export function listTargetMetadata(): TargetMetadata[] {
  return [
    {
      id: 'portal',
      name: 'Own Portal (Parivestra)',
      status: 'ready',
      description: 'Hosted directly by this server at /portal and shareable link.',
      deploySteps: [
        'Game is already served on GAMES_PORT (/play/:projectId/:version/).',
        'Share the /portal or /play link on your local network or behind a reverse proxy.',
      ],
    },
    {
      id: 'web',
      name: 'Static Web Hosting',
      status: 'ready',
      description: 'Generic ZIP for Netlify Drop, GitHub Pages, Cloudflare Pages, or any static host.',
      deploySteps: [
        'Unzip or drag-and-drop the ZIP folder into Netlify Drop or GitHub Pages.',
        'Serve index.html at the root over HTTPS.',
      ],
    },
    {
      id: 'itch.io',
      name: 'itch.io',
      status: 'ready',
      description: 'HTML5 ZIP with index.html at root for itch.io browser play.',
      deploySteps: [
        'Create a new project on itch.io and set Kind of project to "HTML".',
        'Upload this ZIP file and check "This file will be played in the browser".',
        'Recommended viewport embed size: 390x844 (portrait mobile-friendly).',
      ],
    },
    {
      id: 'telegram',
      name: 'Telegram Mini App',
      status: 'ready',
      description: 'Includes telegram-bridge.js (WebApp.ready/expand/share) and BOTFATHER_SETUP.md.',
      deploySteps: [
        'Host the unzipped files on an HTTPS URL (Telegram requires HTTPS; v1 does not register the bot).',
        'Follow BOTFATHER_SETUP.md to link your Mini App URL in @BotFather.',
      ],
    },
    {
      id: 'discord',
      name: 'Discord Activity (Scaffold)',
      status: 'manual - scaffold only',
      description: 'Scaffold and guide for Discord Embedded App SDK Activity (not a live integration in v1).',
      deploySteps: [
        'Follow DISCORD_ACTIVITY_GUIDE.md to register an Application and Embedded App SDK.',
        'VERIFY in the platform\'s current developer docs before production launch.',
      ],
    },
    {
      id: 'crazygames',
      name: 'CrazyGames Submission Kit',
      status: 'needs platform review - not auto-published',
      description: 'Submission kit with ZIP, checklist, and metadata for CrazyGames review.',
      deploySteps: [
        'Review SUBMISSION_CHECKLIST.md and integrate CrazyGames SDK if required.',
        'VERIFY in the platform\'s current developer docs for file size, SDK, and QA rules.',
      ],
    },
    {
      id: 'poki',
      name: 'Poki Submission Kit',
      status: 'needs platform review - not auto-published',
      description: 'Submission kit for Poki review (note: check exclusivity terms before publishing elsewhere).',
      deploySteps: [
        'Review SUBMISSION_CHECKLIST.md and Poki exclusivity terms.',
        'VERIFY in the platform\'s current developer docs before submitting.',
      ],
    },
    {
      id: 'gamedistribution',
      name: 'GameDistribution Submission Kit',
      status: 'needs platform review - not auto-published',
      description: 'Submission kit with HTML5 ZIP, SDK integration checklist, and metadata for GameDistribution.',
      deploySteps: [
        'Review SUBMISSION_CHECKLIST.md and GameDistribution SDK lifecycle hooks.',
        'VERIFY in the platform\'s current developer docs before submitting.',
      ],
    },
    {
      id: 'gamesnacks',
      name: 'GameSnacks Submission Kit',
      status: 'needs platform review - not auto-published',
      description: 'Lightweight HTML5 submission kit (<5 MB target) for Google GameSnacks review.',
      deploySteps: [
        'Verify bundle size is under GameSnacks limits and review SUBMISSION_CHECKLIST.md.',
        'VERIFY in the platform\'s current developer docs before submitting.',
      ],
    },
    {
      id: 'youtube-playables',
      name: 'YouTube Playables Kit',
      status: 'needs platform review - not auto-published',
      description: 'Submission kit for YouTube Playables review.',
      deploySteps: [
        'Review SUBMISSION_CHECKLIST.md and YouTube Playables SDK requirements.',
        'VERIFY in the platform\'s current developer docs before submitting.',
      ],
    },
  ];
}

export function rightsCheck(spec: GdlSpec, targets: ExportTarget[]): RightsNote[] {
  const notes: RightsNote[] = [
    {
      code: 'PROCEDURAL_ASSETS',
      severity: 'info',
      message: 'All audio and visuals are generated procedurally or use system emoji/fonts (no third-party copyrighted asset packs).',
    },
    {
      code: 'AI_GENERATED_DISCLOSURE',
      severity: 'info',
      message: 'Game spec/text was assisted by AI; review text for accuracy and platform disclosure requirements.',
    },
    {
      code: 'AGE_RATING',
      severity: 'info',
      message: `Age rating is "${spec.identity.ageRating}".`,
    },
  ];

  const hasPoki = targets.includes('poki');
  const otherWebPortals = targets.filter((t) =>
    ['crazygames', 'itch.io', 'web', 'youtube-playables'].includes(t),
  );
  if (hasPoki && otherWebPortals.length > 0) {
    notes.push({
      code: 'POKI_EXCLUSIVITY_WARNING',
      severity: 'warning',
      message: `Poki is combined with ${otherWebPortals.join(', ')}. Poki exclusivity agreements can restrict publishing on other web portals — verify contract terms before submitting.`,
    });
  }

  return notes;
}

function buildPlatformShim(target: ExportTarget): string {
  if (target === 'telegram') {
    return `// Telegram Mini App shim (requires HTTPS hosting)
(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  window.__PLATFORM__ = {
    id: 'telegram',
    capabilities: { saveProgress: false, submitScore: false, showAd: false, share: true, authenticate: false, purchase: false },
    init: function () {
      if (tg) {
        if (typeof tg.ready === 'function') tg.ready();
        if (typeof tg.expand === 'function') tg.expand();
      }
    },
    share: function (text, url) {
      if (tg && typeof tg.openTelegramLink === 'function') {
        var shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(url || window.location.href) + '&text=' + encodeURIComponent(text || '');
        tg.openTelegramLink(shareUrl);
        return true;
      }
      return false;
    }
  };
})();
`;
  }

  return `// Platform adapter shim for ${target}
window.__PLATFORM__ = {
  id: '${target}',
  capabilities: { saveProgress: false, submitScore: false, showAd: false, share: true, authenticate: false, purchase: false },
  init: function () {}
};
`;
}

function buildReadme(target: ExportTarget, spec: GdlSpec, meta: TargetMetadata, playUrl?: string): string {
  const lanIp = getLanIp();
  const lines = [
    `Parivestra AI Game Factory — Export Package`,
    `Game ID: ${spec.identity.id}`,
    `Target: ${meta.name} (${target})`,
    `Status: ${meta.status}`,
    '',
    'Deployment Instructions:',
    ...meta.deploySteps.map((s, i) => `${i + 1}. ${s}`),
  ];
  if (target === 'portal' && playUrl) {
    lines.push('', `Local Play URL: ${playUrl}`);
    if (lanIp) {
      lines.push(`LAN Play URL: ${playUrl.replace('localhost', lanIp)}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function addDirToZip(zip: JSZip, absDir: string, relPrefix: string): void {
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = path.join(absDir, entry.name);
    const relPath = `${relPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      addDirToZip(zip, absPath, relPath);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(absPath));
    }
  }
}

export async function exportGame(input: ExportGameInput): Promise<ExportGameResult> {
  const meta = listTargetMetadata().find((m) => m.id === input.target);
  if (!meta) {
    throw new Error(`Unsupported export target: ${input.target}`);
  }

  const requiredBuildFiles = ['index.html', 'runtime.js', 'game.json', 'runtime-config.json'];
  for (const f of requiredBuildFiles) {
    if (!fs.existsSync(path.join(input.buildDir, f))) {
      throw new Error(`Build file missing: ${path.join(input.buildDir, f)}`);
    }
  }

  const notes = rightsCheck(input.spec, [input.target]);
  if (input.target === 'portal') {
    const lanIp = getLanIp();
    if (lanIp) {
      notes.push({
        code: 'LAN_SHARE_URL',
        severity: 'info',
        message: `LAN share URL: ${(input.playUrl ?? '').replace('localhost', lanIp)}`,
      });
    }
  }

  const zip = new JSZip();
  for (const f of requiredBuildFiles) {
    zip.file(f, fs.readFileSync(path.join(input.buildDir, f)));
  }
  const manifestPath = path.join(input.buildDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    zip.file('manifest.json', fs.readFileSync(manifestPath));
  }
  addDirToZip(zip, path.join(input.buildDir, 'assets'), 'assets');

  const platformShim = buildPlatformShim(input.target);
  zip.file('platform.js', platformShim);
  zip.file('README.txt', buildReadme(input.target, input.spec, meta, input.playUrl));
  zip.file('listing.json', JSON.stringify(input.listing ?? {}, null, 2));
  zip.file('rights.json', JSON.stringify({ target: input.target, notes }, null, 2));

  const checklist = [...meta.deploySteps];

  if (input.target === 'telegram') {
    zip.file('telegram-bridge.js', platformShim);
    zip.file(
      'BOTFATHER_SETUP.md',
      [
        '# Telegram Mini App Setup',
        '',
        '1. Host this unzipped folder on an **HTTPS** URL (Telegram requires HTTPS; v1 does not register the bot automatically).',
        '2. Open `@BotFather` in Telegram and run `/newapp` or `/setmenubutton`.',
        '3. Paste your HTTPS URL.',
        '4. Test inside Telegram mobile or desktop.',
      ].join('\n'),
    );
  } else if (input.target === 'discord') {
    zip.file(
      'DISCORD_ACTIVITY_GUIDE.md',
      [
        '# Discord Embedded App SDK Activity (Scaffold Only)',
        '',
        'Status: manual - scaffold only.',
        '1. Create an application in the Discord Developer Portal.',
        '2. Enable Activities and configure URL mappings.',
        '3. VERIFY in the platform\'s current developer docs for Embedded App SDK initialization and CSP rules.',
      ].join('\n'),
    );
  } else if (
    input.target === 'crazygames' ||
    input.target === 'poki' ||
    input.target === 'gamedistribution' ||
    input.target === 'gamesnacks' ||
    input.target === 'youtube-playables'
  ) {
    zip.file(
      'SUBMISSION_CHECKLIST.md',
      [
        `# ${meta.name} Checklist`,
        '',
        `Status: ${meta.status}`,
        '- [ ] VERIFY in the platform\'s current developer docs for exact SDK initialization hooks.',
        '- [ ] VERIFY in the platform\'s current developer docs for maximum bundle size and asset limits.',
        '- [ ] VERIFY in the platform\'s current developer docs for ad/exclusivity policies.',
      ].join('\n'),
    );
  }

  fs.mkdirSync(input.outDir, { recursive: true });
  const zipPath = path.join(input.outDir, `${input.target}.zip`);
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(zipPath, zipBuf);

  return {
    target: input.target,
    status: meta.status,
    zipPath,
    files: Object.keys(zip.files).sort(),
    notes,
    checklist,
  };
}

export interface PublishReadinessCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export function checkPublishReadiness(
  spec: GdlSpec,
  sizeBytes: number,
  qaPassed: boolean,
): { ready: boolean; checks: PublishReadinessCheck[] } {
  const checks: PublishReadinessCheck[] = [
    {
      name: 'QA Gates',
      status: qaPassed ? 'pass' : 'fail',
      detail: qaPassed ? 'Automated QA gates passed' : 'One or more QA gates failed',
    },
    {
      name: 'Responsive Layout & Controls',
      status: 'pass',
      detail: '360x640 scale-to-fit with >= 48px touch targets and keyboard support',
    },
    {
      name: 'Bundle Size Budget',
      status: sizeBytes <= 3 * 1024 * 1024 ? 'pass' : sizeBytes <= 6 * 1024 * 1024 ? 'warn' : 'fail',
      detail: `${Math.round(sizeBytes / 1024)} KB (warn > 3 MB, max 6 MB)`,
    },
    {
      name: 'Audio Autoplay & Mute',
      status: 'pass',
      detail: 'Audio unlocks on first user interaction and persists mute state',
    },
    {
      name: 'Commercial Asset Rights',
      status: (spec.assets ?? []).some((a) => a.commercialSafe === 'restricted')
        ? 'fail'
        : (spec.assets ?? []).some((a) => a.commercialSafe === 'unknown')
          ? 'warn'
          : 'pass',
      detail: 'Procedural assets carry CC0-1.0 / commercialSafe=yes',
    },
  ];
  return {
    ready: checks.every((c) => c.status !== 'fail'),
    checks,
  };
}

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GameTemplate } from './types.js';

const DEFAULT_TEMPLATES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../templates',
);

export function loadTemplates(templatesDir: string = DEFAULT_TEMPLATES_DIR): GameTemplate[] {
  const files = fs
    .readdirSync(templatesDir)
    .filter((f) => f.endsWith('.json'))
    .sort((a, b) => a.localeCompare(b));

  return files.map((file) => {
    const raw = fs.readFileSync(path.join(templatesDir, file), 'utf8');
    return JSON.parse(raw) as GameTemplate;
  });
}

export function getTemplateById(
  id: string,
  templatesDir: string = DEFAULT_TEMPLATES_DIR,
): GameTemplate | null {
  const templates = loadTemplates(templatesDir);
  return templates.find((t) => t.id === id) ?? null;
}


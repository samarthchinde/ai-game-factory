import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_BLOCKLIST_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../data/blocklist.json',
);

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4}/;

export interface SafetyCheckResult {
  ok: boolean;
  reasons: string[];
}

function loadBlockedTerms(blocklistPath: string = DEFAULT_BLOCKLIST_PATH): string[] {
  if (!fs.existsSync(blocklistPath)) {
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(blocklistPath, 'utf8')) as { blockedTerms?: string[] };
  return Array.isArray(parsed.blockedTerms) ? parsed.blockedTerms : [];
}

function collectStrings(val: unknown, out: string[]): void {
  if (typeof val === 'string') {
    if (!val.startsWith('data:image/') && !val.startsWith('data:model/')) {
      out.push(val);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      collectStrings(item, out);
    }
    return;
  }
  if (val !== null && typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      if (k === 'sha256' || k === 'storageKey' || k === 'dataUri') continue;
      collectStrings(v, out);
    }
  }
}

export function checkTextSafety(text: string): SafetyCheckResult {
  const reasons: string[] = [];
  const lower = text.toLowerCase();
  const terms = loadBlockedTerms();

  for (const term of terms) {
    const clean = term.trim().toLowerCase();
    if (!clean) continue;
    if (lower.includes(clean)) {
      reasons.push(`Blocked content term detected ("${term}")`);
    }
  }

  if (EMAIL_RE.test(text)) {
    reasons.push('Personal email address pattern detected');
  }
  // Avoid false positives on short numbers like years or scores; require >= 10 digits
  const digitsOnly = text.replace(/\D/g, '');
  if (digitsOnly.length >= 10 && PHONE_RE.test(text)) {
    reasons.push('Phone number pattern detected');
  }

  return {
    ok: reasons.length === 0,
    reasons,
  };
}

export function checkSpecSafety(spec: unknown): SafetyCheckResult {
  const strings: string[] = [];
  collectStrings(spec, strings);
  const combined = strings.join('\n');
  return checkTextSafety(combined);
}


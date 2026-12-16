import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildContentPrompt,
  buildDistributionPrompt,
  buildPlanPrompt,
  buildReviewPrompt,
  buildThemePrompt,
  LLMRouter,
  MockProvider,
  OpenAICompatibleProvider,
} from '../packages/llm/dist/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const EVAL_PROMPTS = [
  'A two-minute quiz where students guess Indian cities',
  'Space planets trivia quiz for middle schoolers',
  'Guess the Bollywood movie from 3 progressive clues',
  'Match famous world monuments to their countries',
  'Cat dodging falling spicy street food items',
  'Stack colourful blocks into a skyline tower',
  'Solo sketch challenge with 5 monsoon words',
  'Bilingual English and Hindi quiz about Indian rivers',
  'Quick math multiplication quiz for 10 year olds',
  'Guess the musical instrument from sound and origin clues',
];

function parseArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

async function main() {
  const mainModelArg = parseArg('--main-model=');
  const useMock = process.argv.includes('--mock') || (process.env.LLM_PROVIDER || 'mock') === 'mock';

  const mainProvider = useMock
    ? new MockProvider({ model: mainModelArg || 'mock-qwen3.5' })
    : new OpenAICompatibleProvider({
        baseUrl: process.env.LLM_MAIN_URL || 'http://localhost:11434/v1',
        model: mainModelArg || process.env.LLM_MAIN_MODEL || 'qwen3.5:4b',
        apiKey: process.env.LLM_MAIN_KEY || '',
        timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 120000),
      });

  const router = new LLMRouter({
    main: mainProvider,
    concurrency: Number(process.env.LLM_CONCURRENCY || 1),
  });

  const stats = {
    plan: { total: 0, ok: 0, attempts: 0, latencyMs: 0, failures: [] },
    content: { total: 0, ok: 0, attempts: 0, latencyMs: 0, failures: [] },
    theme: { total: 0, ok: 0, attempts: 0, latencyMs: 0, failures: [] },
    review: { total: 0, ok: 0, attempts: 0, latencyMs: 0, failures: [] },
    distribution: { total: 0, ok: 0, attempts: 0, latencyMs: 0, failures: [] },
  };

  for (const prompt of EVAL_PROMPTS) {
    // Plan
    stats.plan.total += 1;
    let planData = { title: 'Sample Game', mechanic: 'quiz', themeDirection: 'bright', itemCount: 5, tone: 'playful' };
    try {
      const p = buildPlanPrompt(prompt);
      const res = await router.callJSON({
        task: 'plan',
        system: p.system,
        user: p.user,
        maxTokens: p.maxTokens,
        validate: (v) =>
          v && typeof v === 'object' && 'title' in v && 'mechanic' in v
            ? { ok: true, data: v }
            : { ok: false, issues: ['Missing title or mechanic'] },
      });
      stats.plan.ok += 1;
      stats.plan.attempts += res.attempts;
      stats.plan.latencyMs += res.latencyMs;
      planData = res.data;
    } catch (err) {
      stats.plan.failures.push(err instanceof Error ? err.message : String(err));
    }

    // Content
    stats.content.total += 1;
    try {
      const c = buildContentPrompt(planData.mechanic || 'quiz', planData.title, prompt, planData.itemCount || 5);
      const res = await router.callJSON({
        task: 'content',
        system: c.system,
        user: c.user,
        maxTokens: c.maxTokens,
        validate: (v) =>
          v && typeof v === 'object' && 'params' in v
            ? { ok: true, data: v }
            : { ok: false, issues: ['Missing params object'] },
      });
      stats.content.ok += 1;
      stats.content.attempts += res.attempts;
      stats.content.latencyMs += res.latencyMs;
    } catch (err) {
      stats.content.failures.push(err instanceof Error ? err.message : String(err));
    }

    // Theme
    stats.theme.total += 1;
    try {
      const t = buildThemePrompt(planData.title, planData.themeDirection || 'playful', planData.tone || 'playful');
      const res = await router.callJSON({
        task: 'theme',
        system: t.system,
        user: t.user,
        maxTokens: t.maxTokens,
        validate: (v) =>
          v && typeof v === 'object' && 'palette' in v
            ? { ok: true, data: v }
            : { ok: false, issues: ['Missing palette'] },
      });
      stats.theme.ok += 1;
      stats.theme.attempts += res.attempts;
      stats.theme.latencyMs += res.latencyMs;
    } catch (err) {
      stats.theme.failures.push(err instanceof Error ? err.message : String(err));
    }

    // Review
    stats.review.total += 1;
    try {
      const r = buildReviewPrompt(JSON.stringify(planData));
      const res = await router.callJSON({
        task: 'review',
        system: r.system,
        user: r.user,
        maxTokens: r.maxTokens,
        validate: (v) =>
          v && typeof v === 'object' && 'score' in v
            ? { ok: true, data: v }
            : { ok: false, issues: ['Missing score'] },
      });
      stats.review.ok += 1;
      stats.review.attempts += res.attempts;
      stats.review.latencyMs += res.latencyMs;
    } catch (err) {
      stats.review.failures.push(err instanceof Error ? err.message : String(err));
    }

    // Distribution
    stats.distribution.total += 1;
    try {
      const d = buildDistributionPrompt(planData.title, prompt);
      const res = await router.callJSON({
        task: 'distribution',
        system: d.system,
        user: d.user,
        maxTokens: d.maxTokens,
        validate: (v) =>
          v && typeof v === 'object' && 'titleOptions' in v
            ? { ok: true, data: v }
            : { ok: false, issues: ['Missing titleOptions'] },
      });
      stats.distribution.ok += 1;
      stats.distribution.attempts += res.attempts;
      stats.distribution.latencyMs += res.latencyMs;
    } catch (err) {
      stats.distribution.failures.push(err instanceof Error ? err.message : String(err));
    }
  }

  const rows = Object.entries(stats).map(([task, s]) => ({
    task,
    validPct: `${Math.round((s.ok / s.total) * 100)}%`,
    avgAttempts: s.ok > 0 ? (s.attempts / s.ok).toFixed(2) : '-',
    avgLatencyMs: s.ok > 0 ? Math.round(s.latencyMs / s.ok) : '-',
    sampleFailure: s.failures[0] || '',
  }));

  console.log(`\nLLM Eval (${mainProvider.id} / ${mainProvider.model}) — ${EVAL_PROMPTS.length} prompts`);
  console.table(rows);

  const evalDir = path.join(rootDir, 'data', 'eval');
  fs.mkdirSync(evalDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(evalDir, `${ts}.json`);
  fs.writeFileSync(outPath, JSON.stringify({ model: mainProvider.model, rows, stats }, null, 2));
  console.log(`Saved report to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


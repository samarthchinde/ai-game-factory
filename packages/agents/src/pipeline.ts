import path from 'node:path';
import { compile } from '@ai-game-factory/compiler';
import { GameFactory3AAdapter } from '@ai-game-factory/gamefactory-3a';
import {
  getTemplateById,
  mergePartialSpec,
  normalizeSpec,
  validateSpec,
  type ArtStyle,
  type GdlSpec,
  type MechanicType,
  type Prototype3DSpec,
} from '@ai-game-factory/gdl';
import {
  buildDistributionPrompt,
  buildPlanPrompt,
  buildReviewPrompt,
  type LLMRouter,
} from '@ai-game-factory/llm';
import { checkTextSafety, runGates } from '@ai-game-factory/qa';
import { runArtAndUIPolishAgent, type ArtUIOutput } from './specialists/art-ui-agent.js';
import { resolveDataDir } from './assets/paths.js';
import { runAudioAndAnimationAgent, type AudioAnimationOutput } from './specialists/audio-animation-agent.js';
import { runGameplayPolishAgent } from './specialists/gameplay-polish-agent.js';
import { extractFallbackTitle } from './title.js';
import type { DirectorPlan, GenerationPipelineInput, PipelineCallbacks } from './types.js';

export class PromptRejectedError extends Error {
  public readonly code = 'PROMPT_REJECTED';
  constructor(reasons: string[]) {
    super(`Prompt rejected by safety moderation: ${reasons.join('; ')}`);
    this.name = 'PromptRejectedError';
  }
}

export class JobCancelledError extends Error {
  constructor() {
    super('Job was cancelled');
    this.name = 'JobCancelledError';
  }
}

function checkCancelled(cb: PipelineCallbacks): void {
  if (cb.isCancelled()) {
    throw new JobCancelledError();
  }
}

function slugifyTitle(title: string): string {
  const s = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s.length >= 2 ? s : 'ai-game';
}

function assembleSpecObject(input: {
  plan: DirectorPlan;
  contentPart: { params: Record<string, unknown>; content?: Record<string, unknown> };
  themePart: ArtUIOutput;
  audioPart: AudioAnimationOutput;
  translations?: Record<string, Record<string, unknown>>;
}): unknown {
  const { plan, contentPart, themePart, audioPart, translations } = input;
  const primaryLocale = plan.locales[0] ?? 'en';

  const titleMap: Record<string, string> = { [primaryLocale]: plan.title };
  const descMap: Record<string, string> = {
    [primaryLocale]: `${plan.title} — designed for ${plan.audience}.`,
  };
  const shareMap: Record<string, string> = {
    [primaryLocale]: `I just played ${plan.title}! Can you beat my score?`,
  };

  if (translations) {
    for (const [loc, tr] of Object.entries(translations)) {
      if (typeof tr.title === 'string' && tr.title.trim()) titleMap[loc] = tr.title.trim();
      if (typeof tr.description === 'string' && tr.description.trim()) descMap[loc] = tr.description.trim();
      if (typeof tr.shareText === 'string' && tr.shareText.trim()) shareMap[loc] = tr.shareText.trim();
    }
  }

  const content = structuredClone(contentPart.content ?? {});
  if (translations && plan.mechanic === 'quiz' && Array.isArray(content.questions)) {
    for (const [loc, tr] of Object.entries(translations)) {
      const items = Array.isArray(tr.items) ? (tr.items as Array<Record<string, unknown>>) : [];
      content.questions = (content.questions as Array<Record<string, unknown>>).map((q, idx) => {
        const tq = items[idx];
        const nextPrompt =
          typeof q.prompt === 'string' ? { [primaryLocale]: q.prompt } : { ...(q.prompt as Record<string, string>) };
        if (tq && typeof tq.prompt === 'string') {
          nextPrompt[loc] = tq.prompt;
        }
        const rawOpts = Array.isArray(q.options) ? q.options : [];
        const tOpts = tq && Array.isArray(tq.options) ? (tq.options as string[]) : [];
        const nextOpts = rawOpts.map((opt, oIdx) => {
          const base =
            typeof opt === 'string' ? { [primaryLocale]: opt } : { ...(opt as Record<string, string>) };
          if (typeof tOpts[oIdx] === 'string') {
            base[loc] = tOpts[oIdx]!;
          }
          return base;
        });
        return { ...q, prompt: nextPrompt, options: nextOpts };
      });
    }
  }

  const spec: Record<string, unknown> = {
    gdlVersion: '1.0',
    gameType: plan.gameType,
    identity: {
      id: slugifyTitle(plan.title),
      title: titleMap,
      description: descMap,
      locales: plan.locales,
      ageRating: 'all',
    },
    mechanic: {
      type: plan.mechanic,
      params: contentPart.params,
    },
    scoring: {
      pointsPerCorrect: 100,
      timeBonus: 20,
      streakBonus: 25,
    },
    input:
      plan.mechanic === 'dodge' ||
      plan.mechanic === 'race' ||
      plan.mechanic === 'platformer' ||
      plan.mechanic === 'draw' ||
      plan.mechanic === 'prototype3d'
        ? ['move', 'action', 'tap']
        : ['tap'],
    theme: {
      palette: themePart.palette,
      fontFamily: themePart.fontFamily,
      emoji: themePart.emoji,
      artStyle: themePart.artStyle,
      backgroundStyle: themePart.backgroundStyle,
      animations: {
        ...themePart.animations,
        ...(audioPart.animationIntensity ? { intensity: audioPart.animationIntensity } : {}),
        ...(audioPart.animationDesign ? { design: audioPart.animationDesign } : {}),
      },
    },
    audio: {
      preset: audioPart.preset,
      sfxVolume: audioPart.sfxVolume,
      music: audioPart.music,
      ...(audioPart.design ? { design: audioPart.design } : {}),
    },
    ui: {
      subtitle: `${plan.mechanic.toUpperCase()} · ${plan.artStyle.toUpperCase()}`,
      controlsHint: (
        plan.controls ||
        (plan.mechanic === 'platformer'
          ? `Arrow Keys / A,D to Move · Space to Jump${contentPart.params.combatEnabled ? ' · F / ATK to Attack' : ''}`
          : 'Arrow Keys / Touch to Play')
      ).slice(0, 220),
      hud: {
        showScore: true,
        showLives: plan.mechanic === 'platformer' || plan.mechanic === 'dodge' || plan.mechanic === 'race' || plan.mechanic === 'tower-defense',
        showLevel: plan.mechanic === 'platformer' || plan.mechanic === 'race' || plan.mechanic === 'quiz' || plan.mechanic === 'guess' || plan.mechanic === 'stack',
        showTimer: plan.mechanic === 'quiz' || plan.mechanic === 'match' || plan.mechanic === 'draw',
        showCollectibles: plan.mechanic === 'platformer',
        objectiveText: (plan.coreLoop || 'Complete the objective and set a high score!').slice(0, 180),
      },
    },
    strings: {},
    social: {
      scorecard: true,
      shareText: shareMap,
    },
    monetisation: { adMoments: [] },
    distribution: { targets: ['portal', 'web'] },
    assets: [...themePart.assets, ...audioPart.assets],
  };

  if (
    plan.mechanic !== 'dodge' &&
    plan.mechanic !== 'race' &&
    plan.mechanic !== 'stack' &&
    plan.mechanic !== 'platformer' &&
    plan.mechanic !== 'tower-defense' &&
    plan.mechanic !== 'prototype3d'
  ) {
    spec.content = content;
  }

  return spec;
}

export async function runGenerationPipeline(input: GenerationPipelineInput): Promise<{
  versionId: string;
  versionNumber: number;
  buildId: string;
}> {
  const { callbacks: cb, router } = input;

  // Template fast-path (no LLM needed)
  if (input.templateId) {
    const tpl = getTemplateById(input.templateId);
    if (!tpl) {
      throw new Error(`Template "${input.templateId}" not found`);
    }
    const skip = (name: string, reason: string) => {
      if (cb.onStepSkip) cb.onStepSkip(name, reason);
      else cb.onStepComplete(name, 1, { skipped: true, reason });
    };
    skip('moderate_prompt', 'Pre-validated starter template');

    cb.onStepStart('director', 1);
    cb.onStepComplete('director', 1, { templateId: tpl.id, mechanic: tpl.mechanic });
    skip('content', 'Loaded from starter template');
    skip('theme', 'Loaded from starter template');
    skip('translate', 'Loaded from starter template');
    skip('assemble', 'Loaded from starter template');

    cb.onStepStart('save_version', 1);
    const saved = cb.saveVersion({ spec: tpl.spec, source: 'template' });
    cb.updateProject({ name: tpl.name, status: 'building' });
    cb.onStepComplete('save_version', 1, { versionNumber: saved.number });

    cb.onStepStart('compile', 1);
    const buildDir = path.join(input.buildsDir, input.projectId, String(saved.number));
    const compiled = await compile(tpl.spec, {
      outDir: buildDir,
      versionId: saved.id,
      analyticsUrl: `${input.publicBaseUrl.replace(/\/+$/, '')}/api/events`,
    });
    const build = cb.saveBuild({
      versionId: saved.id,
      path: buildDir,
      hash: compiled.hash,
      sizeBytes: compiled.sizeBytes,
      status: 'built',
    });
    cb.onStepComplete('compile', 1, { hash: compiled.hash, sizeBytes: compiled.sizeBytes });

    cb.onStepStart('qa_gates', 1);
    const qaReport = await runGates(buildDir, tpl.spec, { browser: input.qaBrowser });
    cb.saveQaReport({ buildId: build.id, passed: qaReport.passed, report: qaReport });
    if (qaReport.passed) {
      cb.onStepComplete('qa_gates', 1, { passed: true, qualityScore: qaReport.qualityScore });
    } else {
      cb.onStepWarn('qa_gates', 1, { passed: false, qualityScore: qaReport.qualityScore });
    }
    skip('review', 'Starter template — AI review skipped');
    skip('distribution_copy', 'Starter template — listing skipped');

    cb.onStepStart('done', 1);
    cb.updateProject({ status: 'ready_for_review' });
    cb.onStepComplete('done', 1, { versionNumber: saved.number });

    return { versionId: saved.id, versionNumber: saved.number, buildId: build.id };
  }

  const prompt = input.prompt ?? '';

  // 1. moderate_prompt
  checkCancelled(cb);
  cb.onStepStart('moderate_prompt', 1);
  const safety = checkTextSafety(prompt);
  if (!safety.ok) {
    cb.onStepFail('moderate_prompt', 1, { code: 'PROMPT_REJECTED', reasons: safety.reasons });
    throw new PromptRejectedError(safety.reasons);
  }
  cb.onStepComplete('moderate_prompt', 1, { ok: true });

  // 2. director
  checkCancelled(cb);
  cb.onStepStart('director', 1);
  const requestedGameType = input.options?.gameType ?? 'auto';
  const requestedArtStyle = input.options?.artStyle;
  const hasExplicitArtStyle = Boolean(requestedArtStyle && requestedArtStyle !== 'auto');
  const forcedDifficulty = input.options?.difficulty ?? 'medium';
  const planPrompt = buildPlanPrompt(prompt, {
    mechanic: requestedGameType === '3d-prototype' ? 'prototype3d' : input.options?.mechanic,
    gameType: requestedGameType,
    artStyle: requestedArtStyle,
    locales: input.options?.locales,
    audience: input.options?.audience,
  });
  const planRes = await router.callJSON<DirectorPlan>({
    jobId: input.jobId,
    task: 'plan',
    system: planPrompt.system,
    user: planPrompt.user,
    maxTokens: planPrompt.maxTokens,
    validate: (v: unknown) => {
      if (!v || typeof v !== 'object') return { ok: false, issues: ['Expected object'] };
      const obj = v as Record<string, unknown>;
      const validMechs: MechanicType[] = [
        'quiz',
        'guess',
        'match',
        'dodge',
        'race',
        'stack',
        'draw',
        'platformer',
        'tower-defense',
        'prototype3d',
      ];
      const issues: string[] = [];
      if (typeof obj.title !== 'string' || !obj.title.trim()) issues.push('title must be non-empty string');
      if (typeof obj.mechanic !== 'string' || !validMechs.includes(obj.mechanic as MechanicType)) {
        issues.push('mechanic must be one of quiz, guess, match, dodge, race, stack, draw, platformer, tower-defense, prototype3d');
      }
      if (issues.length > 0) return { ok: false, issues };

      const llmGameType = obj.gameType === '3d-prototype' ? '3d-prototype' : '2d';
      const resolvedGameType =
        requestedGameType === '3d-prototype'
          ? '3d-prototype'
          : requestedGameType === '2d'
            ? '2d'
            : obj.mechanic === 'prototype3d'
              ? '3d-prototype'
              : llmGameType;

      const forcedMech: MechanicType =
        resolvedGameType === '3d-prototype'
          ? 'prototype3d'
          : input.options?.mechanic && input.options.mechanic !== 'auto'
            ? input.options.mechanic
            : (obj.mechanic as MechanicType);
      const forcedLocales =
        input.options?.locales && input.options.locales.length > 0
          ? input.options.locales
          : Array.isArray(obj.locales) && obj.locales.length > 0
            ? (obj.locales as string[])
            : ['en'];

      const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
      const safeTitle =
        input.options?.title?.trim() ||
        (rawTitle.length >= 2 && rawTitle.length <= 65 ? rawTitle : extractFallbackTitle(prompt));

      const validArtStyles: ArtStyle[] = ['cartoon', 'pixel', 'minimalist', 'fantasy', 'futuristic', 'casual'];
      const rawThemeText = `${typeof obj.themeDirection === 'string' ? obj.themeDirection : ''} ${prompt}`.toLowerCase();
      const inferredFromTheme: ArtStyle = /\b(neon|cyber|cyberpunk|sci-fi|futuristic|space|drone|robot)\b/.test(rawThemeText)
        ? 'futuristic'
        : /\b(pixel|retro|8-bit|zombie|apocalyp|post-apocalyp|graveyard)\b/.test(rawThemeText)
          ? 'pixel'
          : /\b(fantasy|temple|crystal|magic|dungeon|medieval|jungle|adventure)\b/.test(rawThemeText)
            ? 'fantasy'
            : /\b(minimal|minimalist|clean|zen)\b/.test(rawThemeText)
              ? 'minimalist'
              : 'cartoon';
      const llmArtStyle =
        typeof obj.artStyle === 'string' && validArtStyles.includes(obj.artStyle as ArtStyle)
          ? (obj.artStyle as ArtStyle)
          : inferredFromTheme;
      const resolvedArtStyle: ArtStyle = hasExplicitArtStyle
        ? (requestedArtStyle as ArtStyle)
        : llmArtStyle;

      return {
        ok: true,
        data: {
          title: safeTitle,
          mechanic: forcedMech,
          gameType: forcedMech === 'prototype3d' ? '3d-prototype' : resolvedGameType,
          audience: typeof obj.audience === 'string' ? obj.audience : 'all ages',
          locales: forcedLocales,
          difficulty: forcedDifficulty,
          artStyle: resolvedArtStyle,
          themeDirection: typeof obj.themeDirection === 'string' ? obj.themeDirection : 'vibrant arcade',
          itemCount: typeof obj.itemCount === 'number' ? Math.max(5, Math.min(15, Math.round(obj.itemCount))) : 5,
          tone: typeof obj.tone === 'string' ? obj.tone : 'playful',
          coreLoop: typeof obj.coreLoop === 'string' ? obj.coreLoop : 'Play rounds, score points, and beat your best run',
          controls: typeof obj.controls === 'string' ? obj.controls : 'Tap, click, or use keyboard arrows/WASD',
          progression: typeof obj.progression === 'string' ? obj.progression : 'Gradual speed & difficulty ramp with streak bonuses',
          replayability: typeof obj.replayability === 'string' ? obj.replayability : 'High-score chase and instant replay',
        },
      };
    },
  });
  const plan = planRes.data;
  cb.updateProject({ name: plan.title });
  cb.onStepComplete('director', planRes.attempts, {
    agentName: 'Game Director',
    title: plan.title,
    mechanic: plan.mechanic,
    gameType: plan.gameType,
    artStyle: plan.artStyle,
    locales: plan.locales,
    coreLoop: plan.coreLoop,
    controls: plan.controls,
    progression: plan.progression,
    replayability: plan.replayability,
  });

  // 3. content (Agent 3: Gameplay Polish Agent)
  checkCancelled(cb);
  cb.onStepStart('content', 1);
  const gameplayOut = await runGameplayPolishAgent({
    jobId: input.jobId,
    mechanic: plan.mechanic,
    title: plan.title,
    prompt,
    itemCount: plan.itemCount,
    difficulty: plan.difficulty,
    router,
  });
  let contentPart: { params: Record<string, unknown>; content?: Record<string, unknown> } = {
    params: gameplayOut.params,
    content: gameplayOut.content,
  };
  cb.onStepComplete('content', gameplayOut.attempts, {
    agentName: 'Gameplay Polish Agent',
    mechanic: plan.mechanic,
    difficulty: plan.difficulty,
  });

  // 4. theme (Agent 1: 2D Art & UI Polish Agent + Agent 2: Audio & Animation Agent)
  checkCancelled(cb);
  cb.onStepStart('theme', 1);
  const dataDir = input.buildsDir
    ? path.dirname(input.buildsDir)
    : resolveDataDir(process.env.DATA_DIR);
  const [artOut, audioOut] = await Promise.all([
    runArtAndUIPolishAgent({
      jobId: input.jobId,
      title: plan.title,
      mechanic: plan.mechanic,
      artStyle: plan.artStyle,
      themeDirection: plan.themeDirection,
      prompt,
      tone: plan.tone,
      animationEnabled: input.options?.animationEnabled ?? true,
      visualPolishEnabled: input.options?.visualPolishEnabled ?? true,
      router,
      dataDir,
    }),
    runAudioAndAnimationAgent({
      mechanic: plan.mechanic,
      tone: plan.tone,
      audioEnabled: input.options?.audioEnabled ?? true,
      title: plan.title,
      prompt,
      artStyle: plan.artStyle,
      animationEnabled: input.options?.animationEnabled ?? true,
      router,
      jobId: input.jobId,
    }),
  ]);
  let themePart = artOut;
  const audioPart = audioOut;
  let glbCount = 0;
  let fallbackCount = 0;
  let themeBiome: string | undefined;

  if (plan.mechanic === 'prototype3d') {
    const adapter3a = new GameFactory3AAdapter();
    const previewSpec = {
      gdlVersion: '1.0',
      identity: {
        id: input.projectId,
        title: { en: plan.title },
        description: { en: prompt },
        locales: plan.locales,
        ageRating: 'all',
      },
      mechanic: {
        type: 'prototype3d',
        params: contentPart.params,
      },
      theme: {
        palette: artOut.palette,
        fontFamily: artOut.fontFamily,
        emoji: artOut.emoji,
        artStyle: artOut.artStyle,
        backgroundStyle: artOut.backgroundStyle,
      },
      audio: {
        preset: audioOut.preset,
        sfxVolume: audioOut.sfxVolume,
        music: audioOut.music,
      },
      scoring: { pointsPerCorrect: 100, timeBonus: 20, streakBonus: 25 },
      input: ['move', 'action'],
      strings: {},
      social: { scorecard: true, shareText: plan.title },
      monetisation: { adMoments: [] },
      distribution: { targets: ['portal', 'web'] },
    } as unknown as Prototype3DSpec;

    const res3d = await adapter3a.generate3DAssets({
      spec: previewSpec,
      prompt,
      outDir: path.join(input.buildsDir, input.projectId, 'assets-3d'),
    });
    themeBiome = res3d.themeBiome;
    contentPart = {
      ...contentPart,
      params: {
        ...contentPart.params,
        biome: res3d.themeBiome,
      },
    };
    themePart = {
      ...themePart,
      assets: [...res3d.manifestEntries, ...themePart.assets],
    };
    glbCount = res3d.assets.filter((a) => a.ok).length;
    fallbackCount = res3d.assets.filter((a) => a.fallbackUsed).length;
  }

  const totalAssets = themePart.assets.length + audioPart.assets.length;
  cb.onStepComplete('theme', themePart.attempts, {
    agentName:
      plan.mechanic === 'prototype3d'
        ? '3AGameFactory + Art & UI + Audio Agents'
        : 'Art & UI + Audio & Animation Agents',
    emoji: themePart.emoji.icon,
    artStyle: themePart.artStyle,
    audioMood: audioPart.design?.mood,
    audioPreset: audioPart.preset,
    musicGenre: audioPart.music.genre,
    animIdleStyle: audioPart.animationDesign?.idleStyle,
    audioFallbackUsed: audioPart.usedFallback,
    assetCount: totalAssets,
    ...(plan.mechanic === 'prototype3d' ? { glbCount, fallbackCount, themeBiome } : {}),
  });

  // 5. translate (for extra locales beyond primary)
  checkCancelled(cb);
  const extraLocales = plan.locales.slice(1);
  const translations: Record<string, Record<string, unknown>> = {};
  if (extraLocales.length === 0) {
    if (cb.onStepSkip) cb.onStepSkip('translate', 'Single locale only — translation not required');
    else cb.onStepComplete('translate', 1, { skipped: true, reason: 'Single locale only' });
  } else {
    cb.onStepStart('translate', 1);
    let translateAttempts = 0;
    for (const loc of extraLocales) {
      const trRes = await router.callJSON<Record<string, unknown>>({
        jobId: input.jobId,
        task: 'translate',
        system: `Translate the game title, description, shareText, and items into locale "${loc}". Return ONLY JSON.`,
        user: JSON.stringify({ title: plan.title, content: contentPart.content ?? {} }),
        maxTokens: 1400,
        validate: (v) =>
          v && typeof v === 'object' ? { ok: true, data: v as Record<string, unknown> } : { ok: false, issues: ['Expected object'] },
      });
      translations[loc] = trRes.data;
      translateAttempts += trRes.attempts;
    }
    cb.onStepComplete('translate', translateAttempts, { locales: extraLocales });
  }

  // 6. assemble + repair loop (up to 3 attempts)
  checkCancelled(cb);
  cb.onStepStart('assemble', 1);
  let assembledSpec: GdlSpec | null = null;
  let assembleAttempts = 0;

  for (let attempt = 1; attempt <= 3; attempt++) {
    assembleAttempts = attempt;
    const raw = assembleSpecObject({ plan, contentPart, themePart, audioPart, translations });
    const normalized = normalizeSpec(raw);
    const validated = validateSpec(normalized.spec);

    if (validated.ok) {
      assembledSpec = normalized.spec;
      break;
    }

    if (attempt === 3) {
      const detail = {
        issues: validated.issues,
        suggestion: 'You can start from a template instead.',
      };
      cb.onStepFail('assemble', attempt, detail);
      throw new Error(
        `Spec assembly failed after 3 repair attempts: ${validated.issues.map((i) => i.message).join('; ')}. Try starting from a template instead.`,
      );
    }

    const issueSummary = validated.issues.map((i) => `${i.path}: ${i.message}`).join('\n');
    const needsThemeRepair = validated.issues.some((i) => i.path.includes('.theme'));
    if (needsThemeRepair) {
      themePart = await runArtAndUIPolishAgent({
        jobId: input.jobId,
        title: plan.title,
        mechanic: plan.mechanic,
        artStyle: plan.artStyle,
        themeDirection: `${plan.themeDirection}\nFix these issues:\n${issueSummary}`,
        tone: plan.tone,
        animationEnabled: input.options?.animationEnabled ?? true,
        visualPolishEnabled: input.options?.visualPolishEnabled ?? true,
        router,
      });
    } else {
      const repaired = await runGameplayPolishAgent({
        jobId: input.jobId,
        mechanic: plan.mechanic,
        title: plan.title,
        prompt,
        itemCount: plan.itemCount,
        difficulty: plan.difficulty,
        router,
        previousOutput: contentPart,
        repairIssues: issueSummary,
      });
      contentPart = { params: repaired.params, content: repaired.content };
    }
  }

  if (!assembledSpec) {
    throw new Error('Failed to assemble valid spec');
  }
  cb.onStepComplete('assemble', assembleAttempts, { mechanic: assembledSpec.mechanic.type });

  // 7. save_version
  checkCancelled(cb);
  cb.onStepStart('save_version', 1);
  const saved = cb.saveVersion({ spec: assembledSpec, source: 'agent' });
  cb.saveAssets?.(saved.id, [...themePart.assets, ...audioPart.assets]);
  cb.onStepComplete('save_version', 1, { versionNumber: saved.number, assetCount: totalAssets });

  // 8. compile
  checkCancelled(cb);
  cb.onStepStart('compile', 1);
  const buildDir = path.join(input.buildsDir, input.projectId, String(saved.number));
  const assetsDir = path.resolve(dataDir, 'assets');
  const compiled = await compile(assembledSpec, {
    outDir: buildDir,
    versionId: saved.id,
    assetsDir,
    analyticsUrl: `${input.publicBaseUrl.replace(/\/+$/, '')}/api/events`,
  });
  const build = cb.saveBuild({
    versionId: saved.id,
    path: buildDir,
    hash: compiled.hash,
    sizeBytes: compiled.sizeBytes,
    status: 'built',
  });
  cb.onStepComplete('compile', 1, { hash: compiled.hash, sizeBytes: compiled.sizeBytes });

  // 9. qa_gates
  checkCancelled(cb);
  cb.onStepStart('qa_gates', 1);
  const qaReport = await runGates(buildDir, assembledSpec, { browser: input.qaBrowser });
  cb.saveQaReport({ buildId: build.id, passed: qaReport.passed, report: qaReport });
  if (qaReport.passed) {
    cb.onStepComplete('qa_gates', 1, { passed: true, qualityScore: qaReport.qualityScore });
  } else {
    cb.onStepWarn('qa_gates', 1, {
      passed: false,
      qualityScore: qaReport.qualityScore,
      warning: qaReport.repairHints[0] ?? 'QA gates did not pass',
    });
  }

  // 10. review (non-critical: warn & continue on failure)
  checkCancelled(cb);
  cb.onStepStart('review', 1);
  try {
    const revPrompt = buildReviewPrompt(JSON.stringify(assembledSpec).slice(0, 3500));
    const revRes = await router.callJSON<{
      score: number;
      strengths: string[];
      problems: string[];
      suggestions: string[];
    }>({
      jobId: input.jobId,
      task: 'review',
      system: revPrompt.system,
      user: revPrompt.user,
      maxTokens: revPrompt.maxTokens,
      validate: (v: unknown) => {
        if (!v || typeof v !== 'object' || typeof (v as Record<string, unknown>).score !== 'number') {
          return { ok: false, issues: ['Missing numeric score'] };
        }
        return { ok: true, data: v as never };
      },
    });
    cb.saveReview({
      versionId: saved.id,
      decision: 'ai_review',
      notes: JSON.stringify({ ...revRes.data, reviewerIndependent: revRes.reviewerIndependent }),
      reviewer: `${revRes.provider}:${revRes.model}`,
    });
    cb.onStepComplete('review', revRes.attempts, { score: revRes.data.score });
  } catch (err) {
    cb.onStepWarn('review', 1, { warning: err instanceof Error ? err.message : String(err) });
  }

  // 11. distribution_copy (non-critical: warn & continue on failure)
  checkCancelled(cb);
  cb.onStepStart('distribution_copy', 1);
  try {
    const distPrompt = buildDistributionPrompt(plan.title, prompt);
    const distRes = await router.callJSON<Record<string, unknown>>({
      jobId: input.jobId,
      task: 'distribution',
      system: distPrompt.system,
      user: distPrompt.user,
      maxTokens: distPrompt.maxTokens,
      validate: (v) =>
        v && typeof v === 'object' ? { ok: true, data: v as Record<string, unknown> } : { ok: false, issues: ['Expected object'] },
    });
    cb.onStepComplete('distribution_copy', distRes.attempts, { listing: distRes.data });
  } catch (err) {
    cb.onStepWarn('distribution_copy', 1, { warning: err instanceof Error ? err.message : String(err) });
  }

  // 12. done
  cb.onStepStart('done', 1);
  cb.updateProject({ status: 'ready_for_review' });
  cb.onStepComplete('done', 1, { versionNumber: saved.number });

  return { versionId: saved.id, versionNumber: saved.number, buildId: build.id };
}

export async function runRevisePipeline(input: {
  jobId: string;
  projectId: string;
  baseSpec: GdlSpec;
  parentVersionId: string;
  instruction: string;
  router: LLMRouter;
  buildsDir: string;
  publicBaseUrl: string;
  qaBrowser: boolean;
  callbacks: PipelineCallbacks;
}): Promise<{ versionId: string; versionNumber: number; buildId: string }> {
  const { callbacks: cb, router } = input;

  cb.onStepStart('revise', 1);
  const revRes = await router.callJSON<Record<string, unknown>>({
    jobId: input.jobId,
    task: 'revise',
    system: 'You are modifying an existing GDL game spec. Return ONLY a JSON object containing ONLY the top-level sections to replace.',
    user: `Instruction: "${input.instruction}"\nCurrent spec:\n${JSON.stringify(input.baseSpec).slice(0, 3500)}`,
    maxTokens: 1400,
    validate: (v: unknown) => {
      if (!v || typeof v !== 'object') return { ok: false, issues: ['Expected partial spec object'] };
      const merged = mergePartialSpec(input.baseSpec, v as Record<string, unknown>);
      const norm = normalizeSpec(merged);
      const val = validateSpec(norm.spec);
      if (!val.ok) {
        return { ok: false, issues: val.issues.map((i) => `${i.path}: ${i.message}`) };
      }
      return { ok: true, data: norm.spec as unknown as Record<string, unknown> };
    },
  });
  const nextSpec = revRes.data as unknown as GdlSpec;
  cb.onStepComplete('revise', revRes.attempts, { sections: Object.keys(revRes.data) });

  cb.onStepStart('save_version', 1);
  const saved = cb.saveVersion({
    spec: nextSpec,
    parentVersionId: input.parentVersionId,
    source: 'agent',
  });
  cb.onStepComplete('save_version', 1, { versionNumber: saved.number });

  cb.onStepStart('compile', 1);
  const buildDir = path.join(input.buildsDir, input.projectId, String(saved.number));
  const compiled = await compile(nextSpec, {
    outDir: buildDir,
    versionId: saved.id,
    assetsDir: path.resolve(process.env.DATA_DIR ?? path.dirname(input.buildsDir), 'assets'),
    analyticsUrl: `${input.publicBaseUrl.replace(/\/+$/, '')}/api/events`,
  });
  const build = cb.saveBuild({
    versionId: saved.id,
    path: buildDir,
    hash: compiled.hash,
    sizeBytes: compiled.sizeBytes,
    status: 'built',
  });
  cb.onStepComplete('compile', 1, { hash: compiled.hash });

  cb.onStepStart('qa_gates', 1);
  const qa = await runGates(buildDir, nextSpec, { browser: input.qaBrowser });
  cb.saveQaReport({ buildId: build.id, passed: qa.passed, report: qa });
  cb.onStepComplete('qa_gates', 1, { passed: qa.passed });

  return { versionId: saved.id, versionNumber: saved.number, buildId: build.id };
}

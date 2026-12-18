import {
  WEB_SAFE_FONT_FAMILIES,
  type GdlSpec,
  type LocalizedText,
  type NormalizeResult,
  type WebSafeFontFamily,
} from './types.js';

type UnknownRecord = Record<string, unknown>;

function pickKeys(obj: UnknownRecord, allowed: readonly string[]): UnknownRecord {
  const out: UnknownRecord = {};
  for (const k of allowed) {
    if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) {
      out[k] = obj[k];
    }
  }
  return out;
}

function isRecord(v: unknown): v is UnknownRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function dedupeStrings(arr: string[]): string[] {
  return Array.from(new Set(arr.map((s) => s.trim()).filter((s) => s.length > 0)));
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function normalizeLocalized(
  value: LocalizedText,
  locales: string[] = ['en'],
  defaultLocale: string = locales[0] ?? 'en',
): Record<string, string> {
  if (typeof value === 'string') {
    return { [defaultLocale]: value.trim() };
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') {
      out[k.trim()] = v.trim();
    }
  }
  return out;
}

function normalizeLocalizedField(
  value: unknown,
  locales: string[],
  pathLabel: string,
  repairs: string[],
): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed !== value) {
      repairs.push(`Trimmed whitespace at ${pathLabel}`);
    }
    const defaultLocale = locales[0] ?? 'en';
    repairs.push(`Converted plain string at ${pathLabel} to localized map (${defaultLocale})`);
    return { [defaultLocale]: trimmed };
  }
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const cleanKey = k.trim();
      if (typeof v === 'string') {
        const trimmed = v.trim();
        if (trimmed !== v) {
          repairs.push(`Trimmed whitespace at ${pathLabel}.${cleanKey}`);
        }
        out[cleanKey] = trimmed;
      } else {
        out[cleanKey] = v;
      }
    }
    return out;
  }
  return value;
}

function normalizeHex(val: unknown, fallback: string, pathLabel: string, repairs: string[]): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.toLowerCase();
    }
  }
  repairs.push(`Set default color ${fallback} at ${pathLabel}`);
  return fallback;
}

export function normalizeSpec(raw: unknown): NormalizeResult {
  const repairs: string[] = [];
  const cloned: UnknownRecord = isRecord(raw) ? (structuredClone(raw) as UnknownRecord) : {};

  if (cloned.gdlVersion !== '1.0') {
    cloned.gdlVersion = '1.0';
    repairs.push('Set gdlVersion to "1.0"');
  }

  // Identity
  const identity: UnknownRecord = isRecord(cloned.identity) ? cloned.identity : {};
  if (!isRecord(cloned.identity)) {
    repairs.push('Initialized missing identity section');
  }
  const rawLocales = Array.isArray(identity.locales)
    ? identity.locales.filter((l): l is string => typeof l === 'string')
    : [];
  const locales = dedupeStrings(rawLocales);
  if (locales.length === 0) {
    locales.push('en');
    repairs.push('Defaulted identity.locales to ["en"]');
  } else if (rawLocales.length !== locales.length) {
    repairs.push('Deduplicated/trimmed identity.locales');
  }
  identity.locales = locales;

  if (identity.ageRating !== 'all') {
    identity.ageRating = 'all';
    repairs.push('Set identity.ageRating to "all"');
  }

  if (typeof identity.id === 'string') {
    const slug = slugify(identity.id);
    if (slug !== identity.id && slug.length >= 2) {
      identity.id = slug;
      repairs.push(`Normalized identity.id slug to "${slug}"`);
    }
  } else if (typeof identity.title === 'string') {
    const slug = slugify(identity.title) || 'game-project';
    identity.id = slug;
    repairs.push(`Generated identity.id "${slug}" from title`);
  }

  if (identity.title !== undefined) {
    identity.title = normalizeLocalizedField(identity.title, locales, 'identity.title', repairs);
  }
  if (identity.description !== undefined) {
    identity.description = normalizeLocalizedField(
      identity.description,
      locales,
      'identity.description',
      repairs,
    );
  }
  cloned.identity = identity;

  // Scoring
  const scoring: UnknownRecord = isRecord(cloned.scoring) ? cloned.scoring : {};
  if (!isRecord(cloned.scoring)) {
    repairs.push('Initialized default scoring section');
  }
  if (typeof scoring.pointsPerCorrect !== 'number' || Number.isNaN(scoring.pointsPerCorrect)) {
    scoring.pointsPerCorrect = 100;
    repairs.push('Defaulted scoring.pointsPerCorrect to 100');
  } else {
    const clamped = clamp(scoring.pointsPerCorrect, 0, 10000);
    if (clamped !== scoring.pointsPerCorrect) {
      scoring.pointsPerCorrect = clamped;
      repairs.push('Clamped scoring.pointsPerCorrect to 0..10000');
    }
  }
  if (typeof scoring.timeBonus !== 'number' || Number.isNaN(scoring.timeBonus)) {
    scoring.timeBonus = 20;
    repairs.push('Defaulted scoring.timeBonus to 20');
  } else {
    scoring.timeBonus = clamp(scoring.timeBonus, 0, 1000);
  }
  if (typeof scoring.streakBonus !== 'number' || Number.isNaN(scoring.streakBonus)) {
    scoring.streakBonus = 25;
    repairs.push('Defaulted scoring.streakBonus to 25');
  } else {
    scoring.streakBonus = clamp(scoring.streakBonus, 0, 1000);
  }
  cloned.scoring = scoring;

  // Input
  if (!Array.isArray(cloned.input) || cloned.input.length === 0) {
    cloned.input = ['tap'];
    repairs.push('Defaulted input to ["tap"]');
  } else {
    const validInputs = dedupeStrings(
      cloned.input.filter((i): i is string => typeof i === 'string'),
    ).filter((i) => i === 'tap' || i === 'move' || i === 'action');
    cloned.input = validInputs.length > 0 ? validInputs : ['tap'];
  }

  // Theme
  const theme: UnknownRecord = isRecord(cloned.theme) ? cloned.theme : {};
  const rawPalette: UnknownRecord = isRecord(theme.palette) ? theme.palette : {};
  const palette: UnknownRecord = {
    primary: normalizeHex(rawPalette.primary, '#ea580c', 'theme.palette.primary', repairs),
    accent: normalizeHex(rawPalette.accent, '#0284c7', 'theme.palette.accent', repairs),
    background: normalizeHex(
      rawPalette.background,
      '#0f172a',
      'theme.palette.background',
      repairs,
    ),
    text: normalizeHex(rawPalette.text, '#f8fafc', 'theme.palette.text', repairs),
  };
  theme.palette = palette;

  const fontList: readonly string[] = WEB_SAFE_FONT_FAMILIES;
  if (typeof theme.fontFamily !== 'string' || !fontList.includes(theme.fontFamily)) {
    theme.fontFamily = WEB_SAFE_FONT_FAMILIES[0] as WebSafeFontFamily;
    repairs.push(`Set theme.fontFamily to "${theme.fontFamily}"`);
  }
  const emoji: UnknownRecord = isRecord(theme.emoji) ? theme.emoji : {};
  if (typeof emoji.icon !== 'string' || emoji.icon.trim().length === 0) {
    emoji.icon = '🎮';
    repairs.push('Defaulted theme.emoji.icon to 🎮');
  } else {
    emoji.icon = emoji.icon.trim();
  }
  theme.emoji = emoji;
  cloned.theme = theme;

  // Audio
  const audio: UnknownRecord = isRecord(cloned.audio) ? cloned.audio : {};
  if (
    audio.preset !== 'playful' &&
    audio.preset !== 'calm' &&
    audio.preset !== 'arcade' &&
    audio.preset !== 'none'
  ) {
    audio.preset = 'playful';
    repairs.push('Defaulted audio.preset to "playful"');
  }
  cloned.audio = audio;

  // Strings
  if (!isRecord(cloned.strings)) {
    cloned.strings = {};
    repairs.push('Defaulted strings to {}');
  }

  // Social
  const social: UnknownRecord = isRecord(cloned.social) ? cloned.social : {};
  if (typeof social.scorecard !== 'boolean') {
    social.scorecard = true;
    repairs.push('Defaulted social.scorecard to true');
  }
  if (social.shareText === undefined) {
    social.shareText = { [locales[0] ?? 'en']: 'I just played this game!' };
    repairs.push('Defaulted social.shareText');
  } else {
    social.shareText = normalizeLocalizedField(
      social.shareText,
      locales,
      'social.shareText',
      repairs,
    );
  }
  cloned.social = social;

  // Monetisation
  const monetisation: UnknownRecord = isRecord(cloned.monetisation) ? cloned.monetisation : {};
  if (!Array.isArray(monetisation.adMoments)) {
    monetisation.adMoments = [];
    repairs.push('Defaulted monetisation.adMoments to []');
  }
  cloned.monetisation = monetisation;

  // Distribution
  const distribution: UnknownRecord = isRecord(cloned.distribution) ? cloned.distribution : {};
  if (!Array.isArray(distribution.targets) || distribution.targets.length === 0) {
    distribution.targets = ['portal'];
    repairs.push('Defaulted distribution.targets to ["portal"]');
  } else {
    distribution.targets = dedupeStrings(
      distribution.targets.filter((t): t is string => typeof t === 'string'),
    );
  }
  cloned.distribution = distribution;

  // Mechanic & content normalization
  if (isRecord(cloned.mechanic)) {
    const mType = cloned.mechanic.type;
    const params: UnknownRecord = isRecord(cloned.mechanic.params) ? cloned.mechanic.params : {};
    cloned.mechanic.params = params;

    if (mType === 'quiz') {
      const cleanParams = pickKeys(params, ['secondsPerQuestion', 'shuffle']);
      cloned.mechanic.params = cleanParams;
      if (typeof cleanParams.secondsPerQuestion !== 'number' || Number.isNaN(cleanParams.secondsPerQuestion)) {
        cleanParams.secondsPerQuestion = 20;
        repairs.push('Defaulted mechanic.params.secondsPerQuestion to 20');
      } else {
        const clamped = clamp(cleanParams.secondsPerQuestion, 5, 60);
        if (clamped !== cleanParams.secondsPerQuestion) {
          cleanParams.secondsPerQuestion = clamped;
          repairs.push('Clamped mechanic.params.secondsPerQuestion to 5..60');
        }
      }
      if (typeof cleanParams.shuffle !== 'boolean') {
        cleanParams.shuffle = false;
        repairs.push('Defaulted mechanic.params.shuffle to false');
      }
      if (isRecord(cloned.content) && Array.isArray(cloned.content.questions)) {
        cloned.content.questions = cloned.content.questions.map((rawQ, idx) => {
          if (!isRecord(rawQ)) return rawQ;
          const q = pickKeys(rawQ, ['id', 'prompt', 'options', 'answerIndex', 'explanation', 'emoji']);
          if (q.prompt !== undefined) {
            q.prompt = normalizeLocalizedField(
              q.prompt,
              locales,
              `content.questions[${idx}].prompt`,
              repairs,
            );
          }
          if (Array.isArray(q.options)) {
            q.options = q.options.map((opt, optIdx) =>
              normalizeLocalizedField(
                opt,
                locales,
                `content.questions[${idx}].options[${optIdx}]`,
                repairs,
              ),
            );
          }
          if (q.explanation !== undefined) {
            q.explanation = normalizeLocalizedField(
              q.explanation,
              locales,
              `content.questions[${idx}].explanation`,
              repairs,
            );
          }
          return q;
        });
      }
    } else if (mType === 'guess') {
      const cleanParams = pickKeys(params, ['maxAttempts', 'pointsDecayPerClue']);
      cloned.mechanic.params = cleanParams;
      if (typeof cleanParams.maxAttempts !== 'number' || Number.isNaN(cleanParams.maxAttempts)) {
        cleanParams.maxAttempts = 3;
        repairs.push('Defaulted mechanic.params.maxAttempts to 3');
      } else {
        cleanParams.maxAttempts = Math.round(clamp(cleanParams.maxAttempts, 1, 5));
      }
      if (typeof cleanParams.pointsDecayPerClue !== 'number' || Number.isNaN(cleanParams.pointsDecayPerClue)) {
        cleanParams.pointsDecayPerClue = 20;
        repairs.push('Defaulted mechanic.params.pointsDecayPerClue to 20');
      } else {
        cleanParams.pointsDecayPerClue = clamp(cleanParams.pointsDecayPerClue, 0, 500);
      }
      if (isRecord(cloned.content) && Array.isArray(cloned.content.items)) {
        cloned.content.items = cloned.content.items.map((item, idx) => {
          if (!isRecord(item)) return item;
          if (item.answer !== undefined) {
            item.answer = normalizeLocalizedField(
              item.answer,
              locales,
              `content.items[${idx}].answer`,
              repairs,
            );
          }
          if (Array.isArray(item.clues)) {
            item.clues = item.clues.map((c, cIdx) =>
              normalizeLocalizedField(
                c,
                locales,
                `content.items[${idx}].clues[${cIdx}]`,
                repairs,
              ),
            );
          }
          if (Array.isArray(item.options)) {
            item.options = item.options.map((o, oIdx) =>
              normalizeLocalizedField(
                o,
                locales,
                `content.items[${idx}].options[${oIdx}]`,
                repairs,
              ),
            );
          }
          if (Array.isArray(item.aliases)) {
            item.aliases = dedupeStrings(
              item.aliases.filter((a): a is string => typeof a === 'string'),
            );
          }
          return item;
        });
      }
    } else if (mType === 'match') {
      const allowedMatchKeys = new Set(['mode', 'timeLimitSeconds']);
      for (const k of Object.keys(params)) {
        if (!allowedMatchKeys.has(k)) {
          delete params[k];
          repairs.push(`Removed unsupported mechanic.params.${k} for match`);
        }
      }
      if (params.mode !== 'memory' && params.mode !== 'pairs') {
        params.mode = 'memory';
        repairs.push('Defaulted mechanic.params.mode to "memory"');
      }
      if (typeof params.timeLimitSeconds === 'number') {
        params.timeLimitSeconds = clamp(params.timeLimitSeconds, 15, 600);
      } else if (params.timeLimitSeconds !== undefined) {
        delete params.timeLimitSeconds;
        repairs.push('Removed invalid mechanic.params.timeLimitSeconds');
      }
      if (isRecord(cloned.content) && Array.isArray(cloned.content.pairs)) {
        cloned.content.pairs = cloned.content.pairs.map((pair, idx) => {
          if (!isRecord(pair)) return pair;
          if (pair.a !== undefined) {
            pair.a = normalizeLocalizedField(pair.a, locales, `content.pairs[${idx}].a`, repairs);
          }
          if (pair.b !== undefined) {
            pair.b = normalizeLocalizedField(pair.b, locales, `content.pairs[${idx}].b`, repairs);
          }
          return pair;
        });
      }
    } else if (mType === 'dodge') {
      if (typeof params.lives === 'number') {
        params.lives = Math.round(clamp(params.lives, 1, 5));
      }
      if (typeof params.baseSpeed === 'number') {
        params.baseSpeed = clamp(params.baseSpeed, 50, 1000);
      }
      if (typeof params.speedRamp === 'number') {
        params.speedRamp = clamp(params.speedRamp, 0, 100);
      }
      if (typeof params.spawnEveryMs === 'number') {
        params.spawnEveryMs = clamp(params.spawnEveryMs, 150, 5000);
      }
      if (Array.isArray(params.obstacleEmojis)) {
        params.obstacleEmojis = dedupeStrings(
          params.obstacleEmojis.filter((e): e is string => typeof e === 'string'),
        );
      }
      if (Array.isArray(params.collectibleEmojis)) {
        params.collectibleEmojis = dedupeStrings(
          params.collectibleEmojis.filter((e): e is string => typeof e === 'string'),
        );
      }
      if (cloned.content !== undefined && isRecord(cloned.content) && Object.keys(cloned.content).length === 0) {
        delete cloned.content;
      }
    } else if (mType === 'race') {
      if (typeof params.laps === 'number') params.laps = Math.round(clamp(params.laps, 1, 10));
      if (typeof params.opponents === 'number') params.opponents = Math.round(clamp(params.opponents, 1, 6));
      if (typeof params.maxSpeed === 'number') params.maxSpeed = clamp(params.maxSpeed, 180, 600);
      if (typeof params.acceleration === 'number') params.acceleration = clamp(params.acceleration, 80, 400);
      if (typeof params.handling === 'number') params.handling = clamp(params.handling, 120, 420);
      if (typeof params.driftBoost === 'number') params.driftBoost = clamp(params.driftBoost, 20, 200);
      if (typeof params.nitroPower === 'number') params.nitroPower = clamp(params.nitroPower, 50, 250);
      if (typeof params.lives === 'number') params.lives = Math.round(clamp(params.lives, 1, 5));
      if (typeof params.trackCount === 'number') params.trackCount = Math.round(clamp(params.trackCount, 1, 5));
      if (cloned.content !== undefined && isRecord(cloned.content) && Object.keys(cloned.content).length === 0) {
        delete cloned.content;
      }
    } else if (mType === 'stack') {
      if (typeof params.startWidth === 'number') {
        params.startWidth = clamp(params.startWidth, 60, 300);
      }
      if (typeof params.speed === 'number') {
        params.speed = clamp(params.speed, 40, 800);
      }
      if (typeof params.speedRamp === 'number') {
        params.speedRamp = clamp(params.speedRamp, 0, 50);
      }
      if (typeof params.perfectTolerancePx === 'number') {
        params.perfectTolerancePx = clamp(params.perfectTolerancePx, 1, 30);
      }
      if (cloned.content !== undefined && isRecord(cloned.content) && Object.keys(cloned.content).length === 0) {
        delete cloned.content;
      }
    } else if (mType === 'platformer') {
      if (typeof params.gravity === 'number') params.gravity = clamp(params.gravity, 250, 1400);
      if (typeof params.jumpForce === 'number') params.jumpForce = clamp(params.jumpForce, 220, 700);
      if (typeof params.moveSpeed === 'number') params.moveSpeed = clamp(params.moveSpeed, 100, 400);
      if (typeof params.lives === 'number') params.lives = Math.round(clamp(params.lives, 1, 5));
      if (typeof params.levels === 'number') params.levels = Math.round(clamp(params.levels, 1, 5));
      if (typeof params.coinsPerLevel === 'number') params.coinsPerLevel = Math.round(clamp(params.coinsPerLevel, 3, 20));
      if (typeof params.enemiesPerLevel === 'number') params.enemiesPerLevel = Math.round(clamp(params.enemiesPerLevel, 1, 10));
      if (typeof params.spikesPerLevel === 'number') params.spikesPerLevel = Math.round(clamp(params.spikesPerLevel, 0, 10));
      if (params.movingPlatforms !== undefined && typeof params.movingPlatforms !== 'boolean') {
        params.movingPlatforms = Boolean(params.movingPlatforms);
      }
      if (cloned.content !== undefined && isRecord(cloned.content) && Object.keys(cloned.content).length === 0) {
        delete cloned.content;
      }
    } else if (mType === 'tower-defense') {
      if (typeof params.startingGold === 'number') params.startingGold = Math.round(clamp(params.startingGold, 50, 1000));
      if (typeof params.lives === 'number') params.lives = Math.round(clamp(params.lives, 1, 20));
      if (typeof params.waves === 'number') params.waves = Math.round(clamp(params.waves, 1, 10));
      if (typeof params.enemiesPerWave === 'number') params.enemiesPerWave = Math.round(clamp(params.enemiesPerWave, 3, 20));
      if (typeof params.towerCost === 'number') params.towerCost = Math.round(clamp(params.towerCost, 15, 200));
      if (cloned.content !== undefined && isRecord(cloned.content) && Object.keys(cloned.content).length === 0) {
        delete cloned.content;
      }
    } else if (mType === 'prototype3d') {
      if (typeof params.arenaSize === 'number') {
        params.arenaSize = clamp(params.arenaSize, 10, 80);
      }
      if (typeof params.collectibleCount === 'number') {
        params.collectibleCount = Math.round(clamp(params.collectibleCount, 3, 30));
      }
      if (typeof params.obstacleCount === 'number') {
        params.obstacleCount = Math.round(clamp(params.obstacleCount, 0, 20));
      }
      if (typeof params.timeLimitSeconds === 'number') {
        params.timeLimitSeconds = clamp(params.timeLimitSeconds, 15, 300);
      }
      if (typeof params.playerColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(params.playerColor)) {
        params.playerColor = '#38bdf8';
        repairs.push('Defaulted missing mechanic.params.playerColor');
      }
      if (typeof params.collectibleColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(params.collectibleColor)) {
        params.collectibleColor = '#fbbf24';
        repairs.push('Defaulted missing mechanic.params.collectibleColor');
      }
      if (typeof params.obstacleColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(params.obstacleColor)) {
        params.obstacleColor = '#ef4444';
        repairs.push('Defaulted missing mechanic.params.obstacleColor');
      }
      if (typeof params.mode === 'string') {
        const m = params.mode.toLowerCase();
        if (m.includes('space') || m.includes('flight') || m.includes('explor')) params.mode = 'space';
        else if (m.includes('rac') || m.includes('drift')) params.mode = 'racing3d';
        else if (m.includes('surviv') || m.includes('island')) params.mode = 'survival';
        else if (!['collector', 'survival', 'racing3d', 'space'].includes(m)) params.mode = 'collector';
        else params.mode = m;
      }
      if (typeof params.biome === 'string') {
        const b = params.biome.toLowerCase();
        if (b.includes('space') || b.includes('galaxy') || b.includes('nebula')) params.biome = 'deep_space';
        else if (b.includes('race') || b.includes('circuit') || b.includes('track')) params.biome = 'race_circuit';
        else if (b.includes('cyber') || b.includes('neon') || b.includes('futur')) params.biome = 'futuristic_cyber';
        else if (b.includes('island') || b.includes('tropical') || b.includes('cartoon')) params.biome = 'cartoon_island';
        else if (!['fantasy_forest', 'futuristic_cyber', 'cartoon_island', 'deep_space', 'race_circuit'].includes(b)) params.biome = 'fantasy_forest';
        else params.biome = b;
      }
      if (cloned.content !== undefined && isRecord(cloned.content) && Object.keys(cloned.content).length === 0) {
        delete cloned.content;
      }
    } else if (mType === 'draw') {
      if (typeof params.secondsPerPrompt === 'number') {
        params.secondsPerPrompt = clamp(params.secondsPerPrompt, 15, 120);
      }
      if (Array.isArray(params.brushColors)) {
        params.brushColors = dedupeStrings(
          params.brushColors.filter((c): c is string => typeof c === 'string'),
        ).map((c) => c.toLowerCase());
      }
      if (Array.isArray(params.brushSizes)) {
        params.brushSizes = Array.from(
          new Set(
            params.brushSizes
              .filter((s): s is number => typeof s === 'number' && !Number.isNaN(s))
              .map((s) => clamp(s, 2, 48)),
          ),
        );
      }
      if (isRecord(cloned.content) && Array.isArray(cloned.content.prompts)) {
        cloned.content.prompts = cloned.content.prompts.map((p, idx) => {
          if (!isRecord(p)) return p;
          if (p.word !== undefined) {
            p.word = normalizeLocalizedField(
              p.word,
              locales,
              `content.prompts[${idx}].word`,
              repairs,
            );
          }
          if (p.hint !== undefined) {
            p.hint = normalizeLocalizedField(
              p.hint,
              locales,
              `content.prompts[${idx}].hint`,
              repairs,
            );
          }
          return p;
        });
      }
    }
  }

  return {
    spec: cloned as unknown as GdlSpec,
    repairs,
  };
}

const TOP_LEVEL_SECTIONS = [
  'identity',
  'mechanic',
  'content',
  'scoring',
  'input',
  'theme',
  'audio',
  'strings',
  'social',
  'monetisation',
  'distribution',
] as const;

export function mergePartialSpec(spec: GdlSpec, partial: Record<string, unknown>): GdlSpec {
  const next = structuredClone(spec) as unknown as UnknownRecord;
  for (const key of TOP_LEVEL_SECTIONS) {
    if (Object.prototype.hasOwnProperty.call(partial, key) && partial[key] !== undefined) {
      next[key] = structuredClone(partial[key]);
    }
  }
  return next as unknown as GdlSpec;
}


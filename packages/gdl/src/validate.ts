import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { gdlJsonSchema } from './schema.js';
import type { LocalizedText, MechanicType, ValidationIssue, ValidationResult } from './types.js';

const MECHANIC_ALLOWED_PARAMS: Record<MechanicType, string[]> = {
  quiz: ['secondsPerQuestion', 'shuffle'],
  guess: ['maxAttempts', 'pointsDecayPerClue'],
  match: ['mode', 'timeLimitSeconds'],
  dodge: ['playerEmoji', 'obstacleEmojis', 'collectibleEmojis', 'lives', 'baseSpeed', 'speedRamp', 'spawnEveryMs', 'goalScore'],
  race: ['laps', 'opponents', 'maxSpeed', 'acceleration', 'handling', 'driftBoost', 'nitroPower', 'lives', 'trackCount', 'tracks'],
  stack: ['blockColors', 'startWidth', 'speed', 'speedRamp', 'perfectTolerancePx', 'targetLevel'],
  draw: ['secondsPerPrompt', 'brushColors', 'brushSizes'],
  platformer: [
    'playerColor',
    'enemyColor',
    'platformColor',
    'gravity',
    'jumpForce',
    'moveSpeed',
    'lives',
    'levels',
    'coinsPerLevel',
    'enemiesPerLevel',
    'spikesPerLevel',
    'movingPlatforms',
    'difficulty',
    'seed',
    'checkpoints',
    'combatEnabled',
    'enemyBehavior',
    'collectibleType',
    'enemyArchetypes',
    'objectives',
  ],
  'tower-defense': ['pathColor', 'towerColor', 'enemyColor', 'startingGold', 'lives', 'waves', 'enemiesPerWave', 'towerCost'],
  prototype3d: [
    'arenaSize',
    'playerColor',
    'collectibleColor',
    'obstacleColor',
    'collectibleCount',
    'obstacleCount',
    'timeLimitSeconds',
    'biome',
    'mode',
    'objectiveLabel',
    'collectibleName',
    'enemyName',
  ],
};

export function getAllowedMechanicParams(mechanic: MechanicType): string[] {
  return [...(MECHANIC_ALLOWED_PARAMS[mechanic] ?? [])];
}

const MAX_SPEC_BYTES = 200 * 1024;

const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
  verbose: false,
});
addFormats.default(ajv);

const compiledValidator = ajv.compile(gdlJsonSchema);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function getLocalizedEntries(val: unknown): Array<[string, string]> {
  if (typeof val === 'string') {
    return [['default', val]];
  }
  if (isRecord(val)) {
    return Object.entries(val).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  }
  return [];
}

function checkLocalizedText(
  val: unknown,
  path: string,
  locales: string[],
  maxLength: number | undefined,
  issues: ValidationIssue[],
): void {
  if (typeof val === 'string') {
    if (val.trim().length === 0) {
      issues.push({
        path,
        code: 'EMPTY_STRING',
        message: `${path} must not be empty or whitespace-only`,
      });
    }
    if (maxLength !== undefined && val.trim().length > maxLength) {
      issues.push({
        path,
        code: 'STRING_TOO_LONG',
        message: `${path} exceeds maximum length of ${maxLength} characters (got ${val.trim().length})`,
      });
    }
    if (locales.length > 1) {
      issues.push({
        path,
        code: 'MISSING_LOCALE_TEXT',
        message: `${path} must provide translations for all locales (${locales.join(', ')})`,
      });
    }
    return;
  }

  if (isRecord(val)) {
    for (const loc of locales) {
      const text = val[loc];
      if (typeof text !== 'string' || text.trim().length === 0) {
        issues.push({
          path: `${path}.${loc}`,
          code: 'MISSING_LOCALE_TEXT',
          message: `Missing or empty text for locale "${loc}" at ${path}`,
        });
      } else if (maxLength !== undefined && text.trim().length > maxLength) {
        issues.push({
          path: `${path}.${loc}`,
          code: 'STRING_TOO_LONG',
          message: `${path}.${loc} exceeds maximum length of ${maxLength} characters (got ${text.trim().length})`,
        });
      }
    }
  }
}

function resolvePrimaryText(val: LocalizedText, primaryLocale: string): string {
  if (typeof val === 'string') return val.trim();
  return (val[primaryLocale] ?? Object.values(val)[0] ?? '').trim();
}

export function validateSpec(spec: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];

  let serializedBytes = 0;
  try {
    serializedBytes = Buffer.byteLength(JSON.stringify(spec ?? {}), 'utf8');
  } catch {
    issues.push({
      path: '$',
      code: 'UNSERIALIZABLE_SPEC',
      message: 'Spec could not be serialized to JSON',
    });
    return { ok: false, issues };
  }

  if (serializedBytes > MAX_SPEC_BYTES) {
    issues.push({
      path: '$',
      code: 'SPEC_TOO_LARGE',
      message: `Spec size (${serializedBytes} bytes) exceeds 200 KB limit (${MAX_SPEC_BYTES} bytes)`,
    });
  }

  const mechanicObj = isRecord(spec) && isRecord(spec.mechanic) ? spec.mechanic : undefined;
  const mechanicName = typeof mechanicObj?.type === 'string' ? mechanicObj.type : undefined;
  const allowedParams =
    mechanicName && mechanicName in MECHANIC_ALLOWED_PARAMS
      ? MECHANIC_ALLOWED_PARAMS[mechanicName as MechanicType]
      : undefined;

  const validSchema = compiledValidator(spec);
  if (!validSchema && compiledValidator.errors) {
    const seenKeys = new Set<string>();
    for (const err of compiledValidator.errors) {
      // Skip noisy Ajv "if" keyword wrapper errors
      if (err.keyword === 'if') continue;
      const errPath = err.instancePath ? `$${err.instancePath.replace(/\//g, '.')}` : '$';
      const addProp =
        err.keyword === 'additionalProperties'
          ? (err.params as { additionalProperty?: string } | undefined)?.additionalProperty
          : undefined;
      const dedupeKey = `${errPath}|${err.keyword}|${addProp ?? err.message ?? ''}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      if (addProp) {
        const receivedObj =
          errPath === '$.mechanic.params' && isRecord(mechanicObj?.params)
            ? mechanicObj.params
            : undefined;
        const receivedValue = receivedObj ? receivedObj[addProp] : undefined;
        const expectedList = errPath === '$.mechanic.params' ? allowedParams : undefined;
        issues.push({
          path: `${errPath}.${addProp}`,
          code: 'SCHEMA_ADDITIONALPROPERTIES',
          mechanic: mechanicName,
          invalidProperty: addProp,
          expectedProperties: expectedList,
          receivedValue,
          message: `${errPath}: unexpected property "${addProp}"${receivedValue !== undefined ? ` (received ${JSON.stringify(receivedValue)})` : ''}${expectedList ? ` for mechanic "${mechanicName}". Allowed params: [${expectedList.join(', ')}]` : ''}`,
        });
      } else {
        issues.push({
          path: errPath,
          code: `SCHEMA_${err.keyword.toUpperCase()}`,
          mechanic: errPath.startsWith('$.mechanic') ? mechanicName : undefined,
          message: `${errPath}: ${err.message ?? 'Schema validation error'}`,
        });
      }
    }
  }

  if (!isRecord(spec)) {
    return { ok: false, issues };
  }

  const identity = isRecord(spec.identity) ? spec.identity : undefined;
  const locales =
    identity && Array.isArray(identity.locales)
      ? identity.locales.filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      : ['en'];
  const primaryLocale = locales[0] ?? 'en';

  if (identity) {
    checkLocalizedText(identity.title, '$.identity.title', locales, 100, issues);
    checkLocalizedText(identity.description, '$.identity.description', locales, 300, issues);
  }
  if (isRecord(spec.social)) {
    checkLocalizedText(spec.social.shareText, '$.social.shareText', locales, 200, issues);
  }

  const mechanic = isRecord(spec.mechanic) ? spec.mechanic : undefined;
  const content = isRecord(spec.content) ? spec.content : undefined;
  const mType = mechanic?.type;

  if (mType === 'quiz' && content && Array.isArray(content.questions)) {
    const seenIds = new Set<string>();
    content.questions.forEach((q, idx) => {
      const qPath = `$.content.questions[${idx}]`;
      if (!isRecord(q)) return;

      if (typeof q.id === 'string') {
        if (q.id.trim().length === 0) {
          issues.push({ path: `${qPath}.id`, code: 'EMPTY_STRING', message: `${qPath}.id must not be empty` });
        } else if (seenIds.has(q.id)) {
          issues.push({ path: `${qPath}.id`, code: 'DUPLICATE_ID', message: `Duplicate question id "${q.id}"` });
        }
        seenIds.add(q.id);
      }

      checkLocalizedText(q.prompt, `${qPath}.prompt`, locales, 200, issues);
      if (q.explanation !== undefined) {
        checkLocalizedText(q.explanation, `${qPath}.explanation`, locales, 300, issues);
      }

      if (Array.isArray(q.options)) {
        if (typeof q.answerIndex === 'number' && (q.answerIndex < 0 || q.answerIndex >= q.options.length)) {
          issues.push({
            path: `${qPath}.answerIndex`,
            code: 'ANSWER_INDEX_OUT_OF_RANGE',
            message: `${qPath}.answerIndex (${q.answerIndex}) must be between 0 and ${q.options.length - 1}`,
          });
        }

        const seenOptions = new Set<string>();
        q.options.forEach((opt, optIdx) => {
          const optPath = `${qPath}.options[${optIdx}]`;
          checkLocalizedText(opt, optPath, locales, 60, issues);
          const primaryOpt = resolvePrimaryText(opt as LocalizedText, primaryLocale).toLowerCase();
          if (primaryOpt.length > 0) {
            if (seenOptions.has(primaryOpt)) {
              issues.push({
                path: optPath,
                code: 'DUPLICATE_OPTION',
                message: `Duplicate option "${primaryOpt}" in ${qPath}.options`,
              });
            }
            seenOptions.add(primaryOpt);
          }
        });
      }
    });
  }

  if (mType === 'guess' && content && Array.isArray(content.items)) {
    const seenIds = new Set<string>();
    content.items.forEach((item, idx) => {
      const iPath = `$.content.items[${idx}]`;
      if (!isRecord(item)) return;

      if (typeof item.id === 'string') {
        if (seenIds.has(item.id)) {
          issues.push({ path: `${iPath}.id`, code: 'DUPLICATE_ID', message: `Duplicate item id "${item.id}"` });
        }
        seenIds.add(item.id);
      }

      checkLocalizedText(item.answer, `${iPath}.answer`, locales, 60, issues);

      if (Array.isArray(item.clues)) {
        item.clues.forEach((clue, cIdx) => {
          checkLocalizedText(clue, `${iPath}.clues[${cIdx}]`, locales, 200, issues);
        });
      }

      if (Array.isArray(item.options)) {
        const seenOptions = new Set<string>();
        const normalizedOptions = new Set<string>();
        item.options.forEach((opt, oIdx) => {
          const optPath = `${iPath}.options[${oIdx}]`;
          checkLocalizedText(opt, optPath, locales, 60, issues);
          const primaryOpt = resolvePrimaryText(opt as LocalizedText, primaryLocale).toLowerCase();
          if (primaryOpt.length > 0) {
            if (seenOptions.has(primaryOpt)) {
              issues.push({
                path: optPath,
                code: 'DUPLICATE_OPTION',
                message: `Duplicate option "${primaryOpt}" in ${iPath}.options`,
              });
            }
            seenOptions.add(primaryOpt);
            normalizedOptions.add(primaryOpt);
          }
        });

        const answerPrimary = resolvePrimaryText(item.answer as LocalizedText, primaryLocale).toLowerCase();
        if (answerPrimary.length > 0 && !normalizedOptions.has(answerPrimary)) {
          issues.push({
            path: `${iPath}.options`,
            code: 'GUESS_ANSWER_NOT_IN_OPTIONS',
            message: `${iPath}.options must contain the answer "${resolvePrimaryText(item.answer as LocalizedText, primaryLocale)}"`,
          });
        }
      }
    });
  }

  if (mType === 'match' && content && Array.isArray(content.pairs)) {
    const seenIds = new Set<string>();
    content.pairs.forEach((pair, idx) => {
      const pPath = `$.content.pairs[${idx}]`;
      if (!isRecord(pair)) return;
      if (typeof pair.id === 'string') {
        if (seenIds.has(pair.id)) {
          issues.push({ path: `${pPath}.id`, code: 'DUPLICATE_ID', message: `Duplicate pair id "${pair.id}"` });
        }
        seenIds.add(pair.id);
      }
      checkLocalizedText(pair.a, `${pPath}.a`, locales, 60, issues);
      checkLocalizedText(pair.b, `${pPath}.b`, locales, 60, issues);
    });
  }

  if (mType === 'draw' && content && Array.isArray(content.prompts)) {
    const seenIds = new Set<string>();
    content.prompts.forEach((p, idx) => {
      const pPath = `$.content.prompts[${idx}]`;
      if (!isRecord(p)) return;
      if (typeof p.id === 'string') {
        if (seenIds.has(p.id)) {
          issues.push({ path: `${pPath}.id`, code: 'DUPLICATE_ID', message: `Duplicate prompt id "${p.id}"` });
        }
        seenIds.add(p.id);
      }
      checkLocalizedText(p.word, `${pPath}.word`, locales, 60, issues);
      if (p.hint !== undefined) {
        checkLocalizedText(p.hint, `${pPath}.hint`, locales, 160, issues);
      }
    });
  }

  // Check for empty string in theme.emoji.icon or dodge emojis
  if (isRecord(spec.theme) && isRecord(spec.theme.emoji)) {
    for (const [, v] of getLocalizedEntries(spec.theme.emoji.icon)) {
      if (v.trim().length === 0) {
        issues.push({
          path: '$.theme.emoji.icon',
          code: 'EMPTY_STRING',
          message: '$.theme.emoji.icon must not be empty',
        });
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}


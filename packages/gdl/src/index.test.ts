import { describe, expect, it } from 'vitest';
import {
  getTemplateById,
  loadTemplates,
  mergePartialSpec,
  normalizeLocalized,
  normalizeSpec,
  validateSpec,
  type GdlSpec,
} from './index.js';

function cloneSpec(id: string): GdlSpec {
  const tpl = getTemplateById(id);
  if (!tpl) {
    throw new Error(`Missing template: ${id}`);
  }
  return structuredClone(tpl.spec);
}

describe('@ai-game-factory/gdl', () => {
  it('validates all starter templates and valid fixtures for all 6 mechanics', () => {
    const templates = loadTemplates();
    expect(templates.length).toBe(11);

    const mechanics = new Set(templates.map((t) => t.mechanic));
    expect(mechanics).toEqual(new Set(['quiz', 'guess', 'match', 'dodge', 'race', 'stack', 'draw', 'prototype3d']));

    for (const tpl of templates) {
      const result = validateSpec(tpl.spec);
      expect(result.ok, `Template ${tpl.id} failed: ${JSON.stringify(result.issues)}`).toBe(true);
      expect(result.issues).toEqual([]);
    }

    const indianCities = getTemplateById('quiz-indian-cities');
    expect(indianCities?.spec.identity.locales).toEqual(['en', 'hi']);
  });

  describe('invalid fixtures (26 distinct cases)', () => {
    const invalidCases: Array<{ name: string; mutate: (s: Record<string, unknown>) => void; expectedCodeOrPath: string }> = [
      {
        name: '1. wrong gdlVersion',
        mutate: (s) => { s.gdlVersion = '2.0'; },
        expectedCodeOrPath: 'gdlVersion',
      },
      {
        name: '2. non-slug identity.id',
        mutate: (s) => { (s.identity as Record<string, unknown>).id = 'Bad Slug!'; },
        expectedCodeOrPath: 'identity.id',
      },
      {
        name: '3. empty locales array',
        mutate: (s) => { (s.identity as Record<string, unknown>).locales = []; },
        expectedCodeOrPath: 'identity.locales',
      },
      {
        name: '4. invalid ageRating',
        mutate: (s) => { (s.identity as Record<string, unknown>).ageRating = '18+'; },
        expectedCodeOrPath: 'ageRating',
      },
      {
        name: '5. unknown mechanic type',
        mutate: (s) => { (s.mechanic as Record<string, unknown>).type = 'unknown-mech'; },
        expectedCodeOrPath: 'mechanic.type',
      },
      {
        name: '6. invalid hex color in theme.palette.primary',
        mutate: (s) => { ((s.theme as Record<string, unknown>).palette as Record<string, unknown>).primary = 'red'; },
        expectedCodeOrPath: 'primary',
      },
      {
        name: '7. non-web-safe fontFamily',
        mutate: (s) => { (s.theme as Record<string, unknown>).fontFamily = 'Comic Papyrus'; },
        expectedCodeOrPath: 'fontFamily',
      },
      {
        name: '8. invalid audio preset',
        mutate: (s) => { (s.audio as Record<string, unknown>).preset = 'heavy-metal'; },
        expectedCodeOrPath: 'audio.preset',
      },
      {
        name: '9. negative scoring.pointsPerCorrect',
        mutate: (s) => { (s.scoring as Record<string, unknown>).pointsPerCorrect = -10; },
        expectedCodeOrPath: 'pointsPerCorrect',
      },
      {
        name: '10. empty input array',
        mutate: (s) => { s.input = []; },
        expectedCodeOrPath: 'input',
      },
      {
        name: '11. quiz with fewer than 5 questions',
        mutate: (s) => {
          const qs = (s.content as { questions: unknown[] }).questions;
          qs.splice(3);
        },
        expectedCodeOrPath: 'questions',
      },
      {
        name: '12. quiz secondsPerQuestion below 5',
        mutate: (s) => { ((s.mechanic as Record<string, unknown>).params as Record<string, unknown>).secondsPerQuestion = 2; },
        expectedCodeOrPath: 'secondsPerQuestion',
      },
      {
        name: '13. quiz answerIndex out of range',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.answerIndex = 3;
          qs[0]!.options = [{ en: 'A' }, { en: 'B' }];
        },
        expectedCodeOrPath: 'ANSWER_INDEX_OUT_OF_RANGE',
      },
      {
        name: '14. quiz duplicate options',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.options = [{ en: 'Mars' }, { en: 'mars' }, { en: 'Venus' }];
        },
        expectedCodeOrPath: 'DUPLICATE_OPTION',
      },
      {
        name: '15. quiz option exceeds 60 chars',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.options[0] = { en: 'A'.repeat(65) };
        },
        expectedCodeOrPath: 'STRING_TOO_LONG',
      },
      {
        name: '16. quiz prompt exceeds 200 chars',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.prompt = { en: 'Q'.repeat(205) };
        },
        expectedCodeOrPath: 'STRING_TOO_LONG',
      },
      {
        name: '17. quiz duplicate question ids',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[1]!.id = qs[0]!.id;
        },
        expectedCodeOrPath: 'DUPLICATE_ID',
      },
      {
        name: '18. empty string in localized prompt',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.prompt = { en: '   ' };
        },
        expectedCodeOrPath: 'MISSING_LOCALE_TEXT',
      },
      {
        name: '19. missing locale translation when identity.locales has ["en", "hi"]',
        mutate: (s) => {
          (s.identity as Record<string, unknown>).locales = ['en', 'hi'];
        },
        expectedCodeOrPath: 'MISSING_LOCALE_TEXT',
      },
      {
        name: '20. quiz question with only 1 option',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.options = [{ en: 'Only one' }];
        },
        expectedCodeOrPath: 'options',
      },
      {
        name: '21. spec exceeds 200 KB limit',
        mutate: (s) => {
          (s.strings as Record<string, unknown>).en = { big: 'x'.repeat(205 * 1024) };
        },
        expectedCodeOrPath: 'SPEC_TOO_LARGE',
      },
      {
        name: '22. missing theme section',
        mutate: (s) => { delete s.theme; },
        expectedCodeOrPath: 'theme',
      },
      {
        name: '23. empty theme.emoji.icon',
        mutate: (s) => { ((s.theme as Record<string, unknown>).emoji as Record<string, unknown>).icon = '   '; },
        expectedCodeOrPath: 'EMPTY_STRING',
      },
      {
        name: '24. quiz answerIndex negative',
        mutate: (s) => {
          const qs = (s.content as { questions: Array<Record<string, unknown>> }).questions;
          qs[0]!.answerIndex = -1;
        },
        expectedCodeOrPath: 'answerIndex',
      },
      {
        name: '25. invalid additional top-level property',
        mutate: (s) => { s.unexpectedField = true; },
        expectedCodeOrPath: 'SCHEMA_ADDITIONALPROPERTIES',
      },
      {
        name: '26. non-object spec',
        mutate: () => { /* handled separately below */ },
        expectedCodeOrPath: 'SCHEMA_TYPE',
      },
    ];

    it.each(invalidCases)('catches $name', ({ name, mutate, expectedCodeOrPath }) => {
      if (name.startsWith('26.')) {
        const res = validateSpec('not an object');
        expect(res.ok).toBe(false);
        expect(res.issues.some((i) => i.code === expectedCodeOrPath)).toBe(true);
        return;
      }
      const spec = cloneSpec('quiz') as unknown as Record<string, unknown>;
      mutate(spec);
      const res = validateSpec(spec);
      expect(res.ok).toBe(false);
      const matched = res.issues.some(
        (i) => i.code === expectedCodeOrPath || i.path.includes(expectedCodeOrPath) || i.message.includes(expectedCodeOrPath),
      );
      expect(matched, `Expected "${expectedCodeOrPath}" in ${JSON.stringify(res.issues)}`).toBe(true);
    });

    it('catches guess answer missing from options, dodge with content, and match with <4 pairs', () => {
      const guessSpec = cloneSpec('guess');
      guessSpec.content.items[0]!.answer = { en: 'Pineapple' };
      const guessRes = validateSpec(guessSpec);
      expect(guessRes.ok).toBe(false);
      expect(guessRes.issues.some((i) => i.code === 'GUESS_ANSWER_NOT_IN_OPTIONS')).toBe(true);

      const dodgeSpec = cloneSpec('dodge') as unknown as Record<string, unknown>;
      dodgeSpec.content = { extra: true };
      const dodgeRes = validateSpec(dodgeSpec);
      expect(dodgeRes.ok).toBe(false);

      const matchSpec = cloneSpec('match');
      matchSpec.content.pairs = matchSpec.content.pairs.slice(0, 2);
      const matchRes = validateSpec(matchSpec);
      expect(matchRes.ok).toBe(false);
    });
  });

  describe('normalizeSpec & normalizeLocalized', () => {
    it('normalizes plain strings, trims whitespace, clamps numbers, dedupes arrays, and fills defaults', () => {
      expect(normalizeLocalized('  Hello  ', ['en'])).toEqual({ en: 'Hello' });

      const raw = {
        identity: {
          id: '  My Quiz Game!! ',
          title: '  Space Trivia  ',
          description: 'Fun quiz',
          locales: ['en', 'en', ' '],
        },
        mechanic: {
          type: 'quiz',
          params: {
            secondsPerQuestion: 999,
            extraModelField: 'should-be-stripped',
          },
        },
        content: {
          questions: [
            { prompt: 'Q1?', options: ['A', 'B'], answerIndex: 0 },
            { prompt: 'Q2?', options: ['A', 'B'], answerIndex: 1 },
            { prompt: 'Q3?', options: ['A', 'B'], answerIndex: 0 },
            { prompt: 'Q4?', options: ['A', 'B'], answerIndex: 1 },
            { prompt: 'Q5?', options: ['A', 'B'], answerIndex: 0 },
          ],
        },
      };

      const { spec, repairs } = normalizeSpec(raw);
      expect(repairs.length).toBeGreaterThan(0);
      expect(spec.identity.id).toBe('my-quiz-game');
      expect(spec.identity.locales).toEqual(['en']);
      expect(spec.mechanic.type).toBe('quiz');
      if (spec.mechanic.type === 'quiz') {
        expect(spec.mechanic.params.secondsPerQuestion).toBe(60);
        expect(spec.mechanic.params.shuffle).toBe(false);
      }
      const validated = validateSpec(spec);
      expect(validated.ok, JSON.stringify(validated.issues)).toBe(true);
    });
  });

  describe('mergePartialSpec', () => {
    it('replaces whole top-level sections without mutating original spec', () => {
      const original = cloneSpec('quiz');
      const merged = mergePartialSpec(original, {
        audio: { preset: 'arcade' },
        scoring: { pointsPerCorrect: 250, timeBonus: 50, streakBonus: 50 },
      });

      expect(merged.audio.preset).toBe('arcade');
      expect(merged.scoring.pointsPerCorrect).toBe(250);
      expect(original.audio.preset).toBe('playful');
      expect(original.scoring.pointsPerCorrect).toBe(100);
      expect(validateSpec(merged).ok).toBe(true);
    });
  });

  describe('platformer, 3d specs, and structured validation diagnostics', () => {
    it('validates platformer with spikesPerLevel and movingPlatforms and emits structured diagnostics on extra params', () => {
      const base = cloneSpec('quiz') as unknown as Record<string, unknown>;
      const platSpec = {
        ...base,
        gameType: '2d',
        mechanic: {
          type: 'platformer',
          params: {
            playerColor: '#22c55e',
            enemyColor: '#ef4444',
            platformColor: '#334155',
            gravity: 760,
            jumpForce: 390,
            moveSpeed: 220,
            lives: 3,
            levels: 3,
            coinsPerLevel: 8,
            enemiesPerLevel: 3,
            spikesPerLevel: 2,
            movingPlatforms: true,
          },
        },
      };
      delete (platSpec as Record<string, unknown>).content;
      expect(validateSpec(platSpec).ok).toBe(true);

      // Inject unexpected property and verify structured diagnostic (and deduplication)
      const badPlat = structuredClone(platSpec);
      (badPlat.mechanic.params as Record<string, unknown>).extraUnknownFlag = 'nope';
      const badRes = validateSpec(badPlat);
      expect(badRes.ok).toBe(false);
      const addIssues = badRes.issues.filter((i) => i.code === 'SCHEMA_ADDITIONALPROPERTIES');
      expect(addIssues).toHaveLength(1);
      expect(addIssues[0]!.invalidProperty).toBe('extraUnknownFlag');
      expect(addIssues[0]!.mechanic).toBe('platformer');
      expect(addIssues[0]!.expectedProperties).toContain('spikesPerLevel');
      expect(addIssues[0]!.receivedValue).toBe('nope');

      // Existing 3D spec still validates cleanly
      const p3d = cloneSpec('prototype3d');
      expect(validateSpec(p3d).ok).toBe(true);
    });
  });
});

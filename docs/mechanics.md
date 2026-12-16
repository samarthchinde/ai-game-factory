# GDL 1.0 Mechanics Reference

Generated from `packages/gdl/src/schema.ts`.

## 1. `quiz` (Ready)
- **Params:** `secondsPerQuestion` (5..60, default 20), `shuffle` (boolean)
- **Content:** `questions[5..30]` `{ id?, prompt, options[2..4], answerIndex, explanation?, emoji? }`

## 2. `guess` (Ready)
- **Params:** `maxAttempts` (1..5), `pointsDecayPerClue` (0..500)
- **Content:** `items[5..20]` `{ id?, answer, aliases?, clues[2..5] (hardest first), options[3..5] containing answer, emoji? }`

## 3. `match` (Ready)
- **Params:** `mode` (`memory` | `pairs`), `timeLimitSeconds?` (15..600)
- **Content:** `pairs[4..12]` `{ id?, a, b }`

## 4. `dodge` (Ready)
- **Params:** `playerEmoji`, `obstacleEmojis[1..5]`, `collectibleEmojis[0..3]`, `lives` (1..5), `baseSpeed`, `speedRamp`, `spawnEveryMs`, `goalScore?`
- **Content:** none

## 5. `stack` (Ready)
- **Params:** `blockColors[]`, `startWidth`, `speed`, `speedRamp`, `perfectTolerancePx`, `targetLevel?`
- **Content:** none

## 6. `draw` (Ready — Solo Sketch Mode in v1)
- **Params:** `secondsPerPrompt` (15..120), `brushColors[]`, `brushSizes[]`
- **Content:** `prompts[5..20]` `{ id?, word, hint? }`
- **Note:** v1 is a solo sketch challenge with canvas drawing, undo/clear, and timer. No AI judging or multiplayer in v1.

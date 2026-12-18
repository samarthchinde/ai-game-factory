import { getAllowedMechanicParams, type MechanicType } from '@ai-game-factory/gdl';

export interface PromptPair {
  system: string;
  user: string;
  maxTokens: number;
}

export function buildPlanPrompt(
  userPrompt: string,
  options?: { mechanic?: MechanicType | 'auto'; gameType?: '2d' | '3d-prototype' | 'auto'; locales?: string[]; audience?: string },
): PromptPair {
  const mechanicHint =
    options?.mechanic && options.mechanic !== 'auto'
      ? `Required mechanic: "${options.mechanic}".`
      : 'Choose the best mechanic from: quiz, guess, match, dodge, race, stack, draw, platformer, tower-defense, prototype3d.';
  const gameTypeHint =
    options?.gameType && options.gameType !== 'auto'
      ? `Required gameType: "${options.gameType}".`
      : 'Choose gameType "3d-prototype" (with mechanic "prototype3d") if the prompt asks for 3D, open-world, space flight, or 3D racing; otherwise choose "2d".';
  const localeHint = options?.locales?.length
    ? `Locales: ${JSON.stringify(options.locales)}.`
    : 'Locales: ["en"].';

  return {
    system:
      'You are the Game Director for Parivestra AI Game Factory. Return ONLY a compact JSON object matching the schema. No markdown, no commentary. Tailor title, mechanic, gameType, themeDirection, coreLoop, and controls uniquely to the user idea.',
    user: [
      `Idea: "${userPrompt}"`,
      mechanicHint,
      gameTypeHint,
      localeHint,
      options?.audience ? `Audience: ${options.audience}` : '',
      'Mechanic guide: platformer (jump/run/fight enemies), tower-defense (defend path with towers vs waves), race (2D drift/lap racing), dodge (avoid falling hazards), quiz/guess/match/stack/draw, prototype3d (any 3D survival/racing/space/exploration game).',
      'Schema: { "title": string, "gameType": "2d"|"3d-prototype", "mechanic": "quiz"|"guess"|"match"|"dodge"|"race"|"stack"|"draw"|"platformer"|"tower-defense"|"prototype3d", "audience": string, "locales": string[], "difficulty": "easy"|"medium"|"hard", "themeDirection": string, "itemCount": number (5..15), "tone": string, "coreLoop": string, "controls": string, "progression": string, "replayability": string }',
    ]
      .filter(Boolean)
      .join('\n'),
    maxTokens: 1200,
  };
}

export function buildContentPrompt(
  mechanic: MechanicType,
  title: string,
  idea: string,
  itemCount: number,
): PromptPair {
  const examples: Record<MechanicType, string> = {
    quiz: '{"params":{"secondsPerQuestion":20,"shuffle":false},"content":{"questions":[{"prompt":"Capital of Rajasthan?","options":["Jaipur","Udaipur","Jodhpur","Kota"],"answerIndex":0,"explanation":"Jaipur is the capital."}]}}',
    guess: '{"params":{"maxAttempts":3,"pointsDecayPerClue":25},"content":{"items":[{"answer":"Mango","clues":["Stone fruit","Rich in vitamin A","King of fruits"],"options":["Mango","Papaya","Guava","Banana"]}]}}',
    match: '{"params":{"mode":"memory","timeLimitSeconds":90},"content":{"pairs":[{"a":"Panda","b":"Bamboo"},{"a":"Bee","b":"Honey"}]}}',
    dodge: '{"params":{"playerEmoji":"🐱","obstacleEmojis":["🌶️","🔥"],"collectibleEmojis":["⭐"],"lives":3,"baseSpeed":180,"speedRamp":10,"spawnEveryMs":700,"goalScore":400}}',
    race: '{"params":{"laps":2,"opponents":3,"maxSpeed":340,"acceleration":220,"handling":270,"driftBoost":95,"nitroPower":140,"lives":3,"trackCount":3,"tracks":[{"name":"Neon Expressway","roadColor":"#1e293b","curbColor":"#06b6d4","sceneryColor":"#0f172a","curveIntensity":0.35}]}}',
    stack: '{"params":{"blockColors":["#f97316","#f59e0b","#10b981"],"startWidth":180,"speed":180,"speedRamp":10,"perfectTolerancePx":6,"targetLevel":12}}',
    draw: '{"params":{"secondsPerPrompt":45,"brushColors":["#0f172a","#ef4444","#3b82f6"],"brushSizes":[4,10,18]},"content":{"prompts":[{"word":"Rocket","hint":"Spacecraft"}]}}',
    platformer: '{"params":{"playerColor":"#38bdf8","enemyColor":"#ef4444","platformColor":"#334155","gravity":760,"jumpForce":390,"moveSpeed":220,"lives":3,"levels":3,"coinsPerLevel":8,"enemiesPerLevel":3,"spikesPerLevel":2,"movingPlatforms":true}}',
    'tower-defense': '{"params":{"pathColor":"#475569","towerColor":"#06b6d4","enemyColor":"#ef4444","startingGold":140,"lives":10,"waves":4,"enemiesPerWave":7,"towerCost":50}}',
    prototype3d: '{"params":{"mode":"survival","biome":"cartoon_island","arenaSize":32,"playerColor":"#38bdf8","collectibleColor":"#fbbf24","obstacleColor":"#ef4444","collectibleCount":8,"obstacleCount":5,"timeLimitSeconds":75,"objectiveLabel":"Gather 8 island relics and survive hostile creatures!","collectibleName":"relics","enemyName":"island beasts"}}',
  };

  const allowedParams = getAllowedMechanicParams(mechanic);

  return {
    system:
      'You are a specialist Game Content Designer. Return ONLY valid JSON with "params" and (for quiz/guess/match/draw) "content". Strictly use ONLY the allowed "params" keys — never add extra keys inside "params".',
    user: [
      `Game: "${title}" (${mechanic})`,
      `Idea: "${idea}"`,
      `Allowed params keys ONLY: [${allowedParams.join(', ')}]. Do NOT include any other keys in params.`,
      mechanic === 'prototype3d'
        ? 'Allowed mode: "collector"|"survival"|"racing3d"|"space". Allowed biome: "fantasy_forest"|"futuristic_cyber"|"cartoon_island"|"deep_space"|"race_circuit".'
        : `Target item count: ${itemCount} (at least 5 for quiz/guess/draw, 4+ pairs for match).`,
      `Example for ${mechanic}: ${examples[mechanic]}`,
    ].join('\n'),
    maxTokens: 2400,
  };
}

export function buildContentRepairPrompt(input: {
  mechanic: MechanicType;
  title: string;
  previousJson: string;
  issues: string;
}): PromptPair {
  const allowedParams = getAllowedMechanicParams(input.mechanic);
  return {
    system:
      'You are repairing an invalid GDL mechanic JSON object. Return ONLY the repaired valid JSON with "params" (and "content" if applicable). Preserve valid gameplay parameters and fix/remove ONLY the invalid properties.',
    user: [
      `Game: "${input.title}" (${input.mechanic})`,
      `Allowed params keys ONLY: [${allowedParams.join(', ')}]`,
      `Validation errors to fix:\n${input.issues}`,
      `Previous JSON to repair:\n${input.previousJson}`,
    ].join('\n\n'),
    maxTokens: 2400,
  };
}

export function buildThemePrompt(title: string, themeDirection: string, tone: string): PromptPair {
  return {
    system:
      'You are the Art & Audio Director. Return ONLY valid JSON with hex colors (#RRGGBB) and web-safe fontFamily.',
    user: [
      `Game: "${title}"`,
      `Direction: ${themeDirection}, tone: ${tone}`,
      'Schema: { "palette": { "primary": "#RRGGBB", "accent": "#RRGGBB", "background": "#RRGGBB", "text": "#RRGGBB" }, "fontFamily": "system-ui, -apple-system, sans-serif" | "Georgia, serif" | "\\"Trebuchet MS\\", sans-serif" | "\\"Courier New\\", monospace" | "Verdana, sans-serif", "emoji": { "icon": string }, "audioPreset": "playful"|"calm"|"arcade"|"none" }',
      'Example: {"palette":{"primary":"#ea580c","accent":"#0284c7","background":"#0f172a","text":"#f8fafc"},"fontFamily":"system-ui, -apple-system, sans-serif","emoji":{"icon":"🎮"},"audioPreset":"playful"}',
    ].join('\n'),
    maxTokens: 900,
  };
}

export function buildReviewPrompt(specJsonSummary: string): PromptPair {
  return {
    system:
      'You are an independent Game Design Reviewer. Evaluate playability, clarity, and fun. Return ONLY valid JSON.',
    user: [
      `Review this game spec:\n${specJsonSummary}`,
      'Schema: { "score": number (1..10), "strengths": string[], "problems": string[], "suggestions": string[] }',
      'Example: {"score":8,"strengths":["Clear rules"],"problems":["Short length"],"suggestions":["Add 2 more levels"]}',
    ].join('\n'),
    maxTokens: 1000,
  };
}

export function buildDistributionPrompt(title: string, description: string): PromptPair {
  return {
    system:
      'You are a Game Publishing Copywriter. Return ONLY valid JSON with store listing copy.',
    user: [
      `Title: "${title}"`,
      `Description: "${description}"`,
      'Schema: { "titleOptions": string[], "description": string, "tags": string[], "shareText": string }',
      'Example: {"titleOptions":["City Quiz"],"description":"Fast trivia about cities.","tags":["quiz","trivia"],"shareText":"Try my score!"}',
    ].join('\n'),
    maxTokens: 1000,
  };
}


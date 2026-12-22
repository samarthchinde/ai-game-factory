import { getAllowedMechanicParams, type MechanicType } from '@ai-game-factory/gdl';

export interface PromptPair {
  system: string;
  user: string;
  maxTokens: number;
}

export function buildPlanPrompt(
  userPrompt: string,
  options?: {
    mechanic?: MechanicType | 'auto';
    gameType?: '2d' | '3d-prototype' | 'auto';
    artStyle?: string;
    locales?: string[];
    audience?: string;
  },
): PromptPair {
  const mechanicHint =
    options?.mechanic && options.mechanic !== 'auto'
      ? `Required mechanic: "${options.mechanic}".`
      : 'Choose the best mechanic from: quiz, guess, match, dodge, race, stack, draw, platformer, tower-defense, prototype3d.';
  const gameTypeHint =
    options?.gameType && options.gameType !== 'auto'
      ? `Required gameType: "${options.gameType}".`
      : 'Choose gameType "3d-prototype" (with mechanic "prototype3d") if the prompt asks for 3D, open-world, space flight, or 3D racing; otherwise choose "2d".';
  const artStyleHint =
    options?.artStyle && options.artStyle !== 'auto'
      ? `Required artStyle: "${options.artStyle}".`
      : 'Choose the best artStyle from: "cartoon", "pixel", "minimalist", "fantasy", "futuristic", "casual" matching the setting (e.g. cyberpunk/neon/sci-fi -> "futuristic", magic/temple/jungle/adventure -> "fantasy", retro/8-bit/post-apocalyptic -> "pixel", clean/puzzle -> "minimalist", playful character -> "cartoon").';
  const localeHint = options?.locales?.length
    ? `Locales: ${JSON.stringify(options.locales)}.`
    : 'Locales: ["en"].';

  return {
    system:
      'You are the Game Director for Parivestra AI Game Factory. Return ONLY a compact JSON object matching the schema. No markdown, no commentary. Tailor title, mechanic, gameType, artStyle, themeDirection, coreLoop, and controls uniquely to the user idea.',
    user: [
      `Idea: "${userPrompt}"`,
      mechanicHint,
      gameTypeHint,
      artStyleHint,
      localeHint,
      options?.audience ? `Audience: ${options.audience}` : '',
      'Mechanic guide: platformer (jump/run/fight enemies), tower-defense (defend path with towers vs waves), race (2D drift/lap racing), dodge (avoid falling hazards), quiz/guess/match/stack/draw, prototype3d (any 3D survival/racing/space/exploration game).',
      'Schema: { "title": string, "gameType": "2d"|"3d-prototype", "mechanic": "quiz"|"guess"|"match"|"dodge"|"race"|"stack"|"draw"|"platformer"|"tower-defense"|"prototype3d", "artStyle": "cartoon"|"pixel"|"minimalist"|"fantasy"|"futuristic"|"casual", "audience": string, "locales": string[], "difficulty": "easy"|"medium"|"hard", "themeDirection": string, "itemCount": number (5..15), "tone": string, "coreLoop": string, "controls": string, "progression": string, "replayability": string }',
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
  const schemaSpecs: Record<MechanicType, string> = {
    quiz: '{"params":{"secondsPerQuestion":number(5..60),"shuffle":boolean},"content":{"questions":[{"prompt":string,"options":string[2..4],"answerIndex":int(0..options.length-1),"explanation":string}]}}',
    guess: '{"params":{"maxAttempts":int(1..6),"pointsDecayPerClue":int(0..100)},"content":{"items":[{"answer":string,"clues":string[2..5],"options":string[3..5]}]}}',
    match: '{"params":{"mode":"memory"|"pairs","timeLimitSeconds":int(30..300)},"content":{"pairs":[{"a":string,"b":string}]}}',
    dodge: '{"params":{"playerEmoji":string,"obstacleEmojis":string[1..5],"collectibleEmojis":string[0..3],"lives":int(1..5),"baseSpeed":number(80..400),"speedRamp":number(0..50),"spawnEveryMs":int(250..2000),"goalScore":int(100..5000)}}',
    race: '{"params":{"laps":int(1..5),"opponents":int(1..6),"maxSpeed":number(200..600),"acceleration":number(100..500),"handling":number(100..500),"driftBoost":number(20..250),"nitroPower":number(50..300),"lives":int(1..5),"trackCount":int(1..5),"tracks":[{"name":string,"roadColor":"#RRGGBB","curbColor":"#RRGGBB","sceneryColor":"#RRGGBB","curveIntensity":number(0..1)}]}}',
    stack: '{"params":{"blockColors":["#RRGGBB",...],"startWidth":number(80..260),"speed":number(80..400),"speedRamp":number(0..40),"perfectTolerancePx":number(2..25),"targetLevel":int(5..30)}}',
    draw: '{"params":{"secondsPerPrompt":int(15..120),"brushColors":["#RRGGBB",...],"brushSizes":int[]},"content":{"prompts":[{"word":string,"hint":string}]}}',
    platformer: '{"params":{"playerColor":"#RRGGBB","enemyColor":"#RRGGBB","platformColor":"#RRGGBB","gravity":number(250..1400),"jumpForce":number(220..700),"moveSpeed":number(100..400),"lives":int(1..5),"levels":int(1..5),"coinsPerLevel":int(3..20),"enemiesPerLevel":int(1..10),"spikesPerLevel":int(0..10),"movingPlatforms":boolean,"difficulty":"easy"|"medium"|"hard","checkpoints":boolean,"combatEnabled":boolean,"enemyBehavior":"patrol"|"chase"|"mixed","collectibleType":"coin"|"crystal"|"gem"|"key"|"orb"|"treasure","enemyArchetypes":["ground_patrol"|"flying"|"chase"],"objectives":[{"id":string,"name":string,"description":string,"type":"collect_items"|"collect_key_items"|"activate_checkpoint"|"reach_exit"|"defeat_enemies","itemType":"coin"|"crystal"|"gem"|"key"|"orb"|"treasure"|"enemy"|"checkpoint"|"exit","requiredCount":int(1..20)}]}}',
    'tower-defense': '{"params":{"pathColor":"#RRGGBB","towerColor":"#RRGGBB","enemyColor":"#RRGGBB","startingGold":int(50..500),"lives":int(1..20),"waves":int(1..12),"enemiesPerWave":int(3..25),"towerCost":int(20..200)}}',
    prototype3d: '{"params":{"mode":"collector"|"survival"|"racing3d"|"space","biome":"fantasy_forest"|"futuristic_cyber"|"cartoon_island"|"deep_space"|"race_circuit","arenaSize":number(16..80),"playerColor":"#RRGGBB","collectibleColor":"#RRGGBB","obstacleColor":"#RRGGBB","collectibleCount":int(3..25),"obstacleCount":int(1..20),"timeLimitSeconds":int(30..300),"objectiveLabel":string,"collectibleName":string,"enemyName":string}}',
  };

  const allowedParams = getAllowedMechanicParams(mechanic);

  return {
    system:
      'You are a specialist Game Content Designer. Return ONLY valid JSON with "params" and (for quiz/guess/match/draw) "content". Strictly use ONLY the allowed "params" keys — never add extra keys inside "params". Derive every number, speed, count, and #RRGGBB color specifically from the user concept, theme, pace, and difficulty; never copy generic defaults.',
    user: [
      `Game: "${title}" (${mechanic})`,
      `Idea: "${idea}"`,
      `Allowed params keys ONLY: [${allowedParams.join(', ')}]. Do NOT include any other keys in params.`,
      mechanic === 'platformer'
        ? 'Pace & theme guidance: tune gravity, jumpForce, moveSpeed, lives, levels, coinsPerLevel, enemiesPerLevel, spikesPerLevel, movingPlatforms, enemyBehavior, and theme-appropriate #RRGGBB colors to match the concept (e.g. slow careful exploration -> lower moveSpeed/gravity, generous lives, more collectibles; fast tense escape -> higher moveSpeed/gravity, higher jumpForce, more enemies/spikes, chase/mixed behavior). Also derive collectibleType, enemyArchetypes (include "flying" when flying enemies like bats/drones are requested), and objectives (collect_key_items / activate_checkpoint / reach_exit / defeat_enemies) directly from the prompt.'
        : mechanic === 'prototype3d'
          ? 'Allowed mode: "collector"|"survival"|"racing3d"|"space". Allowed biome: "fantasy_forest"|"futuristic_cyber"|"cartoon_island"|"deep_space"|"race_circuit".'
          : `Target item count: ${itemCount} (at least 5 for quiz/guess/draw, 4+ pairs for match).`,
      `Output schema & valid ranges for ${mechanic}: ${schemaSpecs[mechanic]}`,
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

export function buildAudioAnimationPrompt(input: {
  title: string;
  prompt: string;
  mechanic: MechanicType;
  artStyle: string;
  tone: string;
}): PromptPair {
  return {
    system:
      'You are the Audio & Animation Director for Parivestra AI Game Factory. Return ONLY valid JSON matching the schema. Tailor music mood, tempoBpm, ambientSoundscape, sfxStyle, pitchShift, eventCues, and character/world animation styles specifically to the game atmosphere and pace.',
    user: [
      `Game: "${input.title}" (${input.mechanic}, artStyle: ${input.artStyle}, tone: ${input.tone})`,
      `Concept: "${input.prompt}"`,
      'Schema: {',
      '  "audio": {',
      '    "preset": "playful"|"calm"|"arcade"|"none",',
      '    "musicGenre": "upbeat"|"ambient"|"arcade"|"puzzle"|"none",',
      '    "sfxVolume": number(0.2..1.0),',
      '    "musicVolume": number(0.1..0.6),',
      '    "mood": "calm"|"mysterious"|"energetic"|"heroic"|"tense"|"playful",',
      '    "intensity": "low"|"medium"|"high",',
      '    "tempoBpm": number(60..180),',
      '    "ambientSoundscape": "underwater"|"forest"|"cyber_city"|"dungeon"|"space"|"arcade"|"none",',
      '    "sfxStyle": "soft_sine"|"warm_triangle"|"crisp_chiptune"|"synth_pulse",',
      '    "pitchShift": number(0.6..1.5),',
      '    "eventCues": { "jump": string, "collect": string, "hurt": string, "checkpoint": string, "victory": string, "gameOver": string }',
      '  },',
      '  "animation": {',
      '    "intensity": "subtle"|"normal"|"juicy",',
      '    "idleStyle": "gentle_float"|"breathe"|"hover_bob"|"alert_pulse",',
      '    "moveStyle": "glide"|"bouncy_run"|"snappy_dash"|"march",',
      '    "jumpSquash": number(0.04..0.28),',
      '    "collectFeedback": "sparkle_burst"|"gentle_ripple"|"neon_flash",',
      '    "enemyMotion": "smooth_glide"|"erratic_dart"|"heavy_patrol",',
      '    "transitionStyle": "fade"|"flash"|"slide"',
      '  }',
      '}',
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


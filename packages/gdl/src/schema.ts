import { WEB_SAFE_FONT_FAMILIES } from './types.js';

const localizedTextSchema = {
  oneOf: [
    { type: 'string', minLength: 1 },
    {
      type: 'object',
      minProperties: 1,
      additionalProperties: { type: 'string', minLength: 1 },
    },
  ],
} as const;

const hexColorSchema = {
  type: 'string',
  pattern: '^#[0-9a-fA-F]{6}$',
} as const;

export const gdlJsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://parivestra.ai/schemas/gdl-1.0.json',
  title: 'Parivestra GDL 1.0',
  type: 'object',
  required: [
    'gdlVersion',
    'identity',
    'mechanic',
    'scoring',
    'input',
    'theme',
    'audio',
    'strings',
    'social',
    'monetisation',
    'distribution',
  ],
  additionalProperties: false,
  properties: {
    gdlVersion: { const: '1.0' },
    gameType: { enum: ['2d', '3d-prototype'] },
    identity: {
      type: 'object',
      required: ['id', 'title', 'description', 'locales', 'ageRating'],
      additionalProperties: false,
      properties: {
        id: { type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', minLength: 2, maxLength: 64 },
        title: localizedTextSchema,
        description: localizedTextSchema,
        locales: {
          type: 'array',
          minItems: 1,
          maxItems: 10,
          items: { type: 'string', minLength: 2, maxLength: 10 },
          uniqueItems: true,
        },
        ageRating: { const: 'all' },
      },
    },
    mechanic: {
      type: 'object',
      required: ['type', 'params'],
      properties: {
        type: { enum: ['quiz', 'guess', 'match', 'dodge', 'race', 'stack', 'draw', 'platformer', 'tower-defense', 'prototype3d'] },
        params: { type: 'object' },
      },
    },
    content: { type: 'object' },
    scoring: {
      type: 'object',
      required: ['pointsPerCorrect', 'timeBonus', 'streakBonus'],
      additionalProperties: false,
      properties: {
        pointsPerCorrect: { type: 'number', minimum: 0, maximum: 10000 },
        timeBonus: { type: 'number', minimum: 0, maximum: 1000 },
        streakBonus: { type: 'number', minimum: 0, maximum: 1000 },
      },
    },
    input: {
      type: 'array',
      minItems: 1,
      items: { enum: ['tap', 'move', 'action'] },
      uniqueItems: true,
    },
    theme: {
      type: 'object',
      required: ['palette', 'fontFamily', 'emoji'],
      additionalProperties: false,
      properties: {
        palette: {
          type: 'object',
          required: ['primary', 'accent', 'background', 'text'],
          additionalProperties: false,
          properties: {
            primary: hexColorSchema,
            accent: hexColorSchema,
            background: hexColorSchema,
            text: hexColorSchema,
          },
        },
        fontFamily: { enum: [...WEB_SAFE_FONT_FAMILIES] },
        emoji: {
          type: 'object',
          required: ['icon'],
          additionalProperties: false,
          properties: {
            icon: { type: 'string', minLength: 1, maxLength: 16 },
          },
        },
        artStyle: { enum: ['cartoon', 'pixel', 'minimalist', 'fantasy', 'futuristic', 'casual'] },
        backgroundStyle: { enum: ['gradient', 'starfield', 'grid', 'waves', 'particles'] },
        animations: {
          type: 'object',
          required: ['enabled', 'intensity'],
          additionalProperties: false,
          properties: {
            enabled: { type: 'boolean' },
            intensity: { enum: ['subtle', 'normal', 'juicy'] },
            design: {
              type: 'object',
              additionalProperties: false,
              required: ['idleStyle', 'moveStyle', 'jumpSquash', 'collectFeedback', 'enemyMotion', 'transitionStyle'],
              properties: {
                idleStyle: { enum: ['gentle_float', 'breathe', 'hover_bob', 'alert_pulse'] },
                moveStyle: { enum: ['glide', 'bouncy_run', 'snappy_dash', 'march'] },
                jumpSquash: { type: 'number', minimum: 0.04, maximum: 0.28 },
                collectFeedback: { enum: ['sparkle_burst', 'gentle_ripple', 'neon_flash'] },
                enemyMotion: { enum: ['smooth_glide', 'erratic_dart', 'heavy_patrol'] },
                transitionStyle: { enum: ['fade', 'flash', 'slide'] },
              },
            },
          },
        },
      },
    },
    audio: {
      type: 'object',
      required: ['preset'],
      additionalProperties: false,
      properties: {
        preset: { enum: ['playful', 'calm', 'arcade', 'none'] },
        sfxVolume: { type: 'number', minimum: 0, maximum: 1 },
        music: {
          type: 'object',
          required: ['enabled', 'genre', 'volume'],
          additionalProperties: false,
          properties: {
            enabled: { type: 'boolean' },
            genre: { enum: ['upbeat', 'ambient', 'arcade', 'puzzle', 'none'] },
            volume: { type: 'number', minimum: 0, maximum: 1 },
          },
        },
        design: {
          type: 'object',
          additionalProperties: false,
          required: ['mood', 'intensity', 'tempoBpm', 'ambientSoundscape', 'sfxStyle', 'pitchShift'],
          properties: {
            mood: { enum: ['calm', 'mysterious', 'energetic', 'heroic', 'tense', 'playful'] },
            intensity: { enum: ['low', 'medium', 'high'] },
            tempoBpm: { type: 'number', minimum: 60, maximum: 180 },
            ambientSoundscape: { enum: ['underwater', 'forest', 'cyber_city', 'dungeon', 'space', 'arcade', 'none'] },
            sfxStyle: { enum: ['soft_sine', 'warm_triangle', 'crisp_chiptune', 'synth_pulse'] },
            pitchShift: { type: 'number', minimum: 0.6, maximum: 1.5 },
            eventCues: {
              type: 'object',
              additionalProperties: false,
              properties: {
                jump: { type: 'string', maxLength: 60 },
                collect: { type: 'string', maxLength: 60 },
                hurt: { type: 'string', maxLength: 60 },
                checkpoint: { type: 'string', maxLength: 60 },
                victory: { type: 'string', maxLength: 60 },
                gameOver: { type: 'string', maxLength: 60 },
              },
            },
          },
        },
      },
    },
    strings: {
      type: 'object',
      additionalProperties: {
        type: 'object',
        additionalProperties: { type: 'string' },
      },
    },
    social: {
      type: 'object',
      required: ['scorecard', 'shareText'],
      additionalProperties: false,
      properties: {
        scorecard: { type: 'boolean' },
        shareText: localizedTextSchema,
      },
    },
    monetisation: {
      type: 'object',
      required: ['adMoments'],
      additionalProperties: false,
      properties: {
        adMoments: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
        },
      },
    },
    ui: {
      type: 'object',
      additionalProperties: false,
      properties: {
        subtitle: { type: 'string', maxLength: 140 },
        controlsHint: { type: 'string', maxLength: 220 },
        hud: {
          type: 'object',
          additionalProperties: false,
          properties: {
            showScore: { type: 'boolean' },
            showLives: { type: 'boolean' },
            showLevel: { type: 'boolean' },
            showTimer: { type: 'boolean' },
            showCollectibles: { type: 'boolean' },
            objectiveText: { type: 'string', maxLength: 180 },
          },
        },
      },
    },
    distribution: {
      type: 'object',
      required: ['targets'],
      additionalProperties: false,
      properties: {
        targets: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
        },
      },
    },
    assets: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name', 'type', 'provider', 'modelId', 'source', 'licence', 'commercialSafe'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1 },
          name: { type: 'string', minLength: 1 },
          type: { enum: ['sprite', 'background', 'audio', 'ui', 'spritesheet', 'tilemap', 'material', 'hdri', 'model3d'] },
          path: { type: 'string' },
          storageKey: { type: 'string', minLength: 1 },
          sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
          dataUri: { type: 'string' },
          format: { enum: ['svg', 'png', 'webp', 'webaudio', 'glb', 'gltf', 'json', 'tmj', 'hdr', 'exr'] },
          width: { type: 'number', minimum: 1 },
          height: { type: 'number', minimum: 1 },
          status: { enum: ['ready', 'fallback', 'failed'] },
          spriteSheet: {
            type: 'object',
            additionalProperties: false,
            required: ['frameWidth', 'frameHeight', 'frameCount'],
            properties: {
              frameWidth: { type: 'integer', minimum: 1 },
              frameHeight: { type: 'integer', minimum: 1 },
              frameCount: { type: 'integer', minimum: 1 },
              animations: {
                type: 'object',
                additionalProperties: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['start', 'end', 'frameRate'],
                  properties: {
                    start: { type: 'integer', minimum: 0 },
                    end: { type: 'integer', minimum: 0 },
                    frameRate: { type: 'number', minimum: 1 },
                    repeat: { type: 'integer' },
                  },
                },
              },
            },
          },
          provider: { type: 'string', minLength: 1 },
          modelId: { type: 'string', minLength: 1 },
          modelVersion: { type: 'string' },
          source: { type: 'string', minLength: 1 },
          licence: { type: 'string', minLength: 1 },
          attribution: { type: 'string' },
          commercialSafe: { enum: ['yes', 'restricted', 'unknown'] },
          prompt: { type: 'string' },
        },
      },
    },
  },
  allOf: [
    {
      if: { properties: { mechanic: { properties: { type: { const: 'quiz' } }, required: ['type'] } } },
      then: {
        required: ['content'],
        properties: {
          mechanic: {
            properties: {
              type: { const: 'quiz' },
              params: {
                type: 'object',
                required: ['secondsPerQuestion', 'shuffle'],
                additionalProperties: false,
                properties: {
                  secondsPerQuestion: { type: 'number', minimum: 5, maximum: 60 },
                  shuffle: { type: 'boolean' },
                },
              },
            },
          },
          content: {
            type: 'object',
            required: ['questions'],
            additionalProperties: false,
            properties: {
              questions: {
                type: 'array',
                minItems: 5,
                maxItems: 30,
                items: {
                  type: 'object',
                  required: ['prompt', 'options', 'answerIndex'],
                  additionalProperties: false,
                  properties: {
                    id: { type: 'string', minLength: 1 },
                    prompt: localizedTextSchema,
                    options: {
                      type: 'array',
                      minItems: 2,
                      maxItems: 4,
                      items: localizedTextSchema,
                    },
                    answerIndex: { type: 'integer', minimum: 0, maximum: 3 },
                    explanation: localizedTextSchema,
                    emoji: { type: 'string', minLength: 1, maxLength: 16 },
                  },
                },
              },
            },
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'guess' } }, required: ['type'] } } },
      then: {
        required: ['content'],
        properties: {
          mechanic: {
            properties: {
              type: { const: 'guess' },
              params: {
                type: 'object',
                required: ['maxAttempts', 'pointsDecayPerClue'],
                additionalProperties: false,
                properties: {
                  maxAttempts: { type: 'integer', minimum: 1, maximum: 5 },
                  pointsDecayPerClue: { type: 'number', minimum: 0, maximum: 500 },
                },
              },
            },
          },
          content: {
            type: 'object',
            required: ['items'],
            additionalProperties: false,
            properties: {
              items: {
                type: 'array',
                minItems: 5,
                maxItems: 20,
                items: {
                  type: 'object',
                  required: ['answer', 'clues', 'options'],
                  additionalProperties: false,
                  properties: {
                    id: { type: 'string', minLength: 1 },
                    answer: localizedTextSchema,
                    aliases: { type: 'array', items: { type: 'string', minLength: 1 } },
                    clues: {
                      type: 'array',
                      minItems: 2,
                      maxItems: 5,
                      items: localizedTextSchema,
                    },
                    options: {
                      type: 'array',
                      minItems: 3,
                      maxItems: 5,
                      items: localizedTextSchema,
                    },
                    emoji: { type: 'string', minLength: 1, maxLength: 16 },
                  },
                },
              },
            },
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'match' } }, required: ['type'] } } },
      then: {
        required: ['content'],
        properties: {
          mechanic: {
            properties: {
              type: { const: 'match' },
              params: {
                type: 'object',
                required: ['mode'],
                additionalProperties: false,
                properties: {
                  mode: { enum: ['memory', 'pairs'] },
                  timeLimitSeconds: { type: 'number', minimum: 15, maximum: 600 },
                },
              },
            },
          },
          content: {
            type: 'object',
            required: ['pairs'],
            additionalProperties: false,
            properties: {
              pairs: {
                type: 'array',
                minItems: 4,
                maxItems: 12,
                items: {
                  type: 'object',
                  required: ['a', 'b'],
                  additionalProperties: false,
                  properties: {
                    id: { type: 'string', minLength: 1 },
                    a: localizedTextSchema,
                    b: localizedTextSchema,
                  },
                },
              },
            },
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'dodge' } }, required: ['type'] } } },
      then: {
        properties: {
          mechanic: {
            properties: {
              type: { const: 'dodge' },
              params: {
                type: 'object',
                required: [
                  'playerEmoji',
                  'obstacleEmojis',
                  'collectibleEmojis',
                  'lives',
                  'baseSpeed',
                  'speedRamp',
                  'spawnEveryMs',
                ],
                additionalProperties: false,
                properties: {
                  playerEmoji: { type: 'string', minLength: 1, maxLength: 16 },
                  obstacleEmojis: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 5,
                    items: { type: 'string', minLength: 1, maxLength: 16 },
                  },
                  collectibleEmojis: {
                    type: 'array',
                    minItems: 0,
                    maxItems: 3,
                    items: { type: 'string', minLength: 1, maxLength: 16 },
                  },
                  lives: { type: 'integer', minimum: 1, maximum: 5 },
                  baseSpeed: { type: 'number', minimum: 50, maximum: 1000 },
                  speedRamp: { type: 'number', minimum: 0, maximum: 100 },
                  spawnEveryMs: { type: 'number', minimum: 150, maximum: 5000 },
                  goalScore: { type: 'number', minimum: 10, maximum: 100000 },
                },
              },
            },
          },
          content: {
            type: 'object',
            maxProperties: 0,
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'race' } }, required: ['type'] } } },
      then: {
        properties: {
          mechanic: {
            properties: {
              type: { const: 'race' },
              params: {
                type: 'object',
                required: [
                  'laps',
                  'opponents',
                  'maxSpeed',
                  'acceleration',
                  'handling',
                  'driftBoost',
                  'nitroPower',
                  'lives',
                  'trackCount',
                  'tracks',
                ],
                additionalProperties: false,
                properties: {
                  laps: { type: 'integer', minimum: 1, maximum: 10 },
                  opponents: { type: 'integer', minimum: 1, maximum: 6 },
                  maxSpeed: { type: 'number', minimum: 180, maximum: 600 },
                  acceleration: { type: 'number', minimum: 80, maximum: 400 },
                  handling: { type: 'number', minimum: 120, maximum: 420 },
                  driftBoost: { type: 'number', minimum: 20, maximum: 200 },
                  nitroPower: { type: 'number', minimum: 50, maximum: 250 },
                  lives: { type: 'integer', minimum: 1, maximum: 5 },
                  trackCount: { type: 'integer', minimum: 1, maximum: 5 },
                  tracks: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 5,
                    items: {
                      type: 'object',
                      required: ['name', 'roadColor', 'curbColor', 'sceneryColor', 'curveIntensity'],
                      additionalProperties: false,
                      properties: {
                        name: { type: 'string', minLength: 1, maxLength: 60 },
                        roadColor: hexColorSchema,
                        curbColor: hexColorSchema,
                        sceneryColor: hexColorSchema,
                        curveIntensity: { type: 'number', minimum: 0, maximum: 1 },
                      },
                    },
                  },
                },
              },
            },
          },
          content: {
            type: 'object',
            maxProperties: 0,
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'stack' } }, required: ['type'] } } },
      then: {
        properties: {
          mechanic: {
            properties: {
              type: { const: 'stack' },
              params: {
                type: 'object',
                required: ['blockColors', 'startWidth', 'speed', 'speedRamp', 'perfectTolerancePx'],
                additionalProperties: false,
                properties: {
                  blockColors: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 12,
                    items: hexColorSchema,
                  },
                  startWidth: { type: 'number', minimum: 60, maximum: 300 },
                  speed: { type: 'number', minimum: 40, maximum: 800 },
                  speedRamp: { type: 'number', minimum: 0, maximum: 50 },
                  perfectTolerancePx: { type: 'number', minimum: 1, maximum: 30 },
                  targetLevel: { type: 'integer', minimum: 3, maximum: 100 },
                },
              },
            },
          },
          content: {
            type: 'object',
            maxProperties: 0,
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'draw' } }, required: ['type'] } } },
      then: {
        required: ['content'],
        properties: {
          mechanic: {
            properties: {
              type: { const: 'draw' },
              params: {
                type: 'object',
                required: ['secondsPerPrompt', 'brushColors', 'brushSizes'],
                additionalProperties: false,
                properties: {
                  secondsPerPrompt: { type: 'number', minimum: 15, maximum: 120 },
                  brushColors: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 12,
                    items: hexColorSchema,
                  },
                  brushSizes: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 6,
                    items: { type: 'number', minimum: 2, maximum: 48 },
                  },
                },
              },
            },
          },
          content: {
            type: 'object',
            required: ['prompts'],
            additionalProperties: false,
            properties: {
              prompts: {
                type: 'array',
                minItems: 5,
                maxItems: 20,
                items: {
                  type: 'object',
                  required: ['word'],
                  additionalProperties: false,
                  properties: {
                    id: { type: 'string', minLength: 1 },
                    word: localizedTextSchema,
                    hint: localizedTextSchema,
                  },
                },
              },
            },
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'platformer' } }, required: ['type'] } } },
      then: {
        properties: {
          mechanic: {
            properties: {
              type: { const: 'platformer' },
              params: {
                type: 'object',
                required: [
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
                ],
                additionalProperties: false,
                properties: {
                  playerColor: hexColorSchema,
                  enemyColor: hexColorSchema,
                  platformColor: hexColorSchema,
                  gravity: { type: 'number', minimum: 250, maximum: 1400 },
                  jumpForce: { type: 'number', minimum: 220, maximum: 700 },
                  moveSpeed: { type: 'number', minimum: 100, maximum: 400 },
                  lives: { type: 'integer', minimum: 1, maximum: 5 },
                  levels: { type: 'integer', minimum: 1, maximum: 5 },
                  coinsPerLevel: { type: 'integer', minimum: 3, maximum: 20 },
                  enemiesPerLevel: { type: 'integer', minimum: 1, maximum: 10 },
                  spikesPerLevel: { type: 'integer', minimum: 0, maximum: 10 },
                  movingPlatforms: { type: 'boolean' },
                  difficulty: { enum: ['easy', 'medium', 'hard'] },
                  seed: { type: 'integer', minimum: 0 },
                  checkpoints: { type: 'boolean' },
                  combatEnabled: { type: 'boolean' },
                  enemyBehavior: { enum: ['patrol', 'chase', 'mixed'] },
                  collectibleType: { enum: ['coin', 'crystal', 'gem', 'key', 'orb', 'treasure'] },
                  enemyArchetypes: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 4,
                    items: { enum: ['ground_patrol', 'flying', 'chase'] },
                  },
                  objectives: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 6,
                    items: {
                      type: 'object',
                      required: ['id', 'name', 'description', 'type', 'requiredCount'],
                      additionalProperties: false,
                      properties: {
                        id: { type: 'string', minLength: 1, maxLength: 60 },
                        name: { type: 'string', minLength: 1, maxLength: 80 },
                        description: { type: 'string', minLength: 1, maxLength: 200 },
                        type: {
                          enum: [
                            'collect_items',
                            'collect_key_items',
                            'activate_checkpoint',
                            'reach_exit',
                            'defeat_enemies',
                          ],
                        },
                        itemType: {
                          enum: ['coin', 'crystal', 'gem', 'key', 'orb', 'treasure', 'enemy', 'checkpoint', 'exit'],
                        },
                        requiredCount: { type: 'integer', minimum: 1, maximum: 50 },
                      },
                    },
                  },
                },
              },
            },
          },
          content: {
            type: 'object',
            maxProperties: 0,
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'tower-defense' } }, required: ['type'] } } },
      then: {
        properties: {
          mechanic: {
            properties: {
              type: { const: 'tower-defense' },
              params: {
                type: 'object',
                required: [
                  'pathColor',
                  'towerColor',
                  'enemyColor',
                  'startingGold',
                  'lives',
                  'waves',
                  'enemiesPerWave',
                  'towerCost',
                ],
                additionalProperties: false,
                properties: {
                  pathColor: hexColorSchema,
                  towerColor: hexColorSchema,
                  enemyColor: hexColorSchema,
                  startingGold: { type: 'integer', minimum: 50, maximum: 1000 },
                  lives: { type: 'integer', minimum: 1, maximum: 20 },
                  waves: { type: 'integer', minimum: 1, maximum: 10 },
                  enemiesPerWave: { type: 'integer', minimum: 3, maximum: 20 },
                  towerCost: { type: 'integer', minimum: 15, maximum: 200 },
                },
              },
            },
          },
          content: {
            type: 'object',
            maxProperties: 0,
          },
        },
      },
    },
    {
      if: { properties: { mechanic: { properties: { type: { const: 'prototype3d' } }, required: ['type'] } } },
      then: {
        properties: {
          mechanic: {
            properties: {
              type: { const: 'prototype3d' },
              params: {
                type: 'object',
                required: [
                  'arenaSize',
                  'playerColor',
                  'collectibleColor',
                  'obstacleColor',
                  'collectibleCount',
                  'obstacleCount',
                  'timeLimitSeconds',
                ],
                additionalProperties: false,
                properties: {
                  arenaSize: { type: 'number', minimum: 10, maximum: 80 },
                  playerColor: hexColorSchema,
                  collectibleColor: hexColorSchema,
                  obstacleColor: hexColorSchema,
                  collectibleCount: { type: 'integer', minimum: 3, maximum: 30 },
                  obstacleCount: { type: 'integer', minimum: 0, maximum: 20 },
                  timeLimitSeconds: { type: 'number', minimum: 15, maximum: 300 },
                  biome: { enum: ['fantasy_forest', 'futuristic_cyber', 'cartoon_island', 'deep_space', 'race_circuit'] },
                  mode: { enum: ['collector', 'survival', 'racing3d', 'space'] },
                  objectiveLabel: { type: 'string', minLength: 1, maxLength: 80 },
                  collectibleName: { type: 'string', minLength: 1, maxLength: 40 },
                  enemyName: { type: 'string', minLength: 1, maxLength: 40 },
                },
              },
            },
          },
          content: {
            type: 'object',
            maxProperties: 0,
          },
        },
      },
    },
  ],
} as const;


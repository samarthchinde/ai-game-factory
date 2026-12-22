import type { LLMChatRequest, LLMChatResponse, LLMProvider } from './types.js';

export interface MockProviderOptions {
  model?: string;
  failFirstN?: number;
}

function detectPlanFromPrompt(text: string): {
  mechanic: 'quiz' | 'guess' | 'match' | 'dodge' | 'race' | 'stack' | 'draw' | 'platformer' | 'tower-defense' | 'prototype3d';
  gameType: '2d' | '3d-prototype';
  mode?: string;
  biome?: string;
} {
  const lower = text.toLowerCase();
  if (lower.includes('(prototype3d)') || lower.includes('3d') || lower.includes('spaceship') || lower.includes('open-world') || lower.includes('open world')) {
    if (lower.includes('space') || lower.includes('planet') || lower.includes('spaceship')) {
      return { mechanic: 'prototype3d', gameType: '3d-prototype', mode: 'space', biome: 'deep_space' };
    }
    if (lower.includes('rac') || lower.includes('drift')) {
      return { mechanic: 'prototype3d', gameType: '3d-prototype', mode: 'racing3d', biome: 'race_circuit' };
    }
    if (lower.includes('surviv') || lower.includes('island') || lower.includes('resource')) {
      return { mechanic: 'prototype3d', gameType: '3d-prototype', mode: 'survival', biome: 'cartoon_island' };
    }
    return { mechanic: 'prototype3d', gameType: '3d-prototype', mode: 'collector', biome: 'fantasy_forest' };
  }
  if (lower.includes('(platformer)') || lower.includes('platform') || lower.includes('jump') || (lower.includes('robot') && lower.includes('city'))) {
    return { mechanic: 'platformer', gameType: '2d' };
  }
  if (lower.includes('(tower-defense)') || lower.includes('tower') || lower.includes('defend') || lower.includes('waves')) {
    return { mechanic: 'tower-defense', gameType: '2d' };
  }
  if (lower.includes('(race)') || lower.includes('race') || lower.includes('racing') || lower.includes('drift') || lower.includes('highway') || lower.includes('kart')) {
    return { mechanic: 'race', gameType: '2d' };
  }
  if (lower.includes('(guess)') || lower.includes('guess') || lower.includes('clue')) return { mechanic: 'guess', gameType: '2d' };
  if (lower.includes('(match)') || lower.includes('match') || lower.includes('memory') || lower.includes('pairs')) return { mechanic: 'match', gameType: '2d' };
  if (lower.includes('(dodge)') || lower.includes('dodge') || lower.includes('falling') || lower.includes('avoid')) return { mechanic: 'dodge', gameType: '2d' };
  if (lower.includes('(stack)') || lower.includes('stack')) return { mechanic: 'stack', gameType: '2d' };
  if (lower.includes('(draw)') || lower.includes('draw') || lower.includes('sketch')) return { mechanic: 'draw', gameType: '2d' };
  return { mechanic: 'quiz', gameType: '2d' };
}

export class MockProvider implements LLMProvider {
  public readonly id = 'mock';
  public readonly model: string;
  private failRemaining: number;

  constructor(options: MockProviderOptions = {}) {
    this.model = options.model ?? 'mock-qwen3.5';
    this.failRemaining =
      options.failFirstN ?? Number(process.env.MOCK_FAIL_FIRST_N || 0);
  }

  async listModels(): Promise<string[]> {
    return [this.model, 'mock-phi-4-mini'];
  }

  async chat(request: LLMChatRequest): Promise<LLMChatResponse> {
    const started = Date.now();

    if (this.failRemaining > 0) {
      this.failRemaining -= 1;
      return {
        content: '```json\n{ "invalid": true }\n```',
        model: this.model,
        provider: this.id,
        latencyMs: Date.now() - started,
      };
    }

    const userText = request.messages.map((m) => m.content).join('\n');
    const ideaMatch = userText.match(/Idea:\s*"([^\n"]+)"/i) ?? userText.match(/Game:\s*"([^\n"]+)"/i);
    const promptSubject = ideaMatch?.[1] ?? userText;
    const lower = promptSubject.toLowerCase();
    const detected = detectPlanFromPrompt(promptSubject);
    const mechanic = detected.mechanic;

    let payload: unknown;

    switch (request.task) {
      case 'plan': {
        const isIndianCities = lower.includes('indian') || lower.includes('cities');
        const locales = lower.includes('hindi') || lower.includes('"hi"') ? ['en', 'hi'] : ['en'];
        const title = isIndianCities
          ? 'Indian Cities Challenge'
          : detected.mode === 'survival'
            ? 'Mysterious Island Survival 3D'
            : detected.mode === 'racing3d'
              ? 'Apex Circuit 3D'
              : detected.mode === 'space'
                ? 'Starship Frontier 3D'
                : mechanic === 'platformer'
                  ? 'Cyberbot City Runner'
                  : mechanic === 'tower-defense'
                    ? 'Kingdom Bastion Defense'
                    : mechanic === 'race'
                      ? 'Turbo Drift Highway'
                      : `Mock ${mechanic.toUpperCase()} Game`;
        const inferredArtStyle =
          lower.includes('neon') || lower.includes('cyber') || lower.includes('futuristic') || lower.includes('space')
            ? 'futuristic'
            : lower.includes('zombie') || lower.includes('pixel') || lower.includes('retro') || lower.includes('apocalyp')
              ? 'pixel'
              : lower.includes('fantasy') || lower.includes('crystal') || lower.includes('temple') || lower.includes('jungle')
                ? 'fantasy'
                : lower.includes('minimal') || lower.includes('zen')
                  ? 'minimalist'
                  : 'cartoon';
        payload = {
          title,
          gameType: detected.gameType,
          mechanic,
          artStyle: inferredArtStyle,
          audience: 'students and casual players',
          locales,
          difficulty: 'medium',
          themeDirection: detected.biome ?? 'vibrant playful arcade',
          itemCount: 5,
          tone: 'friendly',
          coreLoop: `Play ${mechanic} rounds and complete objectives`,
          controls: 'Keyboard arrows / WASD or touch controls',
          progression: 'Progressive difficulty across stages',
          replayability: 'Score chase and replay',
        };
        break;
      }
      case 'content': {
        if (mechanic === 'guess') {
          payload = {
            params: { maxAttempts: 3, pointsDecayPerClue: 25 },
            content: {
              items: [
                { id: 'g1', answer: 'Jaipur', clues: ['Founded in 1727', 'Capital of Rajasthan', 'Known as the Pink City'], options: ['Jaipur', 'Udaipur', 'Jodhpur', 'Kota'], emoji: '🏰' },
                { id: 'g2', answer: 'Mango', clues: ['Tropical stone fruit', 'Rich in vitamin A', 'King of fruits in India'], options: ['Mango', 'Guava', 'Papaya', 'Apple'], emoji: '🥭' },
                { id: 'g3', answer: 'Compass', clues: ['Uses magnetism', 'Points north', 'Used by sailors'], options: ['Compass', 'Watch', 'Map', 'Ruler'], emoji: '🧭' },
                { id: 'g4', answer: 'Tiger', clues: ['Largest cat species', 'Striped coat', 'National animal of India'], options: ['Tiger', 'Lion', 'Leopard', 'Cheetah'], emoji: '🐯' },
                { id: 'g5', answer: 'Cricket', clues: ['Played on a 22-yard pitch', 'Uses bat and ball', 'India loves this sport'], options: ['Cricket', 'Hockey', 'Tennis', 'Football'], emoji: '🏏' },
              ],
            },
          };
        } else if (mechanic === 'match') {
          payload = {
            params: { mode: 'memory', timeLimitSeconds: 90 },
            content: {
              pairs: [
                { id: 'p1', a: 'Jaipur', b: 'Pink City' },
                { id: 'p2', a: 'Mumbai', b: 'Gateway of India' },
                { id: 'p3', a: 'Kolkata', b: 'Howrah Bridge' },
                { id: 'p4', a: 'Hyderabad', b: 'Charminar' },
                { id: 'p5', a: 'Agra', b: 'Taj Mahal' },
              ],
            },
          };
        } else if (mechanic === 'platformer') {
          payload = {
            params: {
              playerColor: '#38bdf8',
              enemyColor: '#ef4444',
              platformColor: '#334155',
              gravity: 760,
              jumpForce: 390,
              moveSpeed: 220,
              lives: 3,
              levels: 3,
              coinsPerLevel: 8,
              enemiesPerLevel: 3,
            },
          };
        } else if (mechanic === 'tower-defense') {
          payload = {
            params: {
              pathColor: '#475569',
              towerColor: '#06b6d4',
              enemyColor: '#ef4444',
              startingGold: 140,
              lives: 10,
              waves: 4,
              enemiesPerWave: 7,
              towerCost: 50,
            },
          };
        } else if (mechanic === 'prototype3d') {
          const mode = detected.mode ?? 'collector';
          const biome = detected.biome ?? 'fantasy_forest';
          payload = {
            params: {
              mode,
              biome,
              arenaSize: mode === 'space' ? 36 : mode === 'racing3d' ? 40 : 28,
              playerColor: mode === 'space' ? '#38bdf8' : mode === 'racing3d' ? '#f97316' : '#10b981',
              collectibleColor: '#fbbf24',
              obstacleColor: '#ef4444',
              collectibleCount: 8,
              obstacleCount: 4,
              timeLimitSeconds: 70,
              objectiveLabel:
                mode === 'space'
                  ? 'Pilot your starship, scan 8 planetary beacons, and dodge asteroids!'
                  : mode === 'racing3d'
                    ? 'Race the 3D circuit, hit 8 boost checkpoints, and beat rival cars!'
                    : mode === 'survival'
                      ? 'Explore the island, gather 8 survival resources, and evade beasts!'
                      : 'Collect all 8 crystals before time runs out!',
            },
          };
        } else if (mechanic === 'race') {
          payload = {
            params: {
              laps: 2,
              opponents: 3,
              maxSpeed: 340,
              acceleration: 220,
              handling: 270,
              driftBoost: 95,
              nitroPower: 140,
              lives: 3,
              trackCount: 3,
              tracks: [
                { name: 'Neon Expressway', roadColor: '#1e293b', curbColor: '#06b6d4', sceneryColor: '#0f172a', curveIntensity: 0.35 },
                { name: 'Sunset Canyon', roadColor: '#292524', curbColor: '#f97316', sceneryColor: '#451a03', curveIntensity: 0.6 },
                { name: 'Cyber Apex GP', roadColor: '#171717', curbColor: '#ec4899', sceneryColor: '#1e1b4b', curveIntensity: 0.85 },
              ],
            },
          };
        } else if (mechanic === 'dodge') {
          payload = {
            params: {
              playerEmoji: '🐱',
              obstacleEmojis: ['🌶️', '🔥'],
              collectibleEmojis: ['⭐'],
              lives: 3,
              baseSpeed: 180,
              speedRamp: 10,
              spawnEveryMs: 700,
              goalScore: 400,
            },
          };
        } else if (mechanic === 'stack') {
          payload = {
            params: {
              blockColors: ['#f97316', '#f59e0b', '#10b981', '#06b6d4'],
              startWidth: 180,
              speed: 180,
              speedRamp: 10,
              perfectTolerancePx: 6,
              targetLevel: 12,
            },
          };
        } else if (mechanic === 'draw') {
          payload = {
            params: {
              secondsPerPrompt: 45,
              brushColors: ['#0f172a', '#ef4444', '#22c55e', '#3b82f6'],
              brushSizes: [4, 10, 18],
            },
            content: {
              prompts: [
                { id: 'd1', word: 'Rocket', hint: 'Spacecraft' },
                { id: 'd2', word: 'Umbrella', hint: 'Rain gear' },
                { id: 'd3', word: 'Bicycle', hint: 'Two wheels' },
                { id: 'd4', word: 'Mango', hint: 'Summer fruit' },
                { id: 'd5', word: 'Lighthouse', hint: 'Guides ships' },
              ],
            },
          };
        } else {
          payload = {
            params: { secondsPerQuestion: 20, shuffle: false },
            content: {
              questions: [
                { id: 'q1', prompt: 'Which city is called the Pink City of India?', options: ['Jaipur', 'Udaipur', 'Jodhpur', 'Ajmer'], answerIndex: 0, explanation: 'Jaipur buildings were painted pink in 1876.', emoji: '🏰' },
                { id: 'q2', prompt: 'Which city is known as the Silicon Valley of India?', options: ['Pune', 'Bengaluru', 'Chennai', 'Noida'], answerIndex: 1, explanation: 'Bengaluru is India’s top tech hub.', emoji: '💻' },
                { id: 'q3', prompt: 'Where is the Charminar located?', options: ['Hyderabad', 'Lucknow', 'Bhopal', 'Patna'], answerIndex: 0, explanation: 'Charminar stands in old Hyderabad.', emoji: '🕌' },
                { id: 'q4', prompt: 'Which city is famous for the Howrah Bridge?', options: ['Mumbai', 'Kochi', 'Kolkata', 'Surat'], answerIndex: 2, explanation: 'Howrah Bridge spans the Hooghly River in Kolkata.', emoji: '🌉' },
                { id: 'q5', prompt: 'Which city is home to the Taj Mahal?', options: ['Delhi', 'Agra', 'Varanasi', 'Kanpur'], answerIndex: 1, explanation: 'The Taj Mahal is in Agra on the Yamuna river.', emoji: '🏛️' },
              ],
            },
          };
        }
        break;
      }
      case 'theme': {
        payload = {
          palette: {
            primary: '#ea580c',
            accent: '#0284c7',
            background: '#0f172a',
            text: '#f8fafc',
          },
          fontFamily: 'system-ui, -apple-system, sans-serif',
          emoji: { icon: '🎮' },
          audioPreset: 'playful',
        };
        break;
      }
      case 'translate': {
        payload = {
          title: 'भारतीय शहर क्विज़',
          description: 'भारत के शहरों पर आधारित एक तेज़ क्विज़!',
          shareText: 'मैंने यह क्विज़ खेला! आप भी खेलें!',
          items: [
            { prompt: 'भारत का गुलाबी शहर कौन सा है?', options: ['जयपुर', 'उदयपुर', 'जोधपुर', 'अजमेर'], explanation: 'जयपुर को गुलाबी शहर कहा जाता है।' },
            { prompt: 'भारत की सिलिकॉन वैली कौन सा शहर है?', options: ['पुणे', 'बेंगलुरु', 'चेन्नई', 'नोएडा'], explanation: 'बेंगलुरु भारत का प्रमुख टेक शहर है।' },
            { prompt: 'चारमीनार कहाँ स्थित है?', options: ['हैदराबाद', 'लखनऊ', 'भोपाल', 'पटना'], explanation: 'चारमीनार हैदराबाद में है।' },
            { prompt: 'हावड़ा ब्रिज किस शहर में है?', options: ['मुंबई', 'कोच्चि', 'कोलकाता', 'सूरत'], explanation: 'हावड़ा ब्रिज कोलकाता में है।' },
            { prompt: 'ताजमहल किस शहर में है?', options: ['दिल्ली', 'आगरा', 'वाराणसी', 'कानपुर'], explanation: 'ताजमहल आगरा में स्थित है।' },
          ],
        };
        break;
      }
      case 'revise': {
        payload = {
          audio: { preset: 'arcade' },
          scoring: { pointsPerCorrect: 150, timeBonus: 30, streakBonus: 40 },
        };
        break;
      }
      case 'distribution': {
        payload = {
          titleOptions: ['Indian Cities Quiz', 'Guess the City India'],
          description: 'Test your knowledge of iconic Indian cities in this fast HTML5 quiz!',
          tags: ['quiz', 'trivia', 'india', 'educational', 'html5'],
          shareText: 'Can you beat my score in Indian Cities Quiz?',
          perTarget: {
            portal: { headline: 'Play Indian Cities Quiz' },
            'itch.io': { genre: 'Educational', tags: ['quiz', 'trivia'] },
          },
        };
        break;
      }
      case 'review': {
        payload = {
          score: 8,
          strengths: ['Clear rules and concise prompts', 'Good pacing for mobile play'],
          problems: ['Could include a few harder bonus questions'],
          suggestions: ['Add more regional landmarks in the next version'],
        };
        break;
      }
      case 'audio_animation': {
        const conceptMatch = userText.match(/Concept:\s*"([^\n"]+)"/i);
        const lowerAudio = (conceptMatch?.[1] ?? userText).toLowerCase();
        const isUnderwater = lowerAudio.includes('underwater') || lowerAudio.includes('ocean') || lowerAudio.includes('peaceful');
        payload = isUnderwater
          ? {
              audio: {
                preset: 'calm',
                musicGenre: 'ambient',
                sfxVolume: 0.65,
                musicVolume: 0.25,
                mood: 'calm',
                intensity: 'low',
                tempoBpm: 76,
                ambientSoundscape: 'underwater',
                sfxStyle: 'soft_sine',
                pitchShift: 0.85,
                eventCues: {
                  jump: 'bubble_rise',
                  collect: 'pearl_chime',
                  hurt: 'deep_thud',
                  victory: 'ocean_swell',
                  gameOver: 'fade_echo',
                },
              },
              animation: {
                intensity: 'subtle',
                idleStyle: 'gentle_float',
                moveStyle: 'glide',
                jumpSquash: 0.06,
                collectFeedback: 'gentle_ripple',
                enemyMotion: 'smooth_glide',
                transitionStyle: 'fade',
              },
            }
          : {
              audio: {
                preset: 'arcade',
                musicGenre: 'arcade',
                sfxVolume: 0.8,
                musicVolume: 0.32,
                mood: 'energetic',
                intensity: 'high',
                tempoBpm: 142,
                ambientSoundscape: 'arcade',
                sfxStyle: 'synth_pulse',
                pitchShift: 1.15,
                eventCues: {
                  jump: 'boost_up',
                  collect: 'energy_ping',
                  hurt: 'shield_zap',
                  victory: 'fanfare_synth',
                  gameOver: 'power_down',
                },
              },
              animation: {
                intensity: 'juicy',
                idleStyle: 'alert_pulse',
                moveStyle: 'snappy_dash',
                jumpSquash: 0.14,
                collectFeedback: 'neon_flash',
                enemyMotion: 'erratic_dart',
                transitionStyle: 'flash',
              },
            };
        break;
      }
    }

    return {
      content: JSON.stringify(payload),
      model: this.model,
      provider: this.id,
      latencyMs: Date.now() - started,
    };
  }
}


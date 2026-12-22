import type { GdlSpec, MechanicType, UiHudConfig } from '@ai-game-factory/gdl';

export interface ResolvedUiConfig {
  subtitle: string;
  controlsHint: string;
  hud: Required<UiHudConfig>;
}

export interface ResponsiveUiLayout {
  compact: boolean;
  cardWidth: number;
  cardY: number;
  cardHeight: number;
  buttonWidth: number;
  buttonHeight: number;
  buttonGap: number;
  firstButtonY: number;
  hudHeight: number;
}

export function defaultControlsHintForMechanic(spec: GdlSpec): string {
  if (spec.mechanic.type === 'platformer') {
    const combat = spec.mechanic.params.combatEnabled ? ' · F / ATK to Attack' : '';
    return `Move: Arrow Keys / A,D · Jump: Space / W${combat}`;
  }
  const m: MechanicType = spec.mechanic.type;
  if (m === 'dodge') return 'Move: Arrow Keys / A,D or Drag to dodge & collect';
  if (m === 'race') return 'Steer: Left / Right · Boost: Space / Up · Brake: Down';
  if (m === 'quiz' || m === 'guess' || m === 'match') return 'Tap or click options to answer and score';
  if (m === 'stack') return 'Tap or press Space to drop each block accurately';
  if (m === 'draw') return 'Draw on canvas with mouse or touch';
  return 'Use keyboard arrows / WASD or on-screen touch controls';
}

export function resolveUiConfig(spec: GdlSpec): ResolvedUiConfig {
  const m = spec.mechanic.type;
  const hudDefaults: Record<MechanicType, Required<UiHudConfig>> = {
    platformer: {
      showScore: true,
      showLives: true,
      showLevel: true,
      showTimer: false,
      showCollectibles: true,
      objectiveText: 'Collect coins and reach the portal!',
    },
    dodge: {
      showScore: true,
      showLives: true,
      showLevel: false,
      showTimer: false,
      showCollectibles: false,
      objectiveText: 'Catch collectibles and avoid hazards!',
    },
    race: {
      showScore: true,
      showLives: true,
      showLevel: true,
      showTimer: false,
      showCollectibles: false,
      objectiveText: 'Finish all laps ahead of rivals!',
    },
    quiz: {
      showScore: true,
      showLives: false,
      showLevel: true,
      showTimer: true,
      showCollectibles: false,
      objectiveText: 'Answer questions accurately before time runs out!',
    },
    guess: {
      showScore: true,
      showLives: false,
      showLevel: true,
      showTimer: false,
      showCollectibles: false,
      objectiveText: 'Use clues to guess the right answer!',
    },
    match: {
      showScore: true,
      showLives: false,
      showLevel: false,
      showTimer: true,
      showCollectibles: false,
      objectiveText: 'Match all pairs as fast as possible!',
    },
    stack: {
      showScore: true,
      showLives: false,
      showLevel: true,
      showTimer: false,
      showCollectibles: false,
      objectiveText: 'Stack blocks as high as you can!',
    },
    draw: {
      showScore: true,
      showLives: false,
      showLevel: true,
      showTimer: true,
      showCollectibles: false,
      objectiveText: 'Sketch the prompt before the timer ends!',
    },
    'tower-defense': {
      showScore: true,
      showLives: true,
      showLevel: true,
      showTimer: false,
      showCollectibles: false,
      objectiveText: 'Place towers and defend the base!',
    },
    prototype3d: {
      showScore: true,
      showLives: true,
      showLevel: true,
      showTimer: false,
      showCollectibles: true,
      objectiveText: 'Explore, collect items, and complete objectives!',
    },
  };

  const baseHud = hudDefaults[m];
  const customHud = spec.ui?.hud ?? {};
  return {
    subtitle: spec.ui?.subtitle ?? `${m.toUpperCase()} · ${(spec.theme.artStyle ?? 'arcade').toUpperCase()}`,
    controlsHint: spec.ui?.controlsHint ?? defaultControlsHintForMechanic(spec),
    hud: {
      showScore: customHud.showScore ?? baseHud.showScore,
      showLives: customHud.showLives ?? baseHud.showLives,
      showLevel: customHud.showLevel ?? baseHud.showLevel,
      showTimer: customHud.showTimer ?? baseHud.showTimer,
      showCollectibles: customHud.showCollectibles ?? baseHud.showCollectibles,
      objectiveText: customHud.objectiveText ?? baseHud.objectiveText,
    },
  };
}

export function formatHudText(
  hud: Required<UiHudConfig>,
  state: {
    level?: number;
    maxLevels?: number;
    lives?: number;
    score?: number;
    coinsCollected?: number;
    coinsTotal?: number;
    timerSec?: number;
  },
): string {
  const parts: string[] = [];
  if (hud.showLevel && state.level !== undefined) {
    parts.push(state.maxLevels ? `LVL ${state.level}/${state.maxLevels}` : `LVL ${state.level}`);
  }
  if (hud.showLives && state.lives !== undefined) {
    parts.push(`♥ ${state.lives}`);
  }
  if (hud.showCollectibles && state.coinsCollected !== undefined && state.coinsTotal !== undefined) {
    parts.push(`🪙 ${state.coinsCollected}/${state.coinsTotal}`);
  }
  if (hud.showTimer && state.timerSec !== undefined) {
    parts.push(`⏱ ${Math.max(0, Math.ceil(state.timerSec))}s`);
  }
  if (hud.showScore && state.score !== undefined) {
    parts.push(`SCORE ${state.score}`);
  }
  return parts.join(' · ');
}

export function computeResponsiveLayout(width: number, height: number): ResponsiveUiLayout {
  const compact = height < 520;
  const cardWidth = Math.min(340, width - 28);
  const cardHeight = compact ? 196 : 224;
  const cardY = compact ? 124 : 180;
  const buttonWidth = Math.min(240, width - 40);
  const buttonHeight = compact ? 44 : 48;
  const buttonGap = compact ? 8 : 12;
  const firstButtonY = cardY + cardHeight / 2 + (compact ? 32 : 44);
  return {
    compact,
    cardWidth,
    cardY,
    cardHeight,
    buttonWidth,
    buttonHeight,
    buttonGap,
    firstButtonY,
    hudHeight: compact ? 36 : 40,
  };
}

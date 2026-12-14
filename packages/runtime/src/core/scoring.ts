import type { ScoringSection } from '@ai-game-factory/gdl';

export interface ScoreCalculationInput {
  scoring: ScoringSection;
  correct: boolean;
  remainingRatio: number;
  currentStreak: number;
}

export interface ScoreCalculationResult {
  pointsEarned: number;
  nextStreak: number;
}

export function calculateScore({
  scoring,
  correct,
  remainingRatio,
  currentStreak,
}: ScoreCalculationInput): ScoreCalculationResult {
  if (!correct) {
    return { pointsEarned: 0, nextStreak: 0 };
  }

  const nextStreak = currentStreak + 1;
  const clampedRatio = Math.min(1, Math.max(0, remainingRatio));
  const timePart = Math.round(scoring.timeBonus * clampedRatio);
  const streakPart = nextStreak > 1 ? scoring.streakBonus * (nextStreak - 1) : 0;

  return {
    pointsEarned: Math.round(scoring.pointsPerCorrect + timePart + streakPart),
    nextStreak,
  };
}


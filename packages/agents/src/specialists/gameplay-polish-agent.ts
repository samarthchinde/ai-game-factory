import type { MechanicType } from '@ai-game-factory/gdl';
import { buildContentPrompt, type LLMRouter } from '@ai-game-factory/llm';

export interface GameplayPolishOutput {
  params: Record<string, unknown>;
  content?: Record<string, unknown>;
  attempts: number;
}

export async function runGameplayPolishAgent(input: {
  jobId: string;
  mechanic: MechanicType;
  title: string;
  prompt: string;
  itemCount: number;
  difficulty: 'easy' | 'medium' | 'hard';
  router: LLMRouter;
}): Promise<GameplayPolishOutput> {
  if (input.mechanic === 'prototype3d') {
    const counts =
      input.difficulty === 'hard'
        ? { collectibleCount: 12, obstacleCount: 7, timeLimitSeconds: 45 }
        : input.difficulty === 'easy'
          ? { collectibleCount: 6, obstacleCount: 2, timeLimitSeconds: 75 }
          : { collectibleCount: 8, obstacleCount: 4, timeLimitSeconds: 60 };
    return {
      params: {
        arenaSize: 24,
        playerColor: '#38bdf8',
        collectibleColor: '#fbbf24',
        obstacleColor: '#ef4444',
        ...counts,
      },
      attempts: 1,
    };
  }

  const contentPrompt = buildContentPrompt(
    input.mechanic,
    input.title,
    `${input.prompt} (difficulty: ${input.difficulty})`,
    input.itemCount,
  );

  const contentRes = await input.router.callJSON<{
    params: Record<string, unknown>;
    content?: Record<string, unknown>;
  }>({
    jobId: input.jobId,
    task: 'content',
    system: contentPrompt.system,
    user: contentPrompt.user,
    maxTokens: contentPrompt.maxTokens,
    validate: (v) => {
      if (!v || typeof v !== 'object') return { ok: false, issues: ['Expected object'] };
      const obj = v as Record<string, unknown>;
      if (!obj.params || typeof obj.params !== 'object') {
        return { ok: false, issues: ['Missing params object'] };
      }
      return {
        ok: true,
        data: obj as { params: Record<string, unknown>; content?: Record<string, unknown> },
      };
    },
  });

  // Tune difficulty progression parameters safely
  const tunedParams = { ...contentRes.data.params };
  const sec = tunedParams.secondsPerQuestion;
  if (input.mechanic === 'quiz' && typeof sec === 'number') {
    if (input.difficulty === 'easy') tunedParams.secondsPerQuestion = Math.max(25, sec);
    if (input.difficulty === 'hard') tunedParams.secondsPerQuestion = Math.min(12, sec);
  }

  return {
    params: tunedParams,
    content: contentRes.data.content,
    attempts: contentRes.attempts,
  };
}

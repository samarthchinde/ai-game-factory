import { getAllowedMechanicParams, type MechanicType } from '@ai-game-factory/gdl';
import { buildContentPrompt, buildContentRepairPrompt, type LLMRouter } from '@ai-game-factory/llm';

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
  previousOutput?: { params: Record<string, unknown>; content?: Record<string, unknown> };
  repairIssues?: string;
}): Promise<GameplayPolishOutput> {
  const contentPrompt =
    input.repairIssues && input.previousOutput
      ? buildContentRepairPrompt({
          mechanic: input.mechanic,
          title: input.title,
          previousJson: JSON.stringify(input.previousOutput),
          issues: input.repairIssues,
        })
      : buildContentPrompt(
          input.mechanic,
          input.title,
          `${input.prompt} (difficulty: ${input.difficulty})`,
          input.itemCount,
        );

  const allowedParams = getAllowedMechanicParams(input.mechanic);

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
      if (!obj.params || typeof obj.params !== 'object' || Array.isArray(obj.params)) {
        return { ok: false, issues: ['Missing params object'] };
      }
      const p = obj.params as Record<string, unknown>;
      const extraKeys = Object.keys(p).filter((k) => !allowedParams.includes(k));
      if (extraKeys.length > 0) {
        return {
          ok: false,
          issues: extraKeys.map(
            (k) =>
              `$.mechanic.params: unexpected property "${k}" (received ${JSON.stringify(p[k])}) for mechanic "${input.mechanic}". Allowed params: [${allowedParams.join(', ')}]`,
          ),
        };
      }
      return {
        ok: true,
        data: obj as { params: Record<string, unknown>; content?: Record<string, unknown> },
      };
    },
  });

  // Tune difficulty progression parameters safely across all mechanics
  const tunedParams = { ...contentRes.data.params };
  const sec = tunedParams.secondsPerQuestion;
  if (input.mechanic === 'quiz' && typeof sec === 'number') {
    if (input.difficulty === 'easy') tunedParams.secondsPerQuestion = Math.max(25, sec);
    if (input.difficulty === 'hard') tunedParams.secondsPerQuestion = Math.min(12, sec);
  } else if (input.mechanic === 'race') {
    const maxSpeed = typeof tunedParams.maxSpeed === 'number' ? tunedParams.maxSpeed : 340;
    const opponents = typeof tunedParams.opponents === 'number' ? tunedParams.opponents : 3;
    if (input.difficulty === 'easy') {
      tunedParams.maxSpeed = Math.min(310, maxSpeed);
      tunedParams.lives = Math.max(4, typeof tunedParams.lives === 'number' ? tunedParams.lives : 3);
    } else if (input.difficulty === 'hard') {
      tunedParams.maxSpeed = Math.max(380, maxSpeed);
      tunedParams.opponents = Math.max(4, opponents);
    }
  } else if (input.mechanic === 'dodge') {
    const lives = typeof tunedParams.lives === 'number' ? tunedParams.lives : 3;
    const baseSpeed = typeof tunedParams.baseSpeed === 'number' ? tunedParams.baseSpeed : 180;
    const speedRamp = typeof tunedParams.speedRamp === 'number' ? tunedParams.speedRamp : 12;
    if (input.difficulty === 'easy') {
      tunedParams.lives = Math.max(4, lives);
      tunedParams.baseSpeed = Math.min(160, baseSpeed);
      tunedParams.speedRamp = Math.min(10, speedRamp);
    } else if (input.difficulty === 'hard') {
      tunedParams.lives = Math.min(2, lives);
      tunedParams.baseSpeed = Math.max(230, baseSpeed);
      tunedParams.speedRamp = Math.max(20, speedRamp);
    }
  } else if (input.mechanic === 'stack') {
    const speed = typeof tunedParams.speed === 'number' ? tunedParams.speed : 180;
    const tol = typeof tunedParams.perfectTolerancePx === 'number' ? tunedParams.perfectTolerancePx : 10;
    if (input.difficulty === 'easy') {
      tunedParams.speed = Math.min(160, speed);
      tunedParams.perfectTolerancePx = Math.max(14, tol);
    } else if (input.difficulty === 'hard') {
      tunedParams.speed = Math.max(230, speed);
      tunedParams.perfectTolerancePx = Math.min(6, tol);
    }
  } else if (input.mechanic === 'match' && typeof tunedParams.timeLimitSeconds === 'number') {
    const tl = tunedParams.timeLimitSeconds;
    if (input.difficulty === 'easy') tunedParams.timeLimitSeconds = Math.max(120, tl);
    if (input.difficulty === 'hard') tunedParams.timeLimitSeconds = Math.min(60, tl);
  } else if (input.mechanic === 'guess' && typeof tunedParams.maxAttempts === 'number') {
    const ma = tunedParams.maxAttempts;
    if (input.difficulty === 'easy') tunedParams.maxAttempts = Math.max(4, ma);
    if (input.difficulty === 'hard') tunedParams.maxAttempts = Math.min(2, ma);
  } else if (input.mechanic === 'platformer') {
    tunedParams.difficulty = input.difficulty;
    if (typeof tunedParams.seed !== 'number') {
      const h = Array.from(input.title).reduce((acc, ch) => (acc * 33 + ch.charCodeAt(0)) >>> 0, 5381);
      tunedParams.seed = h % 1_000_000;
    }
    if (tunedParams.checkpoints === undefined) {
      tunedParams.checkpoints = true;
    }
    const promptText = input.prompt.toLowerCase();
    if (tunedParams.combatEnabled === undefined) {
      tunedParams.combatEnabled = /\b(fight|combat|attack|sword|battle|slash|defeat enemies)\b/.test(promptText);
    }
    if (tunedParams.enemyBehavior === undefined) {
      tunedParams.enemyBehavior =
        input.difficulty === 'hard' || tunedParams.combatEnabled ? 'mixed' : 'patrol';
    }
    const lives = typeof tunedParams.lives === 'number' ? tunedParams.lives : 3;
    const enemies = typeof tunedParams.enemiesPerLevel === 'number' ? tunedParams.enemiesPerLevel : 2;
    const spikes = typeof tunedParams.spikesPerLevel === 'number' ? tunedParams.spikesPerLevel : 2;
    const grav = typeof tunedParams.gravity === 'number' ? tunedParams.gravity : 900;
    const minJump = Math.ceil(Math.sqrt(2 * grav * 96));
    if (typeof tunedParams.jumpForce !== 'number' || tunedParams.jumpForce < minJump) {
      tunedParams.jumpForce = Math.min(720, minJump);
    }
    if (input.difficulty === 'easy') {
      tunedParams.lives = Math.max(4, lives);
      tunedParams.enemiesPerLevel = Math.min(2, enemies);
      tunedParams.spikesPerLevel = Math.min(1, spikes);
    } else if (input.difficulty === 'hard') {
      tunedParams.lives = Math.min(3, lives);
      tunedParams.enemiesPerLevel = Math.max(3, enemies);
      tunedParams.spikesPerLevel = Math.max(3, spikes);
      tunedParams.movingPlatforms = true;
    }

    if (Array.isArray(tunedParams.objectives)) {
      const finalCoins = typeof tunedParams.coinsPerLevel === 'number' ? tunedParams.coinsPerLevel : 8;
      const finalEnemies = typeof tunedParams.enemiesPerLevel === 'number' ? tunedParams.enemiesPerLevel : 3;
      tunedParams.objectives = tunedParams.objectives
        .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
        .map((o) => {
          const objType = String(o.type ?? '');
          let reqCount = typeof o.requiredCount === 'number' ? Math.max(1, Math.round(o.requiredCount)) : 1;
          if (objType === 'collect_items') {
            reqCount = Math.min(reqCount, finalCoins);
          } else if (objType === 'collect_key_items') {
            reqCount = Math.min(reqCount, 8);
          } else if (objType === 'defeat_enemies') {
            reqCount = Math.min(reqCount, finalEnemies);
          } else if (objType === 'activate_checkpoint' || objType === 'reach_exit') {
            reqCount = 1;
          }
          return { ...o, requiredCount: reqCount };
        });
    }
  }

  return {
    params: tunedParams,
    content: contentRes.data.content,
    attempts: contentRes.attempts,
  };
}

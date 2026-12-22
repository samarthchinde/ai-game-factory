import type {
  ArtStyle,
  AssetManifestEntry,
  GameType,
  GdlSpec,
  MechanicType,
} from '@ai-game-factory/gdl';
import type { LLMRouter } from '@ai-game-factory/llm';
import type { QAReport } from '@ai-game-factory/qa';

export type VersionSource = 'agent' | 'human' | 'template';

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'warn' | 'skipped';

export interface StepUpdate {
  name: string;
  status: StepStatus;
  attempts: number;
  detail?: Record<string, unknown>;
}

export interface GenerationOptions {
  title?: string;
  mechanic?: MechanicType | 'auto';
  gameType?: GameType | 'auto';
  artStyle?: ArtStyle | 'auto';
  difficulty?: 'easy' | 'medium' | 'hard';
  locales?: string[];
  audience?: string;
  audioEnabled?: boolean;
  animationEnabled?: boolean;
  visualPolishEnabled?: boolean;
}

export interface DirectorPlan {
  title: string;
  mechanic: MechanicType;
  gameType: GameType;
  audience: string;
  locales: string[];
  difficulty: 'easy' | 'medium' | 'hard';
  artStyle: ArtStyle;
  themeDirection: string;
  itemCount: number;
  tone: string;
  coreLoop?: string;
  controls?: string;
  progression?: string;
  replayability?: string;
}

export interface PipelineCallbacks {
  onStepStart(name: string, attempts?: number): void;
  onStepComplete(name: string, attempts: number, detail?: Record<string, unknown>): void;
  onStepWarn(name: string, attempts: number, detail?: Record<string, unknown>): void;
  onStepSkip?(name: string, reason: string): void;
  onStepFail(name: string, attempts: number, detail?: Record<string, unknown>): void;
  isCancelled(): boolean;
  saveVersion(input: {
    spec: GdlSpec;
    parentVersionId?: string | null;
    source: VersionSource;
    listingJson?: string | null;
  }): { id: string; number: number };
  saveBuild(input: {
    versionId: string;
    path: string;
    hash: string;
    sizeBytes: number;
    status: string;
  }): { id: string };
  saveQaReport(input: { buildId: string; passed: boolean; report: QAReport }): void;
  saveReview(input: {
    versionId: string;
    decision: string;
    notes: string;
    reviewer: string;
  }): void;
  saveAssets?(versionId: string, assets: AssetManifestEntry[]): void;
  updateProject(input: { name?: string; status?: string }): void;
}

export interface GenerationPipelineInput {
  jobId: string;
  projectId: string;
  prompt?: string;
  templateId?: string;
  options?: GenerationOptions;
  router: LLMRouter;
  buildsDir: string;
  publicBaseUrl: string;
  qaBrowser: boolean;
  callbacks: PipelineCallbacks;
}

export type MechanicType =
  | 'quiz'
  | 'guess'
  | 'match'
  | 'dodge'
  | 'race'
  | 'stack'
  | 'draw'
  | 'platformer'
  | 'tower-defense'
  | 'prototype3d';

export type GameType = '2d' | '3d-prototype';

export type ArtStyle = 'cartoon' | 'pixel' | 'minimalist' | 'fantasy' | 'futuristic' | 'casual';
export type BackgroundStyle = 'gradient' | 'starfield' | 'grid' | 'waves' | 'particles';
export type MusicGenre = 'upbeat' | 'ambient' | 'arcade' | 'puzzle' | 'none';

export type AssetType =
  | 'sprite'
  | 'background'
  | 'audio'
  | 'ui'
  | 'spritesheet'
  | 'tilemap'
  | 'material'
  | 'hdri'
  | 'model3d';

export type AssetFormat =
  | 'svg'
  | 'png'
  | 'webp'
  | 'webaudio'
  | 'glb'
  | 'gltf'
  | 'json'
  | 'tmj'
  | 'hdr'
  | 'exr';

export interface SpriteAnimationDef {
  start: number;
  end: number;
  frameRate: number;
  repeat?: number;
}

export interface SpriteSheetSpec {
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  animations?: Record<string, SpriteAnimationDef>;
}

export interface AssetManifestEntry {
  id: string;
  name: string;
  type: AssetType;
  path?: string;
  storageKey?: string;
  sha256?: string;
  dataUri?: string;
  format?: AssetFormat;
  width?: number;
  height?: number;
  status?: 'ready' | 'fallback' | 'failed';
  spriteSheet?: SpriteSheetSpec;
  provider: string;
  modelId: string;
  modelVersion?: string;
  source: string;
  licence: string;
  attribution?: string;
  commercialSafe: 'yes' | 'restricted' | 'unknown';
  prompt?: string;
}

export type LocalizedText = string | Record<string, string>;

export const WEB_SAFE_FONT_FAMILIES = [
  'system-ui, -apple-system, sans-serif',
  'Georgia, serif',
  '"Trebuchet MS", sans-serif',
  '"Courier New", monospace',
  'Verdana, sans-serif',
] as const;

export type WebSafeFontFamily = (typeof WEB_SAFE_FONT_FAMILIES)[number];

export type AudioPreset = 'playful' | 'calm' | 'arcade' | 'none';
export type InputMode = 'tap' | 'move' | 'action';

export interface IdentitySection {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  locales: string[];
  ageRating: 'all';
}

export interface ScoringSection {
  pointsPerCorrect: number;
  timeBonus: number;
  streakBonus: number;
}

export interface AnimationDesignSpec {
  idleStyle: 'gentle_float' | 'breathe' | 'hover_bob' | 'alert_pulse';
  moveStyle: 'glide' | 'bouncy_run' | 'snappy_dash' | 'march';
  jumpSquash: number;
  collectFeedback: 'sparkle_burst' | 'gentle_ripple' | 'neon_flash';
  enemyMotion: 'smooth_glide' | 'erratic_dart' | 'heavy_patrol';
  transitionStyle: 'fade' | 'flash' | 'slide';
}

export interface AudioDesignSpec {
  mood: 'calm' | 'mysterious' | 'energetic' | 'heroic' | 'tense' | 'playful';
  intensity: 'low' | 'medium' | 'high';
  tempoBpm: number;
  ambientSoundscape: 'underwater' | 'forest' | 'cyber_city' | 'dungeon' | 'space' | 'arcade' | 'none';
  sfxStyle: 'soft_sine' | 'warm_triangle' | 'crisp_chiptune' | 'synth_pulse';
  pitchShift: number;
  eventCues?: {
    jump?: string;
    collect?: string;
    hurt?: string;
    checkpoint?: string;
    victory?: string;
    gameOver?: string;
  };
}

export interface ThemeSection {
  palette: {
    primary: string;
    accent: string;
    background: string;
    text: string;
  };
  fontFamily: WebSafeFontFamily;
  emoji: {
    icon: string;
  };
  artStyle?: ArtStyle;
  backgroundStyle?: BackgroundStyle;
  animations?: {
    enabled: boolean;
    intensity: 'subtle' | 'normal' | 'juicy';
    design?: AnimationDesignSpec;
  };
}

export interface AudioSection {
  preset: AudioPreset;
  sfxVolume?: number;
  music?: {
    enabled: boolean;
    genre: MusicGenre;
    volume: number;
  };
  design?: AudioDesignSpec;
}

export interface SocialSection {
  scorecard: boolean;
  shareText: LocalizedText;
}

export interface MonetisationSection {
  adMoments: string[];
}

export interface DistributionSection {
  targets: string[];
}

export interface QuizQuestion {
  id?: string;
  prompt: LocalizedText;
  options: LocalizedText[];
  answerIndex: number;
  explanation?: LocalizedText;
  emoji?: string;
}

export interface QuizParams {
  secondsPerQuestion: number;
  shuffle: boolean;
}

export interface QuizContent {
  questions: QuizQuestion[];
}

export interface GuessItem {
  id?: string;
  answer: LocalizedText;
  aliases?: string[];
  clues: LocalizedText[];
  options: LocalizedText[];
  emoji?: string;
}

export interface GuessParams {
  maxAttempts: number;
  pointsDecayPerClue: number;
}

export interface GuessContent {
  items: GuessItem[];
}

export interface MatchPair {
  id?: string;
  a: LocalizedText;
  b: LocalizedText;
}

export interface MatchParams {
  mode: 'memory' | 'pairs';
  timeLimitSeconds?: number;
}

export interface MatchContent {
  pairs: MatchPair[];
}

export interface DodgeParams {
  playerEmoji: string;
  obstacleEmojis: string[];
  collectibleEmojis: string[];
  lives: number;
  baseSpeed: number;
  speedRamp: number;
  spawnEveryMs: number;
  goalScore?: number;
}

export interface RaceTrackConfig {
  name: string;
  roadColor: string;
  curbColor: string;
  sceneryColor: string;
  curveIntensity: number;
}

export interface RaceParams {
  laps: number;
  opponents: number;
  maxSpeed: number;
  acceleration: number;
  handling: number;
  driftBoost: number;
  nitroPower: number;
  lives: number;
  trackCount: number;
  tracks: RaceTrackConfig[];
}

export interface StackParams {
  blockColors: string[];
  startWidth: number;
  speed: number;
  speedRamp: number;
  perfectTolerancePx: number;
  targetLevel?: number;
}

export interface DrawPrompt {
  id?: string;
  word: LocalizedText;
  hint?: LocalizedText;
}

export interface DrawParams {
  secondsPerPrompt: number;
  brushColors: string[];
  brushSizes: number[];
}

export interface DrawContent {
  prompts: DrawPrompt[];
}

export type PlatformerCollectibleType =
  | 'coin'
  | 'crystal'
  | 'gem'
  | 'key'
  | 'orb'
  | 'treasure';

export type PlatformerEnemyArchetype = 'ground_patrol' | 'flying' | 'chase';

export type PlatformerObjectiveType =
  | 'collect_items'
  | 'collect_key_items'
  | 'activate_checkpoint'
  | 'reach_exit'
  | 'defeat_enemies';

export interface PlatformerObjective {
  id: string;
  name: string;
  description: string;
  type: PlatformerObjectiveType;
  itemType?: PlatformerCollectibleType | 'enemy' | 'checkpoint' | 'exit';
  requiredCount: number;
}

export interface PlatformerParams {
  playerColor: string;
  enemyColor: string;
  platformColor: string;
  gravity: number;
  jumpForce: number;
  moveSpeed: number;
  lives: number;
  levels: number;
  coinsPerLevel: number;
  enemiesPerLevel: number;
  spikesPerLevel?: number;
  movingPlatforms?: boolean;
  difficulty?: 'easy' | 'medium' | 'hard';
  seed?: number;
  checkpoints?: boolean;
  combatEnabled?: boolean;
  enemyBehavior?: 'patrol' | 'chase' | 'mixed';
  collectibleType?: PlatformerCollectibleType;
  enemyArchetypes?: PlatformerEnemyArchetype[];
  objectives?: PlatformerObjective[];
}

export interface TowerDefenseParams {
  pathColor: string;
  towerColor: string;
  enemyColor: string;
  startingGold: number;
  lives: number;
  waves: number;
  enemiesPerWave: number;
  towerCost: number;
}

export type Prototype3DMode = 'collector' | 'survival' | 'racing3d' | 'space';

export interface Prototype3DParams {
  arenaSize: number;
  playerColor: string;
  collectibleColor: string;
  obstacleColor: string;
  collectibleCount: number;
  obstacleCount: number;
  timeLimitSeconds: number;
  biome?: 'fantasy_forest' | 'futuristic_cyber' | 'cartoon_island' | 'deep_space' | 'race_circuit';
  mode?: Prototype3DMode;
  objectiveLabel?: string;
  collectibleName?: string;
  enemyName?: string;
}

export type MechanicSection =
  | { type: 'quiz'; params: QuizParams }
  | { type: 'guess'; params: GuessParams }
  | { type: 'match'; params: MatchParams }
  | { type: 'dodge'; params: DodgeParams }
  | { type: 'race'; params: RaceParams }
  | { type: 'stack'; params: StackParams }
  | { type: 'draw'; params: DrawParams }
  | { type: 'platformer'; params: PlatformerParams }
  | { type: 'tower-defense'; params: TowerDefenseParams }
  | { type: 'prototype3d'; params: Prototype3DParams };

export interface UiHudConfig {
  showScore?: boolean;
  showLives?: boolean;
  showLevel?: boolean;
  showTimer?: boolean;
  showCollectibles?: boolean;
  objectiveText?: string;
}

export interface UiConfig {
  subtitle?: string;
  controlsHint?: string;
  hud?: UiHudConfig;
}

export interface GdlBaseSpec {
  gdlVersion: '1.0';
  gameType?: GameType;
  identity: IdentitySection;
  scoring: ScoringSection;
  input: InputMode[];
  theme: ThemeSection;
  audio: AudioSection;
  ui?: UiConfig;
  strings: Record<string, Record<string, string>>;
  social: SocialSection;
  monetisation: MonetisationSection;
  distribution: DistributionSection;
  assets?: AssetManifestEntry[];
}

export interface QuizSpec extends GdlBaseSpec {
  mechanic: { type: 'quiz'; params: QuizParams };
  content: QuizContent;
}

export interface GuessSpec extends GdlBaseSpec {
  mechanic: { type: 'guess'; params: GuessParams };
  content: GuessContent;
}

export interface MatchSpec extends GdlBaseSpec {
  mechanic: { type: 'match'; params: MatchParams };
  content: MatchContent;
}

export interface DodgeSpec extends GdlBaseSpec {
  mechanic: { type: 'dodge'; params: DodgeParams };
  content?: Record<string, never>;
}

export interface RaceSpec extends GdlBaseSpec {
  mechanic: { type: 'race'; params: RaceParams };
  content?: Record<string, never>;
}

export interface StackSpec extends GdlBaseSpec {
  mechanic: { type: 'stack'; params: StackParams };
  content?: Record<string, never>;
}

export interface DrawSpec extends GdlBaseSpec {
  mechanic: { type: 'draw'; params: DrawParams };
  content: DrawContent;
}

export interface PlatformerSpec extends GdlBaseSpec {
  mechanic: { type: 'platformer'; params: PlatformerParams };
  content?: Record<string, never>;
}

export interface TowerDefenseSpec extends GdlBaseSpec {
  mechanic: { type: 'tower-defense'; params: TowerDefenseParams };
  content?: Record<string, never>;
}

export interface Prototype3DSpec extends GdlBaseSpec {
  mechanic: { type: 'prototype3d'; params: Prototype3DParams };
  content?: Record<string, never>;
}

export type GdlSpec =
  | QuizSpec
  | GuessSpec
  | MatchSpec
  | DodgeSpec
  | RaceSpec
  | StackSpec
  | DrawSpec
  | PlatformerSpec
  | TowerDefenseSpec
  | Prototype3DSpec;

export interface ValidationIssue {
  path: string;
  code: string;
  message: string;
  mechanic?: string;
  invalidProperty?: string;
  expectedProperties?: string[];
  receivedValue?: unknown;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
}

export interface NormalizeResult {
  spec: GdlSpec;
  repairs: string[];
}

export interface GameTemplate {
  id: string;
  name: string;
  description: string;
  mechanic: MechanicType;
  spec: GdlSpec;
}


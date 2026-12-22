import type { AssetManifestEntry, Prototype3DSpec } from '@ai-game-factory/gdl';

export type CapabilityStatus =
  | 'available_locally'
  | 'available_external'
  | 'requires_installation'
  | 'requires_hardware'
  | 'unavailable';

export interface CapabilityEntry {
  id: string;
  name: string;
  status: CapabilityStatus;
  provider: string;
  hardwareNote: string;
}

export interface CapabilityReport {
  ok: boolean;
  pythonVersion: string;
  vendorPresent: boolean;
  codeAssetReady: boolean;
  hasTorch: boolean;
  cudaAvailable: boolean;
  vramMb: number;
  capabilities: CapabilityEntry[];
  error?: string;
}

export type Asset3DRole = 'hero' | 'collectible' | 'enemy' | 'environment_prop';

export interface Planned3DAssetTask {
  id: string;
  role: Asset3DRole;
  subject: string;
  spec: Record<string, unknown>;
}

export interface Generated3DAsset {
  id: string;
  role: Asset3DRole;
  subject: string;
  ok: boolean;
  glbPath: string | null;
  relativePath: string;
  dataUri?: string;
  sizeBytes: number;
  triangles: number;
  forwardAxis: string;
  partIds: string[];
  provider: string;
  licence: string;
  commercialSafe: 'yes' | 'restricted' | 'unknown';
  fallbackUsed: boolean;
  warnings: string[];
  failures: string[];
}

export interface GameFactory3AResult {
  ok: boolean;
  themeBiome: 'fantasy_forest' | 'futuristic_cyber' | 'cartoon_island' | 'deep_space' | 'race_circuit';
  assets: Generated3DAsset[];
  manifestEntries: AssetManifestEntry[];
  capabilities: CapabilityReport;
  warnings: string[];
}

export interface Plan3DInput {
  spec: Prototype3DSpec;
  prompt?: string;
}


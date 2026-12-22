import type {
  ArtStyle,
  AssetFormat,
  AssetManifestEntry,
  AssetType,
  MechanicType,
  SpriteSheetSpec,
} from '@ai-game-factory/gdl';

export type AssetAdapterId =
  | 'comfyui'
  | 'kenney'
  | 'tiled'
  | 'pixelorama'
  | 'polyhaven'
  | 'blender'
  | 'material-maker'
  | 'procedural';

export interface AdapterHealthStatus {
  id: AssetAdapterId;
  configured: boolean;
  reachable: boolean;
  gpuRequired: boolean;
  checkedAt: string;
  error?: string;
  note?: string;
}

export interface VisualStyleBrief {
  artStyle: ArtStyle;
  themeDirection: string;
  lighting: string;
  proportions: string;
  palette: {
    primary: string;
    accent: string;
    background: string;
    text: string;
  };
  seed?: number;
}

export interface AssetRequest {
  id: string;
  name: string;
  type: AssetType;
  format?: AssetFormat;
  prompt: string;
  artStyle: ArtStyle;
  mechanic: MechanicType;
  palette?: {
    primary: string;
    accent: string;
    background: string;
    text: string;
  };
  styleBrief?: VisualStyleBrief;
  width?: number;
  height?: number;
  tags?: string[];
  excludeCatalogIds?: string[];
}

export interface AssetAdapterOutput {
  buffer: Buffer;
  format: AssetFormat;
  provider: string;
  modelId: string;
  modelVersion?: string;
  source: 'generated-ai' | 'generated-procedural' | 'curated-cc0' | 'imported-user';
  licence: string;
  attribution?: string;
  commercialSafe: 'yes' | 'restricted' | 'unknown';
  width?: number;
  height?: number;
  spriteSheet?: SpriteSheetSpec;
  metadata?: Record<string, unknown>;
}

export interface AssetAdapter {
  readonly id: AssetAdapterId;
  readonly gpuRequired: boolean;
  probe(): Promise<AdapterHealthStatus>;
  generateOrFetch(req: AssetRequest): Promise<AssetAdapterOutput | null>;
}

export interface OrchestratedAssetResult {
  entry: AssetManifestEntry;
  sizeBytes: number;
  deduplicated: boolean;
  metadata?: Record<string, unknown>;
  warnings: string[];
}


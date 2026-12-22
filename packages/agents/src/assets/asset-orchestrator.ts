import type { AssetManifestEntry } from '@ai-game-factory/gdl';
import { AssetStorage } from './asset-storage.js';
import { GpuWorkloadScheduler } from './gpu-scheduler.js';
import { ProceduralSvgAdapter } from './procedural-adapter.js';
import type {
  AdapterHealthStatus,
  AssetAdapter,
  AssetAdapterId,
  AssetRequest,
  OrchestratedAssetResult,
} from './types.js';

export interface AssetOrchestratorOptions {
  dataDir: string;
  allowSimultaneousGpu?: boolean;
  includeProceduralFallback?: boolean;
}

export class AssetOrchestrator {
  public readonly storage: AssetStorage;
  public readonly gpuScheduler: GpuWorkloadScheduler;
  private readonly adapters = new Map<AssetAdapterId, AssetAdapter>();

  constructor(options: AssetOrchestratorOptions) {
    this.storage = new AssetStorage(options.dataDir);
    this.gpuScheduler = new GpuWorkloadScheduler({
      allowSimultaneousGpu: options.allowSimultaneousGpu ?? false,
    });
    if (options.includeProceduralFallback !== false) {
      this.registerAdapter(new ProceduralSvgAdapter());
    }
  }

  registerAdapter(adapter: AssetAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  listAdapterIds(): AssetAdapterId[] {
    return Array.from(this.adapters.keys());
  }

  async probeAll(): Promise<AdapterHealthStatus[]> {
    const statuses: AdapterHealthStatus[] = [];
    for (const adapter of this.adapters.values()) {
      try {
        statuses.push(await adapter.probe());
      } catch (err) {
        statuses.push({
          id: adapter.id,
          configured: true,
          reachable: false,
          gpuRequired: adapter.gpuRequired,
          checkedAt: new Date().toISOString(),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return statuses;
  }

  async resolveAsset(
    req: AssetRequest,
    preferredOrder?: AssetAdapterId[],
  ): Promise<OrchestratedAssetResult> {
    const order = preferredOrder ?? [...this.listAdapterIds().filter((id) => id !== 'procedural'), 'procedural'];
    const warnings: string[] = [];

    for (let i = 0; i < order.length; i++) {
      const id = order[i]!;
      const adapter = this.adapters.get(id);
      if (!adapter) {
        warnings.push(`Adapter "${id}" is not registered; skipping.`);
        continue;
      }

      const health = await adapter.probe().catch((err): AdapterHealthStatus => ({
        id,
        configured: true,
        reachable: false,
        gpuRequired: adapter.gpuRequired,
        checkedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : String(err),
      }));

      if (!health.reachable) {
        warnings.push(
          `Adapter "${id}" unavailable (${health.error ?? 'probe failed'}); trying next fallback.`,
        );
        continue;
      }

      try {
        const output = adapter.gpuRequired
          ? await this.gpuScheduler.run(() => adapter.generateOrFetch(req))
          : await adapter.generateOrFetch(req);

        if (!output) {
          warnings.push(`Adapter "${id}" returned no output for "${req.id}"; trying next fallback.`);
          continue;
        }

        const stored = this.storage.storeBuffer(output.buffer, output.format);
        const isFallback = i > 0 && warnings.length > 0;
        const safeId = req.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const relPath =
          output.format === 'glb' || output.format === 'gltf'
            ? `assets/3d/${safeId}.${output.format}`
            : `assets/${safeId}.${output.format}`;

        const entry: AssetManifestEntry = {
          id: req.id,
          name: req.name,
          type: output.spriteSheet ? 'spritesheet' : req.type,
          path: relPath,
          storageKey: stored.storageKey,
          sha256: stored.sha256,
          format: output.format,
          ...(output.width ? { width: output.width } : {}),
          ...(output.height ? { height: output.height } : {}),
          ...(output.spriteSheet ? { spriteSheet: output.spriteSheet } : {}),
          status: isFallback ? 'fallback' : 'ready',
          provider: output.provider,
          modelId: output.modelId,
          ...(output.modelVersion ? { modelVersion: output.modelVersion } : {}),
          source: output.source,
          licence: output.licence,
          ...(output.attribution ? { attribution: output.attribution } : {}),
          commercialSafe: output.commercialSafe,
          prompt: req.prompt,
        };

        return {
          entry,
          sizeBytes: stored.sizeBytes,
          deduplicated: stored.deduplicated,
          metadata: output.metadata,
          warnings,
        };
      } catch (err) {
        warnings.push(
          `Adapter "${id}" failed for "${req.id}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    throw new Error(`All asset adapters failed for "${req.id}": ${warnings.join(' | ')}`);
  }
}


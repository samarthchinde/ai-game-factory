import fs from 'node:fs';
import path from 'node:path';
import type { AssetManifestEntry } from '@ai-game-factory/gdl';
import { CapabilityRegistry } from '../capabilities/registry.js';
import { GenerationPlanner } from '../planner/generation-planner.js';
import type { GameFactory3AResult, Generated3DAsset, Plan3DInput } from '../types/index.js';
import { validateGlbFile } from '../validation/asset-validator.js';
import { runPythonWorker } from '../worker/python-worker.js';

interface WorkerBundleResponse {
  ok: boolean;
  assets: Array<{
    id: string;
    role: Generated3DAsset['role'];
    subject: string;
    ok: boolean;
    glbPath: string | null;
    relativePath: string;
    sizeBytes: number;
    triangles: number;
    forwardAxis: string;
    partIds: string[];
    warnings: string[];
    failures: string[];
    provider: string;
    licence: string;
    commercialSafe: 'yes' | 'restricted' | 'unknown';
  }>;
}

export class GameFactory3AAdapter {
  private readonly registry = new CapabilityRegistry();
  private readonly planner = new GenerationPlanner();

  async probeCapabilities() {
    return this.registry.probe();
  }

  async generate3DAssets(
    input: Plan3DInput & { outDir: string; signal?: AbortSignal; timeoutMs?: number },
  ): Promise<GameFactory3AResult> {
    const capabilities = await this.registry.probe();
    const { biome, tasks } = this.planner.plan(input.spec, input.prompt);
    const warnings: string[] = [];

    if (!capabilities.ok || !capabilities.codeAssetReady) {
      warnings.push(
        `3AGameFactory Python worker unavailable (${capabilities.error ?? 'missing vendor/gamefactory-3a'}); using Three.js procedural fallback geometry.`,
      );
      const fallbackAssets: Generated3DAsset[] = tasks.map((t) => ({
        id: t.id,
        role: t.role,
        subject: t.subject,
        ok: false,
        glbPath: null,
        relativePath: `assets/3d/${t.id}.glb`,
        sizeBytes: 0,
        triangles: 0,
        forwardAxis: '+z',
        partIds: [],
        provider: 'threejs-procedural-fallback',
        licence: 'CC0-1.0',
        commercialSafe: 'yes',
        fallbackUsed: true,
        warnings,
        failures: [],
      }));
      return {
        ok: true,
        themeBiome: biome,
        assets: fallbackAssets,
        manifestEntries: [],
        capabilities,
        warnings,
      };
    }

    const absOutDir = path.resolve(input.outDir);
    const res = await runPythonWorker<WorkerBundleResponse>(
      'generate_3d_bundle',
      {
        outDir: absOutDir,
        items: tasks,
      },
      { timeoutMs: input.timeoutMs ?? 60_000, signal: input.signal },
    );

    const assets: Generated3DAsset[] = [];
    const manifestEntries: AssetManifestEntry[] = [];

    for (const item of res.assets) {
      let valid = false;
      let dataUri: string | undefined;

      if (item.ok && item.glbPath) {
        const check = validateGlbFile(item.glbPath, absOutDir);
        valid = check.ok;
        if (valid) {
          const b64 = fs.readFileSync(item.glbPath).toString('base64');
          dataUri = `data:model/gltf-binary;base64,${b64}`;
        } else if (check.reason) {
          warnings.push(`GLB validation failed for ${item.id}: ${check.reason}`);
        }
      }

      assets.push({
        id: item.id,
        role: item.role,
        subject: item.subject,
        ok: valid,
        glbPath: valid ? item.glbPath : null,
        relativePath: item.relativePath,
        dataUri,
        sizeBytes: item.sizeBytes,
        triangles: item.triangles,
        forwardAxis: item.forwardAxis,
        partIds: item.partIds,
        provider: valid ? item.provider : 'threejs-procedural-fallback',
        licence: item.licence,
        commercialSafe: item.commercialSafe,
        fallbackUsed: !valid,
        warnings: item.warnings,
        failures: item.failures,
      });

      if (valid && dataUri) {
        manifestEntries.push({
          id: item.id,
          name: `${item.subject} (${item.role}) 3D GLB`,
          type: 'sprite',
          path: item.relativePath,
          dataUri,
          provider: item.provider,
          modelId: 'code_asset-v1',
          source: 'generated-procedural',
          licence: item.licence,
          commercialSafe: item.commercialSafe,
          status: 'ready',
          prompt: `${biome} ${item.role}: ${item.subject}`,
        });
      }
    }

    return {
      ok: assets.every((a) => a.ok),
      themeBiome: biome,
      assets,
      manifestEntries,
      capabilities,
      warnings,
    };
  }
}


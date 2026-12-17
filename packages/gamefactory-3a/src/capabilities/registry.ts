import type { CapabilityReport } from '../types/index.js';
import { runPythonWorker } from '../worker/python-worker.js';

export class CapabilityRegistry {
  async probe(timeoutMs = 10_000): Promise<CapabilityReport> {
    try {
      return await runPythonWorker<CapabilityReport>('probe_capabilities', {}, { timeoutMs });
    } catch (err) {
      return {
        ok: false,
        pythonVersion: 'unknown',
        vendorPresent: false,
        codeAssetReady: false,
        hasTorch: false,
        cudaAvailable: false,
        vramMb: 0,
        capabilities: [
          {
            id: '3d_object_code_glb',
            name: '3D GLB Mesh Composition (code_asset + glb_writer)',
            status: 'unavailable',
            provider: 'gamefactory-3a/code_asset',
            hardwareNote: err instanceof Error ? err.message : 'Python worker unavailable',
          },
        ],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}


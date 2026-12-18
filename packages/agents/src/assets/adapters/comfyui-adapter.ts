import { randomUUID } from 'node:crypto';
import type {
  AdapterHealthStatus,
  AssetAdapter,
  AssetAdapterOutput,
  AssetRequest,
} from '../types.js';

export interface ComfyUISystemStats {
  system?: {
    os?: string;
    python_version?: string;
    comfyui_version?: string;
  };
  devices?: Array<{
    name?: string;
    type?: string;
    vram_total?: number;
    vram_free?: number;
  }>;
}

export interface ComfyUIAdapterOptions {
  baseUrl?: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  checkpoint?: string;
  useWebSocket?: boolean;
  onProgress?: (event: { promptId: string; status: string; value?: number; max?: number }) => void;
}

interface ComfyHistoryOutputImage {
  filename: string;
  subfolder?: string;
  type?: string;
}

interface ComfyHistoryEntry {
  status?: {
    completed?: boolean;
    status_str?: string;
    messages?: unknown[];
  };
  outputs?: Record<string, { images?: ComfyHistoryOutputImage[] }>;
}

function buildDefaultTxt2ImgWorkflow(input: {
  checkpoint: string;
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  seed: number;
}): Record<string, unknown> {
  return {
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed: input.seed,
        steps: 12,
        cfg: 6.5,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
        model: ['4', 0],
        positive: ['6', 0],
        negative: ['7', 0],
        latent_image: ['5', 0],
      },
    },
    '4': {
      class_type: 'CheckpointLoaderSimple',
      inputs: {
        ckpt_name: input.checkpoint,
      },
    },
    '5': {
      class_type: 'EmptyLatentImage',
      inputs: {
        width: input.width,
        height: input.height,
        batch_size: 1,
      },
    },
    '6': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: input.prompt,
        clip: ['4', 1],
      },
    },
    '7': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: input.negativePrompt,
        clip: ['4', 1],
      },
    },
    '8': {
      class_type: 'VAEDecode',
      inputs: {
        samples: ['3', 0],
        vae: ['4', 2],
      },
    },
    '9': {
      class_type: 'SaveImage',
      inputs: {
        filename_prefix: 'aigf',
        images: ['8', 0],
      },
    },
  };
}

export class ComfyUIAdapter implements AssetAdapter {
  readonly id = 'comfyui' as const;
  readonly gpuRequired = true;

  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly pollIntervalMs: number;
  private readonly configuredCheckpoint?: string;
  private readonly useWebSocket: boolean;
  private readonly onProgress?: ComfyUIAdapterOptions['onProgress'];

  constructor(options: ComfyUIAdapterOptions = {}) {
    const rawUrl = options.baseUrl ?? process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188';
    this.baseUrl = rawUrl.trim().replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? Number(process.env.COMFYUI_TIMEOUT_MS ?? 45000);
    this.pollIntervalMs = options.pollIntervalMs ?? 500;
    this.configuredCheckpoint = options.checkpoint ?? process.env.COMFYUI_CHECKPOINT;
    this.useWebSocket = options.useWebSocket ?? true;
    this.onProgress = options.onProgress;
  }

  private async fetchJson<T>(urlPath: string, init?: RequestInit, timeoutMs = 4000): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${urlPath}`, {
        ...init,
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`ComfyUI ${urlPath} failed (${res.status}): ${body.slice(0, 200)}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async listAvailableCheckpoints(): Promise<string[]> {
    try {
      const info = await this.fetchJson<{
        CheckpointLoaderSimple?: {
          input?: { required?: { ckpt_name?: [string[]] } };
        };
      }>('/object_info/CheckpointLoaderSimple');
      const list = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
      if (Array.isArray(list)) {
        return list.filter((item): item is string => typeof item === 'string' && item.length > 0);
      }
    } catch {
      // Fallback to /models/checkpoints if supported by newer ComfyUI builds
    }

    try {
      const models = await this.fetchJson<string[]>('/models/checkpoints');
      if (Array.isArray(models)) {
        return models.filter((item): item is string => typeof item === 'string' && item.length > 0);
      }
    } catch {
      // Ignore
    }
    return [];
  }

  async probe(): Promise<AdapterHealthStatus> {
    const checkedAt = new Date().toISOString();
    try {
      const stats = await this.fetchJson<ComfyUISystemStats>('/system_stats');
      const checkpoints = await this.listAvailableCheckpoints();
      const gpuSummary = (stats.devices ?? [])
        .map((d) => `${d.name ?? 'gpu'} (${d.vram_free ? Math.round(d.vram_free / (1024 * 1024)) : '?'}MB free)`)
        .join(', ');

      return {
        id: this.id,
        configured: true,
        reachable: true,
        gpuRequired: true,
        checkedAt,
        note:
          checkpoints.length === 0
            ? `ComfyUI reachable at ${this.baseUrl} (${gpuSummary || 'no GPU info'}), but 0 checkpoints found.`
            : `ComfyUI reachable at ${this.baseUrl} (${checkpoints.length} checkpoints; ${gpuSummary || 'CPU/GPU'})`,
      };
    } catch (err) {
      return {
        id: this.id,
        configured: Boolean(this.baseUrl),
        reachable: false,
        gpuRequired: true,
        checkedAt,
        error: `ComfyUI not reachable at ${this.baseUrl}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  private async waitForPromptCompletion(promptId: string, clientId: string): Promise<ComfyHistoryEntry> {
    const deadline = Date.now() + this.timeoutMs;
    const WsCtor = (globalThis as { WebSocket?: typeof WebSocket }).WebSocket;

    let ws: WebSocket | null = null;
    let wsDone = false;
    let wsError: string | null = null;

    if (this.useWebSocket && typeof WsCtor === 'function') {
      try {
        const wsUrl = this.baseUrl.replace(/^http/i, 'ws') + `/ws?clientId=${encodeURIComponent(clientId)}`;
        ws = new WsCtor(wsUrl);
        ws.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              data?: { prompt_id?: string; node?: string | null; value?: number; max?: number; exception_message?: string };
            };
            if (msg.data?.prompt_id && msg.data.prompt_id !== promptId) return;
            if (msg.type === 'progress') {
              this.onProgress?.({
                promptId,
                status: 'progress',
                value: msg.data?.value,
                max: msg.data?.max,
              });
            } else if (msg.type === 'executing' && msg.data?.node === null) {
              wsDone = true;
            } else if (msg.type === 'execution_error') {
              wsError = msg.data?.exception_message ?? 'ComfyUI execution_error';
              wsDone = true;
            }
          } catch {
            // Ignore non-JSON binary preview frames
          }
        });
      } catch {
        ws = null;
      }
    }

    try {
      while (Date.now() < deadline) {
        if (wsError) {
          throw new Error(wsError);
        }
        const history = await this.fetchJson<Record<string, ComfyHistoryEntry>>(
          `/history/${encodeURIComponent(promptId)}`,
          undefined,
          4000,
        );
        const entry = history?.[promptId];
        if (entry) {
          if (entry.status?.status_str === 'error') {
            throw new Error(`ComfyUI prompt ${promptId} failed with status=error`);
          }
          const hasOutputs = entry.outputs && Object.keys(entry.outputs).length > 0;
          if (entry.status?.completed || hasOutputs || wsDone) {
            return entry;
          }
        }
        await new Promise((r) => setTimeout(r, this.pollIntervalMs));
      }
      throw new Error(`ComfyUI generation timed out after ${this.timeoutMs}ms for prompt ${promptId}`);
    } finally {
      try {
        ws?.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  async generateOrFetch(req: AssetRequest): Promise<AssetAdapterOutput | null> {
    const status = await this.probe();
    if (!status.reachable) return null;

    const availableCheckpoints = await this.listAvailableCheckpoints();
    let selectedCheckpoint = this.configuredCheckpoint;
    if (selectedCheckpoint && availableCheckpoints.length > 0 && !availableCheckpoints.includes(selectedCheckpoint)) {
      throw new Error(
        `Configured ComfyUI checkpoint "${selectedCheckpoint}" is not installed. Available: ${availableCheckpoints.join(', ')}`,
      );
    }
    if (!selectedCheckpoint) {
      selectedCheckpoint = availableCheckpoints[0];
    }
    if (!selectedCheckpoint) {
      return null;
    }

    const width = req.width ?? (req.type === 'background' ? 768 : 256);
    const height = req.height ?? (req.type === 'background' ? 512 : 256);
    const workflow = buildDefaultTxt2ImgWorkflow({
      checkpoint: selectedCheckpoint,
      prompt: `${req.artStyle} game ${req.type}, ${req.prompt}, clean edges, game-ready`,
      negativePrompt: 'blurry, watermark, text, low quality, deformed',
      width,
      height,
      seed: Math.floor(Math.random() * 1_000_000_000),
    });

    const clientId = randomUUID();
    const submitted = await this.fetchJson<{ prompt_id?: string; node_errors?: Record<string, unknown> }>(
      '/prompt',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow, client_id: clientId }),
      },
      10000,
    );

    if (!submitted.prompt_id) {
      throw new Error(
        `ComfyUI /prompt did not return prompt_id: ${JSON.stringify(submitted.node_errors ?? {})}`,
      );
    }

    const historyEntry = await this.waitForPromptCompletion(submitted.prompt_id, clientId);
    let firstImage: ComfyHistoryOutputImage | null = null;
    for (const nodeOut of Object.values(historyEntry.outputs ?? {})) {
      if (nodeOut.images && nodeOut.images.length > 0) {
        firstImage = nodeOut.images[0] ?? null;
        break;
      }
    }
    if (!firstImage) {
      throw new Error(`ComfyUI prompt ${submitted.prompt_id} completed without output images`);
    }

    const params = new URLSearchParams({
      filename: firstImage.filename,
      subfolder: firstImage.subfolder ?? '',
      type: firstImage.type ?? 'output',
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let imageBuffer: Buffer;
    try {
      const imgRes = await fetch(`${this.baseUrl}/view?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!imgRes.ok) {
        throw new Error(`ComfyUI /view failed (${imgRes.status}) for ${firstImage.filename}`);
      }
      imageBuffer = Buffer.from(await imgRes.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }

    return {
      buffer: imageBuffer,
      format: 'png',
      provider: 'comfyui',
      modelId: selectedCheckpoint,
      source: 'generated-ai',
      licence: 'model-dependent',
      attribution: `Generated locally via ComfyUI (${selectedCheckpoint})`,
      commercialSafe: 'unknown',
      width,
      height,
      metadata: {
        promptId: submitted.prompt_id,
        checkpoint: selectedCheckpoint,
        workflow,
        outputImage: firstImage,
      },
    };
  }
}

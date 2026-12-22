export interface GpuSchedulerConfig {
  allowSimultaneousGpu: boolean;
  maxConcurrentGpuTasks: number;
}

export class GpuWorkloadScheduler {
  private active = 0;
  private readonly queue: Array<() => void> = [];
  private readonly maxConcurrent: number;

  constructor(config?: Partial<GpuSchedulerConfig>) {
    // On 6 GB VRAM (e.g. RTX 3050), default to serialized GPU execution (max 1)
    const allowSimultaneous = config?.allowSimultaneousGpu ?? false;
    this.maxConcurrent = allowSimultaneous ? Math.max(1, config?.maxConcurrentGpuTasks ?? 2) : 1;
  }

  get activeCount(): number {
    return this.active;
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}


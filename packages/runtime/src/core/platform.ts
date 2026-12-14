export interface PlatformCapabilities {
  saveProgress: boolean;
  submitScore: boolean;
  showAd: boolean;
  share: boolean;
  authenticate: boolean;
  purchase: boolean;
}

export interface UnsupportedResult {
  supported: false;
  reason: 'unsupported';
}

export interface PlatformAdapter {
  id: string;
  capabilities: PlatformCapabilities;
  init(): Promise<void> | void;
  saveProgress(data: Record<string, unknown>): Promise<void> | void;
  submitScore(score: number): Promise<void> | void;
  showAd(moment: string): Promise<void> | void;
  share(text: string, url?: string): Promise<boolean> | boolean;
  pause(): void;
  resume(): void;
  close(): void;
  authenticate?(): Promise<UnsupportedResult>;
  purchase?(): Promise<UnsupportedResult>;
}

export function createNoopPlatformAdapter(overrides?: Partial<PlatformAdapter>): PlatformAdapter {
  const base: PlatformAdapter = {
    id: 'web',
    capabilities: {
      saveProgress: false,
      submitScore: false,
      showAd: false,
      share: true,
      authenticate: false,
      purchase: false,
    },
    init: () => undefined,
    saveProgress: () => undefined,
    submitScore: () => undefined,
    showAd: () => undefined,
    share: async (text: string, url?: string) => {
      try {
        if (typeof globalThis.navigator?.share === 'function') {
          await globalThis.navigator.share({ text, url: url ?? globalThis.location?.href });
          return true;
        }
        if (typeof globalThis.navigator?.clipboard?.writeText === 'function') {
          await globalThis.navigator.clipboard.writeText(url ?? globalThis.location?.href ?? text);
          return true;
        }
      } catch {
        return false;
      }
      return false;
    },
    pause: () => undefined,
    resume: () => undefined,
    close: () => undefined,
    authenticate: async () => ({ supported: false, reason: 'unsupported' }),
    purchase: async () => ({ supported: false, reason: 'unsupported' }),
  };

  return {
    ...base,
    ...overrides,
    capabilities: {
      ...base.capabilities,
      ...overrides?.capabilities,
    },
  };
}


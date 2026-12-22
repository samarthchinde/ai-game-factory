export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements KeyValueStorage {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

export class GameStorage {
  private readonly backend: KeyValueStorage;
  private readonly prefix: string;

  constructor(gameId: string, backend?: KeyValueStorage) {
    this.prefix = `gf:${gameId}:`;
    if (backend) {
      this.backend = backend;
    } else {
      this.backend = GameStorage.detectBackend();
    }
  }

  private static detectBackend(): KeyValueStorage {
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        const probeKey = '__gf_probe__';
        globalThis.localStorage.setItem(probeKey, '1');
        globalThis.localStorage.removeItem(probeKey);
        return globalThis.localStorage;
      }
    } catch {
      // Fall back to in-memory storage when localStorage is unavailable or blocked
    }
    return new MemoryStorage();
  }

  private key(name: string): string {
    return `${this.prefix}${name}`;
  }

  getBestScore(): number {
    const raw = this.backend.getItem(this.key('bestScore'));
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  setBestScore(score: number): number {
    const best = Math.max(this.getBestScore(), Math.floor(score));
    this.backend.setItem(this.key('bestScore'), String(best));
    return best;
  }

  getLocale(): string | null {
    return this.backend.getItem(this.key('locale'));
  }

  setLocale(locale: string): void {
    this.backend.setItem(this.key('locale'), locale);
  }

  isMuted(): boolean {
    return this.backend.getItem(this.key('muted')) === 'true';
  }

  setMuted(muted: boolean): void {
    this.backend.setItem(this.key('muted'), muted ? 'true' : 'false');
  }

  getSfxVolume(fallback = 0.75): number {
    const raw = this.backend.getItem(this.key('sfxVolume'));
    const num = raw !== null ? Number(raw) : fallback;
    return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : fallback;
  }

  setSfxVolume(vol: number): void {
    this.backend.setItem(this.key('sfxVolume'), String(Math.max(0, Math.min(1, vol))));
  }

  getMusicVolume(fallback = 0.25): number {
    const raw = this.backend.getItem(this.key('musicVolume'));
    const num = raw !== null ? Number(raw) : fallback;
    return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : fallback;
  }

  setMusicVolume(vol: number): void {
    this.backend.setItem(this.key('musicVolume'), String(Math.max(0, Math.min(1, vol))));
  }
}


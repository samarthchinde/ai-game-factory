export type GameEventName =
  | 'game_started'
  | 'level_started'
  | 'level_completed'
  | 'game_finished'
  | 'game_replayed'
  | 'game_paused'
  | 'game_resumed';

export interface GameEventPayload {
  name: GameEventName;
  gameId: string;
  versionId: string;
  sessionId: string;
  platform: string;
  ts: string;
  props: Record<string, unknown>;
}

export interface EventBusOptions {
  gameId: string;
  versionId?: string;
  platform?: string;
  analyticsUrl?: string;
  sessionId?: string;
  debugConsole?: boolean;
  sendBeacon?: (url: string, data: string) => boolean;
  postMessage?: (message: unknown, targetOrigin: string) => void;
}

function createRandomSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `sess-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export class EventBus {
  private readonly gameId: string;
  private readonly versionId: string;
  private readonly platform: string;
  private readonly analyticsUrl?: string;
  private readonly sessionId: string;
  private readonly debugConsole: boolean;
  private readonly sendBeaconFn?: (url: string, data: string) => boolean;
  private readonly postMessageFn?: (message: unknown, targetOrigin: string) => void;
  private readonly queue: GameEventPayload[] = [];
  private readonly history: GameEventPayload[] = [];

  constructor(options: EventBusOptions) {
    this.gameId = options.gameId;
    this.versionId = options.versionId ?? 'dev';
    this.platform = options.platform ?? 'web';
    this.analyticsUrl = options.analyticsUrl;
    this.sessionId = options.sessionId ?? createRandomSessionId();
    this.debugConsole = options.debugConsole ?? false;
    this.sendBeaconFn =
      options.sendBeacon ??
      (typeof globalThis.navigator?.sendBeacon === 'function'
        ? (url, data) => globalThis.navigator.sendBeacon(url, new Blob([data], { type: 'application/json' }))
        : undefined);
    this.postMessageFn =
      options.postMessage ??
      (typeof globalThis.window !== 'undefined' && globalThis.window.parent !== globalThis.window
        ? (msg, origin) => globalThis.window.parent.postMessage(msg, origin)
        : undefined);
  }

  emit(name: GameEventName, props: Record<string, unknown> = {}): GameEventPayload {
    const payload: GameEventPayload = {
      name,
      gameId: this.gameId,
      versionId: this.versionId,
      sessionId: this.sessionId,
      platform: this.platform,
      ts: new Date().toISOString(),
      props,
    };

    this.history.push(payload);
    this.queue.push(payload);

    if (this.debugConsole) {
      console.debug('[gf:event]', payload.name, payload);
    }

    if (this.postMessageFn) {
      try {
        this.postMessageFn({ type: 'gf:event', event: payload }, '*');
      } catch {
        // Ignore cross-origin postMessage errors
      }
    }

    if (this.queue.length >= 5 || name === 'game_finished') {
      this.flush();
    }

    return payload;
  }

  flush(): void {
    if (this.queue.length === 0 || !this.analyticsUrl || !this.sendBeaconFn) {
      return;
    }
    if (typeof globalThis.window !== 'undefined') {
      const search = globalThis.window.location?.search ?? '';
      if (new URLSearchParams(search).get('test') === '1') {
        this.queue.length = 0;
        return;
      }
      try {
        const targetOrigin = new URL(this.analyticsUrl, globalThis.window.location.href).origin;
        if (targetOrigin !== globalThis.window.location.origin) {
          this.queue.length = 0;
          return;
        }
      } catch {
        // Proceed if URL parsing is not applicable (e.g. unit test mocks)
      }
    }
    const batch = this.queue.splice(0, this.queue.length);
    try {
      this.sendBeaconFn(this.analyticsUrl, JSON.stringify({ events: batch }));
    } catch {
      // Best-effort analytics delivery
    }
  }

  getHistory(): GameEventPayload[] {
    return [...this.history];
  }
}


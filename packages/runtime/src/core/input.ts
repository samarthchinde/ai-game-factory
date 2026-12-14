export type InputActionType = 'tap' | 'move' | 'action';

export interface GameInputEvent {
  type: InputActionType;
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  key?: string;
}

export type InputListener = (event: GameInputEvent) => void;

export class InputBus {
  private readonly listeners = new Set<InputListener>();

  subscribe(listener: InputListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: GameInputEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  mapPointerTap(x: number, y: number): GameInputEvent {
    const evt: GameInputEvent = { type: 'tap', x, y };
    this.emit(evt);
    return evt;
  }

  mapPointerMove(x: number, y: number, dx = 0, dy = 0): GameInputEvent {
    const evt: GameInputEvent = { type: 'move', x, y, dx, dy };
    this.emit(evt);
    return evt;
  }

  mapKeyboardKey(key: string): GameInputEvent | null {
    const normalized = key.toLowerCase();
    if (normalized === 'arrowleft' || normalized === 'a') {
      const evt: GameInputEvent = { type: 'move', dx: -1, dy: 0, key };
      this.emit(evt);
      return evt;
    }
    if (normalized === 'arrowright' || normalized === 'd') {
      const evt: GameInputEvent = { type: 'move', dx: 1, dy: 0, key };
      this.emit(evt);
      return evt;
    }
    if (normalized === 'arrowup' || normalized === 'w') {
      const evt: GameInputEvent = { type: 'move', dx: 0, dy: -1, key };
      this.emit(evt);
      return evt;
    }
    if (normalized === 'arrowdown' || normalized === 's') {
      const evt: GameInputEvent = { type: 'move', dx: 0, dy: 1, key };
      this.emit(evt);
      return evt;
    }
    if (normalized === ' ' || normalized === 'enter') {
      const evt: GameInputEvent = { type: 'action', key };
      this.emit(evt);
      return evt;
    }
    return null;
  }
}


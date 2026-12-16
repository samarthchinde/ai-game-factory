import type { MechanicType } from '@ai-game-factory/gdl';
import type { MechanicFactory, MechanicInstance } from './types.js';

const registry = new Map<MechanicType, MechanicFactory>();

export function registerMechanic(id: MechanicType, factory: MechanicFactory): void {
  registry.set(id, factory);
}

export function createMechanic(id: MechanicType): MechanicInstance {
  const factory = registry.get(id);
  if (!factory) {
    throw new Error(`Mechanic "${id}" is not registered in runtime`);
  }
  return factory();
}

export function listRegisteredMechanics(): MechanicType[] {
  return Array.from(registry.keys());
}


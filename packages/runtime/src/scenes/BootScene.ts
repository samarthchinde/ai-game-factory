import Phaser from 'phaser';
import type { RuntimeSession } from './session.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    const session = this.registry.get('session') as RuntimeSession;
    void session.platform.init();
    this.cameras.main.setBackgroundColor(session.spec.theme.palette.background);
    this.scene.start('MenuScene');
  }
}


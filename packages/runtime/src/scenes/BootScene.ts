import Phaser from 'phaser';
import type { RuntimeSession } from './session.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const session = this.registry.get('session') as RuntimeSession;
    const assets = session.spec.assets ?? [];
    for (const asset of assets) {
      if (!asset.path) continue;
      const key = `gf_asset_${asset.id}`;
      if (asset.spriteSheet) {
        this.load.spritesheet(key, asset.path, {
          frameWidth: asset.spriteSheet.frameWidth,
          frameHeight: asset.spriteSheet.frameHeight,
        });
      } else if (asset.format === 'tmj') {
        this.load.tilemapTiledJSON(key, asset.path);
      } else if (asset.format === 'png' || asset.format === 'webp' || asset.format === 'svg') {
        this.load.image(key, asset.path);
      }
    }
  }

  create(): void {
    const session = this.registry.get('session') as RuntimeSession;
    for (const asset of session.spec.assets ?? []) {
      if (!asset.spriteSheet?.animations) continue;
      const key = `gf_asset_${asset.id}`;
      if (!this.textures.exists(key)) continue;
      for (const [animName, def] of Object.entries(asset.spriteSheet.animations)) {
        const animKey = `${asset.id}_${animName}`;
        if (this.anims.exists(animKey)) continue;
        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(key, { start: def.start, end: def.end }),
          frameRate: def.frameRate,
          repeat: def.repeat ?? -1,
        });
      }
    }
    void session.platform.init();
    session.audio.setSfxVolume(session.storage.getSfxVolume(session.audio.getSfxVolume()));
    session.audio.setMusicVolume(session.storage.getMusicVolume(session.audio.getMusicVolume()));
    this.cameras.main.setBackgroundColor(session.spec.theme.palette.background);
    this.scene.start('MenuScene');
  }
}


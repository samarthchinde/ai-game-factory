import type { GdlSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';

export function renderStyledBackground(scene: Phaser.Scene, spec: GdlSpec): void {
  const { width, height } = scene.scale;
  const palette = spec.theme.palette;
  const primaryInt = Phaser.Display.Color.HexStringToColor(palette.primary).color;
  const accentInt = Phaser.Display.Color.HexStringToColor(palette.accent).color;
  const style = spec.theme.backgroundStyle ?? 'gradient';

  // Soft layered gradient bands
  scene.add.rectangle(width / 2, height * 0.25, width, height * 0.5, primaryInt, 0.14).setDepth(-10);
  scene.add.rectangle(width / 2, height * 0.78, width, height * 0.45, accentInt, 0.1).setDepth(-10);

  if (style === 'starfield' || style === 'particles') {
    for (let i = 0; i < 24; i++) {
      const x = ((i * 73) % (width - 20)) + 10;
      const y = ((i * 137) % (height - 20)) + 10;
      const r = (i % 3) + 1.5;
      const star = scene.add.circle(x, y, r, i % 2 === 0 ? accentInt : 0xffffff, 0.35).setDepth(-9);
      if (spec.theme.animations?.enabled !== false) {
        scene.tweens.add({
          targets: star,
          alpha: 0.1,
          duration: 1200 + (i % 5) * 300,
          yoyo: true,
          repeat: -1,
        });
      }
    }
  } else if (style === 'grid') {
    const gfx = scene.add.graphics().setDepth(-9);
    gfx.lineStyle(1, primaryInt, 0.18);
    for (let x = 0; x <= width; x += 36) {
      gfx.lineBetween(x, 0, x, height);
    }
    for (let y = 0; y <= height; y += 36) {
      gfx.lineBetween(0, y, width, y);
    }
  } else if (style === 'waves') {
    scene.add.circle(width * 0.2, height * 0.92, 160, primaryInt, 0.16).setDepth(-9);
    scene.add.circle(width * 0.85, height * 0.88, 140, accentInt, 0.14).setDepth(-9);
  }
}

export function addIdleFloatTween(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, enabled = true): void {
  if (!enabled) return;
  scene.tweens.add({
    targets: target,
    y: '-=6',
    duration: 1400,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
  });
}

export function spawnScorePopup(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color = '#4ade80',
): void {
  const popup = scene.add
    .text(x, y, text, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color,
    })
    .setOrigin(0.5)
    .setDepth(80);
  scene.tweens.add({
    targets: popup,
    y: y - 42,
    alpha: 0,
    duration: 750,
    ease: 'Cubic.easeOut',
    onComplete: () => popup.destroy(),
  });
}


// NOVA SALVAGE — waves.js
// The wave director: builds each wave's spawn queue from the wave tables,
// trickles hostiles in from far ahead of the player, drops the Bulwark
// mini-boss on every 5th wave once the field is clear, and calls the wave
// clear (with its bonus) when nothing is left alive.

import { CONFIG, isBossWave, waveComposition, waveSpawnInterval } from './config.js';
import { createEnemy } from './entities.js';

export class WaveDirector {
  constructor() {
    this.wave = 0;
    this.queue = [];
    this.spawnTimer = 0;
    this.betweenTimer = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.active = false;
  }

  get remaining() {
    return this.queue.length;
  }

  get isBetweenWaves() {
    return this.betweenTimer > 0;
  }

  startWave(wave, game) {
    this.wave = wave;
    this.queue = [];
    for (const group of waveComposition(wave)) {
      for (let i = 0; i < group.count; i += 1) this.queue.push(group.type);
    }
    // Shuffle so the trickle is mixed, not type by type.
    for (let i = this.queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(game.rng() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
    }
    this.spawnTimer = 0.4;
    this.boss = null;
    this.bossSpawned = false;
    this.active = true;
    game.announce(`WAVE ${wave}`, isBossWave(wave) ? 'THE BULWARK APPROACHES' : '');
    if (isBossWave(wave)) game.sound.bossAlarm();
  }

  spawnPoint(game) {
    const rng = game.rng;
    return {
      x: (rng() * 2 - 1) * (CONFIG.fieldX + 5),
      y: (rng() * 2 - 1) * (CONFIG.fieldY + 3),
      z: CONFIG.spawnZ - rng() * 25,
    };
  }

  update(dt, game) {
    if (this.betweenTimer > 0) {
      this.betweenTimer -= dt;
      if (this.betweenTimer <= 0) this.startWave(this.wave + 1, game);
      return;
    }
    if (!this.active) return;

    if (this.queue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = waveSpawnInterval(this.wave);
        const type = this.queue.shift();
        const point = this.spawnPoint(game);
        game.enemies.push(createEnemy(type, point.x, point.y, point.z, this.wave, game.rng));
      }
    }

    if (isBossWave(this.wave) && !this.bossSpawned && this.queue.length === 0) {
      this.bossSpawned = true;
      const boss = createEnemy('bulwark', 0, 1, -150, this.wave, game.rng);
      game.enemies.push(boss);
      this.boss = boss;
    }

    if (this.boss && !game.enemies.includes(this.boss)) this.boss = null;

    // Wave clear: nothing left to spawn, nothing left alive, no boss.
    if (this.queue.length === 0 && game.enemies.length === 0 && !this.boss) {
      const bonus = CONFIG.waveClearBonus * this.wave * game.multiplier;
      game.addScoreRaw(bonus);
      game.announce(`WAVE ${this.wave} CLEAR`, `+${bonus.toLocaleString('en-US')} BONUS`);
      game.sound.waveClear();
      this.active = false;
      this.betweenTimer = 2.6;
    }
  }
}

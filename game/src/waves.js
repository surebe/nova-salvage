// NOVA SALVAGE — waves.js
// The wave director: builds each wave's spawn queue from the wave tables,
// trickles enemies in from the arena edges, drops the Bulwark mini-boss on
// every 5th wave, and calls the wave clear when the field is empty.

import { VIEW, isBossWave, waveComposition, waveSpawnInterval } from './config.js';
import { createEnemy } from './entities.js';

function edgeSpawnPoint(rng = Math.random) {
  const margin = 40;
  const side = Math.floor(rng() * 4);
  if (side === 0) return { x: margin + rng() * (VIEW.width - margin * 2), y: margin };
  if (side === 1) return { x: margin + rng() * (VIEW.width - margin * 2), y: VIEW.height - margin };
  if (side === 2) return { x: margin, y: margin + rng() * (VIEW.height - margin * 2) };
  return { x: VIEW.width - margin, y: margin + rng() * (VIEW.height - margin * 2) };
}

export class WaveDirector {
  constructor() {
    this.wave = 0;
    this.queue = [];
    this.spawnTimer = 0;
    this.betweenTimer = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.announced = false;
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
      const j = Math.floor(Math.random() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
    }
    this.spawnTimer = 0.4;
    this.boss = null;
    this.bossSpawned = false;
    this.announced = true;
    this.active = true;
    game.announce(`WAVE ${wave}`, isBossWave(wave) ? 'THE BULWARK APPROACHES' : '');
    if (isBossWave(wave)) game.sound.bossAlarm();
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
        const point = edgeSpawnPoint();
        game.enemies.push(createEnemy(type, point.x, point.y, this.wave));
      }
    }

    if (isBossWave(this.wave) && !this.bossSpawned && this.queue.length === 0) {
      this.bossSpawned = true;
      const boss = createEnemy('bulwark', VIEW.width / 2, 130, this.wave);
      game.enemies.push(boss);
      this.boss = boss;
    }

    if (this.boss && !game.enemies.includes(this.boss)) this.boss = null;

    // Wave clear: nothing left to spawn, nothing left alive, no boss.
    if (this.queue.length === 0 && game.enemies.length === 0 && !this.boss) {
      const bonus = 250 * this.wave * game.multiplier;
      game.addScoreRaw(bonus);
      game.announce(`WAVE ${this.wave} CLEAR`, `+${bonus.toLocaleString('en-US')} BONUS`);
      game.sound.waveClear();
      this.active = false;
      this.betweenTimer = 2.6;
    }
  }
}

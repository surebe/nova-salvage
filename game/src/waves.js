// NEON RUSH — waves.js
// The stage director: it keeps five rival cars on the road, deals gold
// coin trails down the lanes, measures the stage distance, and runs the
// BIG RIG duel every fifth stage — the truck weaves to block the lanes
// and sheds crates while the player tries to get past it before the duel
// distance runs out. On the title screen it deals a sparse ambient flow
// so the road behind the logo is alive.

import { CONFIG, RIVAL_TYPES, isBossStage, stageLength } from './config.js';
import { createCoin, createCrate, createRival } from './entities.js';

export class StageDirector {
  constructor() {
    this.stage = 1;
    this.bossStage = false;
    this.spawnTimer = 0;
    this.coinTimer = 3;
    this.bag = [];
    this.ambientTimer = 0;
  }

  // A shuffled bag of the five rival types: every colour reaches the
  // road before any colour repeats.
  nextType(game) {
    if (this.bag.length === 0) {
      this.bag = [...RIVAL_TYPES];
      for (let i = this.bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(game.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  startStage(game, stage) {
    this.stage = stage;
    this.bossStage = isBossStage(stage);
    game.stage = stage;
    game.stageDistance = 0;
    game.stageLength = this.bossStage ? CONFIG.duelLength : stageLength(stage);
    this.spawnTimer = 0.4;
    this.coinTimer = 2.2;
    if (this.bossStage) {
      game.startDuel();
    } else {
      game.announce(`STAGE ${stage}`, stage === 1 ? 'THREAD THE TRAFFIC — CHAIN THE GOLD' : 'THE CITY GETS FASTER');
      // Open with a spread already on the road.
      for (let i = 0; i < 3; i += 1) this.spawnRival(game, -70 - i * 55);
    }
  }

  spawnRival(game, z = CONFIG.rivalSpawnZ) {
    const lane = Math.floor(game.rng() * 4);
    // Never stack two cars in one lane near the spawn line.
    for (const r of game.rivals) {
      if (Math.abs(r.x - CONFIG.laneCenters[lane]) < 2 && Math.abs(r.z - z) < 16) return;
    }
    game.rivals.push(createRival(this.nextType(game), lane, z + (game.rng() - 0.5) * 10, game.rng));
  }

  spawnCoinTrail(game) {
    const lane = Math.floor(game.rng() * 4);
    const x = CONFIG.laneCenters[lane];
    const count = 6 + Math.floor(game.rng() * 4);
    for (let i = 0; i < count; i += 1) {
      // A gentle S-curve: a dead-straight stack of coins merges into one
      // bright column on screen; staggered, each coin reads on its own.
      game.coins.push(createCoin(x + Math.sin(i * 1.3) * 0.45, -205 - i * CONFIG.coinTrailGap));
    }
  }

  update(dt, game) {
    if (this.bossStage) {
      this.updateDuel(dt, game);
      return;
    }
    game.stageDistance += game.speed * dt;
    // Keep the road full: five rivals, always.
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.45;
      if (game.rivals.length < CONFIG.rivalsOnRoad) this.spawnRival(game);
    }
    this.coinTimer -= dt;
    if (this.coinTimer <= 0) {
      this.coinTimer = 4.5 + game.rng() * 3;
      this.spawnCoinTrail(game);
    }
    if (game.stageDistance >= game.stageLength) game.clearStage();
  }

  // The duel: one truck, no traffic. It weaves between lanes on a timer
  // and drops a crate every few seconds; the player wins by passing it
  // (handled in main.js when the truck falls behind the camera) and
  // loses the duel when the distance runs out.
  updateDuel(dt, game) {
    game.stageDistance += game.speed * dt;
    const boss = game.boss;
    if (boss && !boss.done) {
      boss.weaveTimer -= dt;
      if (boss.weaveTimer <= 0) {
        boss.weaveTimer = 1.9 + game.rng() * 1.3;
        const next = Math.max(0, Math.min(3, boss.lane + (game.rng() < 0.5 ? -1 : 1) * (game.rng() < 0.3 ? 2 : 1)));
        boss.lane = next;
        boss.targetX = CONFIG.laneCenters[next];
      }
      boss.dropTimer -= dt;
      if (boss.dropTimer <= 0 && boss.z < -14) {
        boss.dropTimer = 2.3 + game.rng() * 0.9;
        game.crates.push(createCrate(boss.x + (game.rng() - 0.5) * 0.8, boss.z + 6.5));
        game.sound.crateDrop();
      }
    }
    if (game.stageDistance >= game.stageLength && boss && !boss.done) {
      game.duelEscaped();
    }
  }

  // Title and game-over backdrop: a thin stream of traffic and the odd
  // coin trail, none of it scored.
  updateAmbient(dt, game) {
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 1.6;
      if (game.rivals.length < 3) this.spawnRival(game);
      if (game.coins.length < 5 && game.rng() < 0.4) this.spawnCoinTrail(game);
    }
  }
}

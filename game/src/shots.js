// NEON RUSH — shots.js
// Staged scenes for the four screenshots, reached with ?shot=cover,
// ?shot=action, ?shot=boss and ?shot=gameover. Each scene is built from
// the game's real entities and rendered by the real render path —
// nothing here draws anything itself. The cover mirrors the approved
// concept art: the red hero low in the frame, five rival colours spread
// across the lanes, a gold trail down the middle and the BIG RIG waiting
// far ahead. main.js freezes the step in shot mode, so the spray and
// sparks are still young when the shutter falls.

import { CONFIG, RIVAL_TYPES, stageLength } from './config.js';
import { createCoin, createCrate, createRival, spawnCrash, spawnFruitBurst, spawnParticles, updateParticles } from './entities.js';

function typeById(id) {
  return RIVAL_TYPES.find((r) => r.id === id);
}

function baseRun(game, stage, score, chain, lives) {
  game.state = 'playing';
  game.score = score;
  game.chain = chain;
  game.multiplier = Math.min(8, Math.max(1, chain));
  game.bestCombo = Math.min(8, chain + 2);
  game.chainTimer = 2.8;
  game.coinsCollected = chain * 3 + 4;
  game.player.lives = lives;
  game.player.invulnerable = 0;
  game.stage = stage;
  game.director.stage = stage;
  game.director.bossStage = false;
  game.stageLength = stageLength(stage);
  game.stageDistance = Math.round(game.stageLength * 0.3);
  game.distance = 137.4;
  game.speed = 36;
  game.announcement = null;
}

function addRival(game, id, x, z) {
  const def = typeById(id);
  const lane = CONFIG.laneCenters.indexOf(x) >= 0 ? CONFIG.laneCenters.indexOf(x) : 1;
  const rival = createRival(def, lane, z, game.rng);
  rival.x = x;
  rival.targetX = x;
  rival.changeTimer = 99;
  game.rivals.push(rival);
  return rival;
}

function addCoin(game, x, z) {
  game.coins.push(createCoin(x, z));
}

function addCoinTrail(game, x, zStart, count) {
  for (let i = 0; i < count; i += 1) addCoin(game, x + Math.sin(i * 1.3) * 0.45, zStart - i * CONFIG.coinTrailGap);
}

function farTruck(game, x, z) {
  // A distant rig on the horizon of a normal stage: present for the
  // composition, but no duel is running (duelActive stays false).
  game.boss = {
    kind: 'boss', x, lane: 1, targetX: x, z,
    weaveTimer: 99, dropTimer: 99, done: false, passed: false, flash: 0, renderMatrix: null,
  };
}

export function stageShot(game, name) {
  if (name === 'cover') {
    baseRun(game, 2, 12450, 4, 3);
    game.player.x = 0.2;
    game.player.steer = 0.12;
    addRival(game, 'blue', 5.1, -5.5);
    addRival(game, 'yellow', -4.6, -8.5);
    addRival(game, 'white', 2.4, -22);
    addRival(game, 'green', -1.9, -25);
    addRival(game, 'black', 5.2, -52);
    farTruck(game, 0.3, -32);
    addCoinTrail(game, 0.5, -11, 6);
    addCoin(game, -5.6, -52);
    addCoin(game, 6.1, -30);
    game.addText(0.5, 2.4, -16, '+200', '#ffd94a', 22);
  } else if (name === 'action') {
    // The fruit-shop wall hit: at distance 140.25 a FRESH FRUIT shopfront
    // (front 13.7) sits just ahead on the right; the hero is buried in
    // its display as the fruit bursts up and rains back down. The hero
    // sits at x 11.0 — close enough to read as the crash, but short of
    // the live wall collision, which would blink the hero invisible
    // (post-hit invulnerability) at shutter time.
    baseRun(game, 3, 28900, 7, 2);
    game.distance = 140.25;
    game.player.x = 11.0;
    game.player.steer = 0.5;
    addRival(game, 'blue', 1.75, -30);
    addRival(game, 'yellow', -4.6, -48);
    addRival(game, 'white', 3.4, -66);
    addRival(game, 'green', -0.6, -85);
    addCoin(game, 0.5, -24);
    addCoin(game, 0.8, -28.6);
    spawnFruitBurst(game, 13.55, 1.0, -6, -1);
    // Pre-age the burst so the shutter catches the fruit mid-flight,
    // up in the air and starting to fall, not still inside the crates.
    for (let k = 0; k < 9; k += 1) updateParticles(game, 0.05);
    game.damageFlash = 0.15;
    game.addText(11.5, 3.4, -3, 'FRUIT BURST', '#ffb347', 23);
  } else if (name === 'boss') {
    baseRun(game, 5, 41200, 8, 2);
    game.director.bossStage = true;
    game.duelActive = true;
    game.stageLength = CONFIG.duelLength;
    game.stageDistance = Math.round(CONFIG.duelLength * 0.58);
    game.player.x = 3.1;
    game.player.steer = 0.42;
    game.boss = {
      kind: 'boss', x: -0.9, lane: 1, targetX: -1.6, z: -15,
      weaveTimer: 99, dropTimer: 99, done: false, passed: false, flash: 0, renderMatrix: null,
    };
    const crateA = createCrate(0.4, -10);
    crateA.seed = 0.2;
    game.crates.push(crateA);
    const crateB = createCrate(-3.4, -16);
    crateB.seed = -0.3;
    game.crates.push(crateB);
    addCoinTrail(game, 4.8, -14, 3);
  } else if (name === 'gameover') {
    game.state = 'gameover';
    game.score = 47850;
    game.finalScore = 47850;
    game.best = 47850;
    game.deathReason = 'WRECKED BY THE BLACK PHANTOM';
    game.deathStage = 6;
    game.stageReached = 6;
    game.bestCombo = 8;
    game.coinsCollected = 41;
    game.chain = 0;
    game.multiplier = 1;
    game.player.lives = 0;
    game.player.x = 0.8;
    game.stage = 6;
    game.director.stage = 6;
    game.distance = 512.8;
    game.speed = 9;
    addRival(game, 'black', 2.6, -26);
    addRival(game, 'yellow', -4.2, -44);
    addRival(game, 'white', 0.4, -62);
    addCoin(game, -2.2, -18);
    addCoin(game, 4.4, -34);
    spawnCrash(game, 0.8, 0, -0.5, 1.5);
    spawnParticles(game, 'smoke', 0.8, 0.9, -0.5, 8);
  }
}

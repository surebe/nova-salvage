// NOVA SALVAGE — shots.js
// Staged scenes for the four screenshots, reached with ?shot=cover,
// ?shot=action, ?shot=boss and ?shot=gameover. Each scene is built from
// the game's real entities and rendered by the real render path — nothing
// here draws anything itself. main.js freezes the step in shot mode, so a
// staged explosion is still young when the shutter falls.

import { createBolt, createCore, createEnemy, spawnExplosion } from './entities.js';

function baseRun(game, wave, score, chain, lives) {
  game.state = 'playing';
  game.score = score;
  game.chain = chain;
  game.multiplier = Math.min(8, Math.max(1, chain));
  game.bestCombo = Math.min(8, chain + 2);
  game.chainTimer = 2.8;
  game.coresCollected = chain * 2 + 3;
  game.player.lives = lives;
  game.player.x = 0;
  game.player.y = 0;
  game.director.wave = wave;
  game.director.queue = [];
  game.director.active = true;
  game.director.bossSpawned = false;
  game.director.boss = null;
  game.input.mouse.x = 745;
  game.input.mouse.y = 275;
  game.input.mouse.inside = true;
}

function addEnemy(game, type, x, y, z) {
  const e = createEnemy(type, x, y, z, game.director.wave, game.rng);
  game.enemies.push(e);
  return e;
}

function addCore(game, x, y, z) {
  game.cores.push(createCore(x, y, z, game.rng));
}

function fireRow(game, count, spread) {
  for (let i = 0; i < count; i += 1) {
    game.bolts.push(createBolt(-0.95 + (i % 2) * 1.9, -0.05, -6 - i * spread, 6, 1.5, -105, true));
  }
}

export function stageShot(game, name) {
  if (name === 'cover') {
    baseRun(game, 3, 12450, 4, 3);
    game.player.bank = -0.18;
    addEnemy(game, 'drifter', -7, 2.5, -34);
    addEnemy(game, 'weaver', 9, -2, -46);
    addEnemy(game, 'dart', 5, 4, -26);
    addCore(game, 3.5, -1, -20);
    addCore(game, -4, 1.5, -30);
    addCore(game, 10, 3, -55);
    addCore(game, -11, -3, -62);
    fireRow(game, 4, 7);
    game.addText(3.5, 2.2, -20, '+200', '#4de8ff', 22);
  } else if (name === 'action') {
    baseRun(game, 4, 28900, 7, 2);
    game.player.x = -3;
    game.player.y = -1;
    game.player.bank = 0.42;
    addEnemy(game, 'drifter', 6, 2, -30);
    addEnemy(game, 'splitter', -9, 3, -42);
    addEnemy(game, 'weaver', 11, -3, -50);
    addEnemy(game, 'dart', -4, -4, -24);
    addEnemy(game, 'minelayer', 13, 5, -58);
    const hurt = addEnemy(game, 'drifter', -2, 5, -36);
    hurt.flash = 0.9;
    addCore(game, -7, -2, -24);
    addCore(game, 8, 4, -34);
    fireRow(game, 6, 6);
    game.bolts.push(createBolt(5, 1.5, -20, -8, -1, 42, false));
    game.bolts.push(createBolt(-10, 4, -28, 10, -2, 42, false));
    spawnExplosion(game, 6, 2, -32, '#ff8a5c', 1.5, 7);
    spawnExplosion(game, -8, -2, -42, '#7dff5c', 1.1, 5);
    game.damageFlash = 0.3;
    game.addText(6, 4.6, -32, '+700', '#ffd94a', 24);
  } else if (name === 'boss') {
    baseRun(game, 5, 41200, 8, 2);
    game.director.bossSpawned = true;
    const boss = addEnemy(game, 'bulwark', 0, 1, -80);
    boss.state = 'fight';
    boss.t = 0.5;
    boss.hp = Math.round(boss.maxHp * 0.6);
    game.director.boss = boss;
    addEnemy(game, 'drifter', -12, -3, -52);
    addEnemy(game, 'dart', 11, 5, -46);
    addCore(game, -5, -2, -26);
    addCore(game, 6, 2, -38);
    fireRow(game, 6, 6);
    game.bolts.push(createBolt(-4, -1, -56, 3, 0.5, 44, false));
    game.bolts.push(createBolt(5, 3, -60, -3, -0.5, 44, false));
    spawnExplosion(game, -15, 6, -56, '#ff4d6d', 0.9, 5);
    game.addText(-13, 9, -56, '+150', '#ffd94a', 22);
  } else if (name === 'gameover') {
    game.state = 'gameover';
    game.score = 47850;
    game.finalScore = 47850;
    game.best = 47850;
    game.deathReason = 'SHREDDED BY A DART';
    game.deathWave = 6;
    game.waveReached = 6;
    game.bestCombo = 8;
    game.coresCollected = 23;
    game.chain = 0;
    game.multiplier = 1;
    game.player.lives = 0;
    game.director.wave = 6;
    addEnemy(game, 'dart', -8, 3, -38);
    addEnemy(game, 'drifter', 10, -2, -50);
    addEnemy(game, 'weaver', 3, 5, -68);
    addCore(game, -4, -3, -28);
    addCore(game, 7, 2, -44);
    spawnExplosion(game, 0, 0, -14, '#ff8a5c', 1.6, 8);
  }
}

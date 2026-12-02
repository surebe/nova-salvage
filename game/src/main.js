// NEON RUSH — main.js
// The game itself: state machine (title, playing, paused, game over),
// the player car, steering and speed, collisions, the chain multiplier
// scoring, stage flow and the BIG RIG duel. Rendering is render.js
// (WebGL) plus hud.js (the 2D overlay); the things on the road live in
// entities.js; the stage director is waves.js.
//
// Steer with A/D or the arrows, trim speed with W/S. Chain gold coins
// and near misses to raise the multiplier to x8; a crash resets it.

import { CONFIG, clamp, lerp, mulberry32, stageBaseSpeed } from './config.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { StageDirector } from './waves.js';
import {
  createCrate, spawnCrash, spawnFruitBurst, spawnParticles, updateCoin, updateCrate,
  updateParticles, updateRival,
} from './entities.js';
import { CITY_SPAN, Renderer } from './render.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'neon-rush-best';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private mode: the best score just lives for the session.
  }
}

class Game {
  constructor(glCanvas) {
    this.input = new Input(glCanvas);
    this.sound = new SoundEngine();
    this.director = new StageDirector();
    this.rng = mulberry32(20261202);
    this.state = 'title';
    this.time = 0;
    this.score = 0;
    this.best = loadBest();
    this.chain = 0;
    this.multiplier = 1;
    this.bestCombo = 0;
    this.chainTimer = 0;
    this.coinsCollected = 0;
    this.stage = 1;
    this.stageDistance = 0;
    this.stageLength = 850;
    this.distance = 0;
    this.speed = 24;
    this.boost = 0;
    this.speedCut = 0;
    this.player = {
      x: 0, vx: 0, steer: 0, pitch: 0,
      lives: CONFIG.maxLives, invulnerable: 0, renderMatrix: null,
    };
    this.rivals = [];
    this.coins = [];
    this.crates = [];
    this.boss = null;
    this.duelActive = false;
    this.particles = [];
    this.debris = [];
    this.flashes = [];
    this.texts = [];
    this.announcement = null;
    this.damageFlash = 0;
    this.shake = 0;
    this.deathReason = '';
    this.deathStage = 0;
    this.finalScore = 0;
    this.stageReached = 0;
    this.muted = false;
    this.shotMode = null;
    this.prevMouseDown = false;
    this.sprayAcc = 0;
  }

  announce(title, sub = '') {
    this.announcement = { title, sub, timer: 2.4 };
  }

  addText(x, y, z, text, color, size) {
    this.texts.push({ x, y, z, text, color, size, life: 0, maxLife: 0.9 });
  }

  addScore(base, x, y, z) {
    const points = base * this.multiplier;
    this.score += points;
    if (x !== undefined) this.addText(x, y, z, `+${points}`, '#ffd94a', 21);
  }

  addScoreRaw(points) {
    this.score += points;
  }

  bumpChain(amount) {
    this.chain += amount;
    this.chainTimer = CONFIG.chainWindowSeconds;
    this.multiplier = Math.min(CONFIG.maxMultiplier, Math.max(1, this.chain));
    this.bestCombo = Math.max(this.bestCombo, this.multiplier);
  }

  startGame() {
    this.sound.ensure();
    this.score = 0;
    this.chain = 0;
    this.multiplier = 1;
    this.bestCombo = 0;
    this.chainTimer = 0;
    this.coinsCollected = 0;
    this.distance = 0;
    this.boost = 0;
    this.speedCut = 0;
    this.rivals = [];
    this.coins = [];
    this.crates = [];
    this.boss = null;
    this.duelActive = false;
    this.particles = [];
    this.debris = [];
    this.flashes = [];
    this.texts = [];
    this.announcement = null;
    this.damageFlash = 0;
    this.shake = 0;
    const p = this.player;
    p.x = 0; p.vx = 0; p.steer = 0; p.pitch = 0;
    p.lives = CONFIG.maxLives;
    p.invulnerable = 1.2;
    this.director = new StageDirector();
    this.state = 'playing';
    this.director.startStage(this, 1);
    this.sound.startBassLoop();
    this.sound.startEngine();
  }

  // The duel begins: the road clears and the BIG RIG rolls out ahead.
  startDuel() {
    this.rivals = [];
    this.coins = [];
    this.crates = [];
    this.duelActive = true;
    this.boss = {
      kind: 'boss',
      x: CONFIG.laneCenters[1],
      lane: 1,
      targetX: CONFIG.laneCenters[1],
      z: -150,
      weaveTimer: 2.2,
      dropTimer: 1.6,
      done: false,
      passed: false,
      flash: 0,
      renderMatrix: null,
    };
    this.announce('THE BIG RIG', 'PASS IT BEFORE THE LINE — ONE ON ONE');
    this.sound.duelAlarm();
  }

  duelWon() {
    const boss = this.boss;
    boss.done = true;
    boss.passed = true;
    this.addScoreRaw(CONFIG.duelWinBonus);
    this.addText(this.player.x, 3.2, -6, `+${CONFIG.duelWinBonus}`, '#ffd94a', 26);
    this.announce('RIG DOWN', 'YOU TOOK THE DUEL');
    this.sound.duelWin();
    this.finishStage();
  }

  duelEscaped() {
    const boss = this.boss;
    boss.done = true;
    boss.passed = false;
    this.chain = 0;
    this.multiplier = 1;
    this.chainTimer = 0;
    this.announce('THE RIG GOT AWAY', 'NO BONUS — THE RUN GOES ON');
    this.finishStage();
  }

  clearStage() {
    this.finishStage();
  }

  finishStage() {
    const bonus = CONFIG.stageClearPerStage * this.stage;
    this.addScoreRaw(bonus);
    this.sound.stageClear();
    this.crates = [];
    this.director.startStage(this, this.stage + 1);
    if (!this.director.bossStage) {
      this.boss = null;
      this.duelActive = false;
    }
  }

  damagePlayer(reason) {
    if (this.state !== 'playing' || this.player.invulnerable > 0) return;
    const p = this.player;
    p.lives -= 1;
    this.damageFlash = 0.7;
    this.shake = Math.max(this.shake, 0.9);
    this.chain = 0;
    this.multiplier = 1;
    this.chainTimer = 0;
    this.speedCut = 0.9;
    spawnCrash(this, p.x, 0, -0.5, 0.9);
    this.sound.crash();
    if (p.lives <= 0) {
      this.deathReason = reason;
      this.deathStage = this.stage;
      this.finalScore = this.score;
      this.stageReached = this.stage;
      if (this.score > this.best) {
        this.best = this.score;
        saveBest(this.best);
      }
      spawnCrash(this, p.x, 0, 0, 2.0);
      this.shake = 1.6;
      this.state = 'gameover';
      this.sound.gameOver();
      this.sound.stopBassLoop();
      this.sound.stopEngine();
    } else {
      p.invulnerable = CONFIG.invulnerableSeconds;
    }
  }

  collectCoin(coin) {
    coin.dead = true;
    this.bumpChain(1);
    this.coinsCollected += 1;
    this.addScore(CONFIG.coinValue, coin.x, 2.2, coin.z);
    spawnParticles(this, 'sparkle', coin.x, 1.1, coin.z, 7);
    this.sound.coin(this.chain);
  }

  nearMiss(rival) {
    this.bumpChain(2);
    this.addScore(CONFIG.nearMissValue, this.player.x, 2.8, -2);
    this.addText(this.player.x, 3.6, -2, 'NEAR MISS', '#4de8ff', 19);
    spawnParticles(this, 'spark', this.player.x + Math.sign(rival.x - this.player.x) * 1.1, 0.7, 0.5, 6);
    this.sound.nearMiss();
  }

  updatePlayer(dt) {
    const p = this.player;
    const ease = 1 - Math.exp(-dt * 7.5);
    p.vx = lerp(p.vx, this.input.axisX() * CONFIG.steerSpeed, ease);
    p.x = clamp(p.x + p.vx * dt, -CONFIG.driveLimit, CONFIG.driveLimit);
    p.steer = lerp(p.steer, clamp(p.vx / CONFIG.steerSpeed, -1, 1), 1 - Math.exp(-dt * 9));
    // Speed: stage cruise plus the W/S trim, cut hard after a crash.
    const trim = this.input.axisY();
    const targetBoost = trim > 0 ? CONFIG.boostMax : trim < 0 ? CONFIG.brakeMax : 0;
    this.boost = lerp(this.boost, targetBoost, 1 - Math.exp(-dt * CONFIG.boostAccel * 0.28));
    if (this.speedCut > 0) this.speedCut -= dt;
    const cut = this.speedCut > 0 ? 0.45 : 1;
    const target = clamp((stageBaseSpeed(this.stage) + this.boost) * cut, 11, 62);
    this.speed = lerp(this.speed, target, 1 - Math.exp(-dt * 2.6));
    p.pitch = lerp(p.pitch, clamp((target - this.speed) * 0.0022, -0.03, 0.045), 1 - Math.exp(-dt * 5));
    if (p.invulnerable > 0) p.invulnerable -= dt;
    this.sound.setEngine(clamp(this.speed / 58, 0, 1), trim > 0);
  }

  // Tyre spray off the hero and any rival close ahead: the wet road
  // has to read in every frame, not just in the concept art.
  emitSpray(dt) {
    this.sprayAcc += dt * (6 + this.speed * 0.9);
    const p = this.player;
    while (this.sprayAcc >= 1) {
      this.sprayAcc -= 1;
      if (this.state !== 'gameover') {
        const side = this.rng() < 0.5 ? -0.88 : 0.88;
        spawnParticles(this, 'spray', p.x + side, 0.22, 1.9, 1, { vx: -p.vx * 0.12 });
      }
      for (const rival of this.rivals) {
        if (rival.z > -55 && rival.z < -4 && this.rng() < 0.55) {
          const side = this.rng() < 0.5 ? -0.88 : 0.88;
          spawnParticles(this, 'spray', rival.x + side, 0.22, rival.z + 2.1, 1);
        }
      }
      if (this.boss && !this.boss.done && this.boss.z > -70 && this.boss.z < -6) {
        const side = this.rng() < 0.5 ? -1.0 : 1.0;
        spawnParticles(this, 'spray', this.boss.x + side, 0.25, this.boss.z + 1.6, 1);
      }
    }
  }

  collisions() {
    const p = this.player;
    for (const rival of this.rivals) {
      if (rival.dead) continue;
      const dx = Math.abs(rival.x - p.x);
      const overlapZ = rival.halfLength + CONFIG.playerHalfLength;
      if (Math.abs(rival.z) < overlapZ && dx < rival.radius + CONFIG.playerHalfWidth) {
        rival.dead = true;
        rival.flash = 1;
        spawnCrash(this, (rival.x + p.x) / 2, 0, rival.z, 1.1);
        this.damagePlayer(`WRECKED BY ${rival.deathName}`);
        continue;
      }
      // Fully past: a near miss inside the scare zone, else an overtake.
      if (!rival.counted && rival.prevZ < overlapZ && rival.z >= overlapZ) {
        rival.counted = true;
        if (p.invulnerable <= 0 && dx < 3.9) this.nearMiss(rival);
        else {
          this.addScoreRaw(CONFIG.overtakeValue * this.multiplier);
          this.sound.overtake();
        }
      }
    }

    if (this.boss && !this.boss.done) {
      const boss = this.boss;
      const dx = Math.abs(boss.x - p.x);
      if (Math.abs(boss.z) < 7.6 && dx < 1.35 + CONFIG.playerHalfWidth) {
        boss.flash = 1;
        spawnCrash(this, (boss.x + p.x) / 2, 0, boss.z + 3, 1.2);
        this.damagePlayer('WRECKED BY THE BIG RIG');
      }
    }

    for (const crate of this.crates) {
      if (crate.dead) continue;
      const dx = Math.abs(crate.x - p.x);
      if (Math.abs(crate.z) < crate.halfLength + CONFIG.playerHalfLength && dx < crate.radius + CONFIG.playerHalfWidth) {
        crate.dead = true;
        spawnCrash(this, crate.x, 0, crate.z, 0.8);
        this.sound.crateSmash();
        this.damagePlayer('SLAMMED INTO A DROPPED CRATE');
      }
    }

    for (const coin of this.coins) {
      if (coin.dead) continue;
      if (Math.abs(coin.z) < 2.4 && Math.abs(coin.x - p.x) < 1.6) this.collectCoin(coin);
    }

    this.collideBuildings();
  }

  // Wall hits: the player can steer onto the sidewalk and into the
  // shopfronts. A fruit shop bursts its whole display up into the air;
  // any other building throws sparks forward across the car's nose.
  // A wall hit costs speed and the chain, but never a life — it is a
  // stunt, not a wreck.
  collideBuildings() {
    const p = this.player;
    if (p.invulnerable > 0) return;
    const side = Math.sign(p.x);
    if (side === 0) return;
    for (const b of renderer.buildings) {
      if (b.side !== side) continue;
      const z = ((b.zBase + this.distance) % CITY_SPAN) - CITY_SPAN / 2 - 12;
      if (z > 30 || z < -252) continue;
      if (Math.abs(z) > b.depth / 2 + CONFIG.playerHalfLength) continue;
      const wallX = b.front;
      if (Math.abs(p.x) + CONFIG.playerHalfWidth < wallX - 0.6) continue;
      const contactX = side * (wallX - 0.15);
      const dirX = -side;
      if (b.shop === 2) {
        spawnFruitBurst(this, contactX, 1.0, -1.5, dirX);
        this.addText(contactX, 3.4, -3, 'FRUIT BURST', '#ffb347', 23);
      } else {
        spawnParticles(this, 'spark', contactX, 0.9, -1.2, 34, { vz: -9, vx: dirX * 5 });
        spawnParticles(this, 'smoke', contactX, 1.0, -1.2, 6);
        this.flashes.push({ x: contactX, y: 1.0, z: -1.2, t: 0, maxT: 0.3, scale: 2.4 });
        this.addText(contactX, 3.4, -3, 'WALL HIT!', '#ff9a3d', 23);
      }
      this.chain = 0;
      this.multiplier = 1;
      this.chainTimer = 0;
      this.speedCut = 0.9;
      this.shake = Math.max(this.shake, 0.8);
      p.vx = dirX * 9;
      p.x = side * (wallX - CONFIG.playerHalfWidth - 0.75);
      p.invulnerable = 0.9;
      this.sound.crash();
      return;
    }
  }

  updatePlaying(dt) {
    this.updatePlayer(dt);
    this.distance += this.speed * dt;
    this.director.update(dt, this);

    for (const rival of this.rivals) {
      rival.prevZ = rival.z;
      updateRival(rival, dt, this);
    }
    if (this.boss && !this.boss.done) {
      const boss = this.boss;
      boss.x = lerp(boss.x, boss.targetX, 1 - Math.exp(-dt * 1.15));
      boss.z += (this.speed - stageBaseSpeed(this.stage) * CONFIG.truckSpeedFactor) * dt;
      if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt * 3);
      if (boss.z > 17) this.duelWon();
    }
    for (const coin of this.coins) updateCoin(coin, dt, this);
    for (const crate of this.crates) updateCrate(crate, dt, this);
    updateParticles(this, dt);
    this.collisions();
    this.emitSpray(dt);

    this.rivals = this.rivals.filter((r) => !r.dead);
    this.coins = this.coins.filter((c) => !c.dead);
    this.crates = this.crates.filter((c) => !c.dead);

    if (this.chain > 0) {
      this.chainTimer -= dt;
      if (this.chainTimer <= 0) {
        this.chain = 0;
        this.multiplier = 1;
      }
    }
  }

  updateAmbient(dt) {
    // Title and game-over: the city keeps rolling past the parked car.
    const p = this.player;
    this.speed = lerp(this.speed, this.state === 'title' ? 24 : 9, 1 - Math.exp(-dt * 1.5));
    this.distance += this.speed * dt;
    if (this.state === 'title') {
      p.x = Math.sin(this.time * 0.3) * 1.6;
      p.steer = Math.cos(this.time * 0.3) * 0.3;
    }
    this.director.updateAmbient(dt, this);
    for (const rival of this.rivals) {
      rival.prevZ = rival.z;
      updateRival(rival, dt, this);
    }
    for (const coin of this.coins) updateCoin(coin, dt, this);
    for (const crate of this.crates) updateCrate(crate, dt, this);
    updateParticles(this, dt);
    this.emitSpray(dt);
    this.rivals = this.rivals.filter((r) => !r.dead);
    this.coins = this.coins.filter((c) => !c.dead);
    this.crates = this.crates.filter((c) => !c.dead);
  }

  handleKeys() {
    const input = this.input;
    if (input.wasPressed('KeyM')) {
      this.muted = !this.muted;
      this.sound.setMuted(this.muted);
    }
    const clicked = this.input.mouse.down && !this.prevMouseDown;
    if (this.state === 'title') {
      if (input.wasPressed('Enter') || clicked) this.startGame();
    } else if (this.state === 'playing') {
      if (input.wasPressed('KeyP')) {
        this.state = 'paused';
        this.sound.stopBassLoop();
        this.sound.stopEngine();
      }
      if (input.wasPressed('KeyR')) this.startGame();
    } else if (this.state === 'paused') {
      if (input.wasPressed('KeyP')) {
        this.state = 'playing';
        this.sound.startBassLoop();
        this.sound.startEngine();
      }
      if (input.wasPressed('KeyR')) this.startGame();
    } else if (this.state === 'gameover') {
      if (input.wasPressed('KeyR') || input.wasPressed('Enter')) this.startGame();
    }
    this.prevMouseDown = this.input.mouse.down;
  }

  update(dt) {
    if (!this.shotMode) this.handleKeys();
    if (this.announcement) {
      this.announcement.timer -= dt;
      if (this.announcement.timer <= 0) this.announcement = null;
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.5);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.9);
    for (const t of this.texts) {
      t.life += dt;
      t.y += dt * 2.2;
    }
    this.texts = this.texts.filter((t) => t.life < t.maxLife);

    if (this.state === 'playing') this.updatePlaying(dt);
    else if (this.state === 'title' || this.state === 'gameover') this.updateAmbient(dt);
  }
}

// ---- boot -------------------------------------------------------------------

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const renderer = new Renderer(glCanvas, hudCanvas);
const game = new Game(glCanvas);
window.__game = game;

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  game.shotMode = shotName;
  stageShot(game, shotName);
}

let last = performance.now();
let shotFrames = 0;
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.shotMode) dt = 0.004;
  game.time += dt;
  game.update(dt);
  renderer.render(game, dt);
  game.input.endFrame();
  if (game.shotMode) {
    shotFrames += 1;
    if (shotFrames >= 14 && renderer.allTexturesReady()) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

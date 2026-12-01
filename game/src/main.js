// NOVA SALVAGE — main.js
// The game itself: state machine (title, playing, paused, game over), the
// player, firing, collisions, scoring and the multiplier chain. Rendering
// is render.js (WebGL) plus hud.js (the 2D overlay); the things that fly
// live in entities.js; the wave director is waves.js.
//
// Fly with WASD or the arrows, aim with the mouse, hold click or Space to
// fire. Chain nova cores to raise the multiplier to x8; a hit resets it.

import { CONFIG, VIEW, clamp, lerp, mulberry32 } from './config.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { WaveDirector } from './waves.js';
import {
  createBolt, createCore, createEnemy, spawnExplosion, spawnPickupBurst,
  updateBolt, updateCore, updateEnemy, updateParticles,
} from './entities.js';
import { mat4Compose, transformPoint } from './gl.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';

const CORE_DROP_CHANCE = 0.3;
const BEST_KEY = 'nova-salvage-best';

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
    this.director = new WaveDirector();
    this.rng = mulberry32(20261202);
    this.state = 'title';
    this.time = 0;
    this.score = 0;
    this.best = loadBest();
    this.chain = 0;
    this.multiplier = 1;
    this.bestCombo = 0;
    this.chainTimer = 0;
    this.coresCollected = 0;
    this.player = {
      x: 0, y: 0, vx: 0, vy: 0,
      lives: CONFIG.maxLives, invulnerable: 0,
      bank: 0, yaw: 0, pitch: 0, renderMatrix: null,
    };
    this.enemies = [];
    this.bolts = [];
    this.cores = [];
    this.particles = [];
    this.debris = [];
    this.flashes = [];
    this.texts = [];
    this.announcement = null;
    this.damageFlash = 0;
    this.shake = 0;
    this.muzzle = 0;
    this.fireTimer = 0;
    this.coreTimer = 1.2;
    this.deathReason = '';
    this.deathWave = 0;
    this.finalScore = 0;
    this.waveReached = 0;
    this.muted = false;
    this.shotMode = null;
    this.prevMouseDown = false;
  }

  // The headless playtest drives the game through this name.
  get bullets() {
    return this.bolts;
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

  startGame() {
    this.sound.ensure();
    this.score = 0;
    this.chain = 0;
    this.multiplier = 1;
    this.bestCombo = 0;
    this.chainTimer = 0;
    this.coresCollected = 0;
    this.enemies = [];
    this.bolts = [];
    this.cores = [];
    this.particles = [];
    this.debris = [];
    this.flashes = [];
    this.texts = [];
    this.announcement = null;
    this.damageFlash = 0;
    this.shake = 0;
    this.muzzle = 0;
    this.fireTimer = 0;
    this.coreTimer = 1.2;
    const p = this.player;
    p.x = 0; p.y = 0; p.vx = 0; p.vy = 0;
    p.lives = CONFIG.maxLives;
    p.invulnerable = 1.2;
    p.bank = 0; p.yaw = 0; p.pitch = 0;
    this.director = new WaveDirector();
    this.state = 'playing';
    this.director.startWave(1, this);
    this.sound.startBassLoop();
  }

  damagePlayer(deathName = 'A DART', verb = 'SHREDDED') {
    if (this.state !== 'playing' || this.player.invulnerable > 0) return;
    const p = this.player;
    p.lives -= 1;
    this.damageFlash = 0.7;
    this.shake = Math.max(this.shake, 0.9);
    this.chain = 0;
    this.multiplier = 1;
    this.chainTimer = 0;
    spawnExplosion(this, p.x, p.y, -1, '#ffb84d', 0.8, 4);
    this.sound.hit();
    if (p.lives <= 0) {
      this.deathReason = `${verb} BY ${deathName}`;
      this.deathWave = this.director.wave;
      this.finalScore = this.score;
      this.waveReached = this.director.wave;
      if (this.score > this.best) {
        this.best = this.score;
        saveBest(this.best);
      }
      spawnExplosion(this, p.x, p.y, 0, '#ff8a5c', 2.2, 10);
      this.shake = 1.6;
      this.state = 'gameover';
      this.sound.gameOver();
      this.sound.stopBassLoop();
    } else {
      p.invulnerable = CONFIG.invulnerableSeconds;
    }
  }

  killEnemy(e) {
    e.dead = true;
    this.addScore(e.score, e.x, e.y, e.z);
    const big = e.type === 'bulwark' || e.type === 'splitter' || e.type === 'minelayer';
    spawnExplosion(this, e.x, e.y, e.z, e.accent, e.type === 'bulwark' ? 2.6 : big ? 1.3 : 1, e.type === 'bulwark' ? 12 : 5);
    if (e.type === 'bulwark') {
      this.shake = Math.max(this.shake, 1.2);
      this.sound.bigExplosion();
    } else if (big) {
      this.sound.bigExplosion();
    } else {
      this.sound.enemyDie();
    }
    if (e.type === 'splitter') {
      for (const off of [-1.7, 1.7]) {
        this.enemies.push(createEnemy('mini', e.x + off, e.y + (off > 0 ? 0.9 : -0.9), e.z, this.director.wave, this.rng));
      }
    }
    if (e.type !== 'mine' && this.rng() < CORE_DROP_CHANCE && this.cores.length < CONFIG.maxFieldCores + 6) {
      this.cores.push(createCore(e.x, e.y, e.z, this.rng));
    }
  }

  collectCore(core) {
    core.dead = true;
    this.chain += 1;
    this.chainTimer = CONFIG.chainWindowSeconds;
    this.multiplier = Math.min(CONFIG.maxMultiplier, Math.max(1, this.chain));
    this.bestCombo = Math.max(this.bestCombo, this.multiplier);
    this.coresCollected += 1;
    this.addScore(core.value, core.x, core.y, core.z);
    spawnPickupBurst(this, core.x, core.y, core.z);
    this.sound.pickup(this.chain);
  }

  updatePlayer(dt) {
    const p = this.player;
    const ease = 1 - Math.exp(-dt * 9);
    p.vx = lerp(p.vx, this.input.axisX() * CONFIG.playerSpeed, ease);
    p.vy = lerp(p.vy, this.input.axisY() * CONFIG.playerSpeed, ease);
    p.x = clamp(p.x + p.vx * dt, -CONFIG.fieldX, CONFIG.fieldX);
    p.y = clamp(p.y + p.vy * dt, -CONFIG.fieldY, CONFIG.fieldY);
    const tilt = 1 - Math.exp(-dt * 8);
    p.bank = lerp(p.bank, clamp(-p.vx * 0.030, -0.9, 0.9), tilt);
    p.yaw = lerp(p.yaw, clamp(-p.vx * 0.011, -0.45, 0.45), tilt);
    p.pitch = lerp(p.pitch, clamp(p.vy * 0.011, -0.4, 0.4), tilt);
    if (p.invulnerable > 0) p.invulnerable -= dt;
  }

  aimDirection(renderer) {
    // The ray through the mouse from the chase camera, in world space.
    const mouse = this.input.mouse;
    const ndcX = mouse.inside ? (mouse.x / VIEW.width) * 2 - 1 : 0;
    const ndcY = mouse.inside ? 1 - (mouse.y / VIEW.height) * 2 : 0.05;
    const eye = renderer.camPos;
    const target = renderer.camTarget || [0, 1, -26];
    const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
    const fl = Math.hypot(f[0], f[1], f[2]) || 1;
    const forward = [f[0] / fl, f[1] / fl, f[2] / fl];
    let right = [forward[2], 0, -forward[0]];
    const rl = Math.hypot(right[0], right[2]) || 1;
    right = [right[0] / rl, 0, right[2] / rl];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    const tanF = Math.tan((62 * Math.PI) / 360);
    const aspect = VIEW.width / VIEW.height;
    const d = [
      forward[0] + right[0] * ndcX * tanF * aspect + up[0] * ndcY * tanF,
      forward[1] + right[1] * ndcX * tanF * aspect + up[1] * ndcY * tanF,
      forward[2] + right[2] * ndcX * tanF * aspect + up[2] * ndcY * tanF,
    ];
    const dl = Math.hypot(d[0], d[1], d[2]) || 1;
    // A point far along the ray: bolts converge on it from the wing guns.
    return [eye[0] + (d[0] / dl) * 80, eye[1] + (d[1] / dl) * 80, eye[2] + (d[2] / dl) * 80];
  }

  handleFire(dt, renderer) {
    this.fireTimer -= dt;
    if (!this.input.firing || this.fireTimer > 0) return;
    this.fireTimer = CONFIG.fireCooldown;
    const p = this.player;
    const aimPoint = this.aimDirection(renderer);
    const matrix = mat4Compose(p.x, p.y, 0, p.pitch, p.yaw, p.bank, 1, 1, 1);
    for (const side of [-0.95, 0.95]) {
      const pos = transformPoint(matrix, side, -0.05, -2.3);
      const d = [aimPoint[0] - pos[0], aimPoint[1] - pos[1], aimPoint[2] - pos[2]];
      const dl = Math.hypot(d[0], d[1], d[2]) || 1;
      this.bolts.push(createBolt(
        pos[0], pos[1], pos[2],
        (d[0] / dl) * CONFIG.bulletSpeed, (d[1] / dl) * CONFIG.bulletSpeed, (d[2] / dl) * CONFIG.bulletSpeed,
        true,
      ));
    }
    this.muzzle = 0.055;
    this.sound.shoot();
  }

  collisions() {
    const p = this.player;
    for (const b of this.bolts) {
      if (b.dead) continue;
      if (b.friendly) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dx = b.x - e.x; const dy = b.y - e.y; const dz = b.z - e.z;
          const r = e.radius + b.radius;
          if (dx * dx + dy * dy + dz * dz < r * r) {
            b.dead = true;
            e.hp -= 1;
            e.flash = 0.9;
            if (e.hp <= 0) this.killEnemy(e);
            break;
          }
        }
      } else {
        const dx = b.x - p.x; const dy = b.y - p.y; const dz = b.z;
        const r = CONFIG.playerRadius + b.radius;
        if (dx * dx + dy * dy + dz * dz < r * r) {
          b.dead = true;
          this.damagePlayer(b.sourceDeath, b.sourceVerb);
        }
      }
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy, e.z);
      const hitR = e.radius + CONFIG.playerRadius;
      if (e.type === 'mine' && dist < 3.6) {
        e.dead = true;
        spawnExplosion(this, e.x, e.y, e.z, e.accent, 1.2, 5);
        this.sound.bigExplosion();
        if (dist < hitR + 1.2) this.damagePlayer(e.deathName, e.verb);
        continue;
      }
      if (dist < hitR) {
        this.killEnemy(e);
        this.damagePlayer(e.deathName, e.verb);
        continue;
      }
      // Graze: a hostile slips past close enough to feel the wind.
      if (!e.grazed && e.type !== 'mine' && e.z > 1.5 && e.z < 6.5) {
        const d2d = Math.hypot(dx, dy);
        if (d2d < CONFIG.grazeRadius + e.radius && d2d > hitR) {
          e.grazed = true;
          this.addScore(CONFIG.grazeValue, p.x, p.y + 2.2, 0);
          this.sound.graze();
        }
      }
    }

    for (const c of this.cores) {
      if (c.dead) continue;
      const dist = Math.hypot(c.x - p.x, c.y - p.y, c.z);
      if (dist < CONFIG.coreCollectRadius + c.radius) this.collectCore(c);
    }
  }

  updatePlaying(dt, renderer) {
    this.director.update(dt, this);
    this.updatePlayer(dt);
    this.handleFire(dt, renderer);

    this.coreTimer -= dt;
    if (this.coreTimer <= 0 && this.cores.length < CONFIG.maxFieldCores) {
      this.coreTimer = CONFIG.coreSpawnSeconds;
      const x = (this.rng() * 2 - 1) * CONFIG.fieldX;
      const y = (this.rng() * 2 - 1) * CONFIG.fieldY;
      this.cores.push(createCore(x, y, CONFIG.spawnZ + this.rng() * 30, this.rng));
    }

    for (const e of [...this.enemies]) updateEnemy(e, dt, this);
    for (const b of this.bolts) updateBolt(b, dt);
    for (const c of this.cores) updateCore(c, dt, this);
    updateParticles(this, dt);
    this.collisions();

    this.enemies = this.enemies.filter((e) => !e.dead);
    this.bolts = this.bolts.filter((b) => !b.dead);
    this.cores = this.cores.filter((c) => !c.dead);

    if (this.chain > 0) {
      this.chainTimer -= dt;
      if (this.chainTimer <= 0) {
        this.chain = 0;
        this.multiplier = 1;
      }
    }
  }

  updateAmbient(dt) {
    // Title and game-over: the world keeps drifting past the wreck.
    const p = this.player;
    if (this.state === 'title') {
      p.x = Math.sin(this.time * 0.35) * 4;
      p.y = Math.sin(this.time * 0.8) * 1.2;
      p.bank = Math.sin(this.time * 0.35 + 0.6) * 0.22;
      p.yaw = Math.cos(this.time * 0.35) * 0.12;
      p.pitch = Math.sin(this.time * 0.8 + 1) * 0.06;
      if (this.cores.length < 6 && this.rng() < dt * 0.9) {
        this.cores.push(createCore((this.rng() * 2 - 1) * 20, (this.rng() * 2 - 1) * 10, -60 - this.rng() * 80, this.rng));
      }
    }
    for (const e of [...this.enemies]) updateEnemy(e, dt, this);
    for (const b of this.bolts) updateBolt(b, dt);
    for (const c of this.cores) updateCore(c, dt, this);
    updateParticles(this, dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.bolts = this.bolts.filter((b) => !b.dead);
    this.cores = this.cores.filter((c) => !c.dead);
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
      }
      if (input.wasPressed('KeyR')) this.startGame();
    } else if (this.state === 'paused') {
      if (input.wasPressed('KeyP')) {
        this.state = 'playing';
        this.sound.startBassLoop();
      }
      if (input.wasPressed('KeyR')) this.startGame();
    } else if (this.state === 'gameover') {
      if (input.wasPressed('KeyR')) this.startGame();
    }
    this.prevMouseDown = this.input.mouse.down;
  }

  update(dt, renderer) {
    if (!this.shotMode) this.handleKeys();
    if (this.announcement) {
      this.announcement.timer -= dt;
      if (this.announcement.timer <= 0) this.announcement = null;
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.5);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.9);
    if (this.muzzle > 0) this.muzzle -= dt;
    for (const t of this.texts) {
      t.life += dt;
      t.y += dt * 2.4;
    }
    this.texts = this.texts.filter((t) => t.life < t.maxLife);

    if (this.state === 'playing') this.updatePlaying(dt, renderer);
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
  game.update(dt, renderer);
  renderer.render(game, dt);
  game.input.endFrame();
  if (game.shotMode) {
    shotFrames += 1;
    if (shotFrames === 14) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

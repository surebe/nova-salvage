// NOVA SALVAGE — main.js
// The game loop, the state machine (title / playing / paused / game over)
// and the scoring: chained core pickups raise the multiplier up to ×8, a
// graze pays a bonus, and any hit resets the multiplier to ×1. The scoring
// pays for risk on purpose: cores sit where the enemies are.

import { CONFIG, VIEW, clamp } from './config.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import {
  createBullet, createCore, createEnemy, createFloatText, createMine, createParticle,
  createPlayer, updateBullet, updateCore, updateEnemy, updateFloatText,
  updateMine, updateParticle, updatePlayer,
} from './entities.js';
import { WaveDirector } from './waves.js';
import { createStarfield, drawGame, spritesReady } from './render.js';
import { stageShotScene } from './shots.js';

const BEST_KEY = 'nova-salvage-best';

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private mode or a host that blocks storage: the run still counts.
  }
}

// What the death banner prints for each killer.
function deathReasonFor(source, enemy) {
  if (source === 'mine') return 'BLOWN UP BY A MINE';
  if (source === 'bullet') return 'CAUGHT BY BULWARK FIRE';
  switch (enemy.type) {
    case 'dart': return 'SHREDDED BY A DART';
    case 'drifter': return 'RAMMED BY A DRIFTER';
    case 'weaver': return 'CAUGHT BY A WEAVER';
    case 'splitter': return 'SPLIT BY A SPLITTER';
    case 'mini': return 'SWARMED BY A MINI';
    case 'minelayer': return 'RAMMED BY A MINE-LAYER';
    case 'bulwark': return 'CRUSHED BY THE BULWARK';
    default: return 'LOST IN THE NOVA';
  }
}

class NovaSalvage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.sound = new SoundEngine();
    this.director = new WaveDirector();
    this.starfield = createStarfield(20261201);
    this.time = 0;
    this.best = loadBest();
    this.shotMode = null;
    this.shotFrames = 0;
    this.resetRun();
    this.state = 'title';
    // Title-screen drift: a few enemies and cores wander behind the menu.
    this.titleDrift = [];
    for (let i = 0; i < 5; i += 1) {
      this.titleDrift.push({
        type: ['drifter', 'weaver', 'dart'][i % 3],
        x: 150 + i * 230,
        y: 480 + (i % 2) * 90,
        t: i * 1.3,
      });
    }
    window.__game = this;
    window.__shotReady = false;
  }

  resetRun() {
    this.player = createPlayer();
    this.enemies = [];
    this.cores = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.mines = [];
    this.particles = [];
    this.texts = [];
    this.score = 0;
    this.chain = 0;
    this.multiplier = 1;
    this.chainTimer = 0;
    this.coresCollected = 0;
    this.bestCombo = 1;
    this.coreTimer = 1.2;
    this.shake = 0;
    this.flash = 0;
    this.announcement = null;
    this.finalScore = 0;
    this.deathReason = '';
    this.deathWave = 1;
    this.waveReached = 1;
    this.director = new WaveDirector();
  }

  get wave() {
    return this.director.wave;
  }

  announce(title, sub) {
    this.announcement = { title, sub: sub || '', timer: 2.2 };
  }

  addScoreRaw(amount) {
    this.score += amount;
  }

  addScore(base, x, y, label) {
    const amount = base * this.multiplier;
    this.score += amount;
    this.texts.push(createFloatText(x, y, label ? `${label} +${amount}` : `+${amount}`, '#ffd94a', 20));
    return amount;
  }

  collectCore(core) {
    this.chain += 1;
    this.chainTimer = CONFIG.chainWindowSeconds;
    this.multiplier = clamp(this.chain, 1, CONFIG.maxMultiplier);
    if (this.multiplier > this.bestCombo) this.bestCombo = this.multiplier;
    this.coresCollected += 1;
    const amount = CONFIG.coreValue * this.multiplier;
    this.score += amount;
    this.texts.push(createFloatText(core.x, core.y - 14, `+${amount}`, '#4de8ff', 20));
    if (this.multiplier > 1) {
      this.texts.push(createFloatText(core.x, core.y - 38, `×${this.multiplier}`, '#ffd94a', 16));
    }
    this.particles.push(...createParticle(core.x, core.y, '#4de8ff', 8, 160, 0.5));
    this.sound.pickup(this.chain);
  }

  startGame() {
    this.sound.ensure();
    this.resetRun();
    this.state = 'playing';
    this.director.startWave(1, this);
    this.sound.startBassLoop();
  }

  gameOver(reason) {
    this.state = 'gameover';
    this.finalScore = this.score;
    this.deathReason = reason;
    this.deathWave = this.director.wave;
    this.waveReached = this.director.wave;
    if (this.score > this.best) {
      this.best = this.score;
      saveBest(this.best);
    }
    this.particles.push(...createParticle(this.player.x, this.player.y, '#7dffce', 30, 320, 1.0));
    this.particles.push(...createParticle(this.player.x, this.player.y, '#ff4d6d', 16, 220, 0.9));
    this.shake = 22;
    this.sound.bigExplosion();
    this.sound.gameOver();
    this.sound.stopBassLoop();
  }

  hitPlayer(source, enemy) {
    if (this.player.invulnerable > 0 || this.state !== 'playing') return;
    this.player.lives -= 1;
    this.chain = 0;
    this.multiplier = 1;
    this.chainTimer = 0;
    this.shake = 18;
    this.flash = 1;
    this.sound.hit();
    this.particles.push(...createParticle(this.player.x, this.player.y, '#ff4d6d', 18, 280, 0.7));
    if (this.player.lives <= 0) {
      this.gameOver(deathReasonFor(source, enemy));
    } else {
      this.player.invulnerable = CONFIG.invulnerableSeconds;
      this.announce(`HULL HIT — ${this.player.lives} ${this.player.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 'MULTIPLIER RESET TO ×1');
    }
  }

  killEnemy(enemy, index) {
    this.enemies.splice(index, 1);
    this.addScore(enemy.score, enemy.x, enemy.y);
    this.particles.push(...createParticle(enemy.x, enemy.y, enemy.color, 16, 260, 0.7));
    this.sound.enemyDie();
    if (enemy.type === 'splitter') {
      // A splitter dies into two fast minis: the kill is never free.
      for (const offset of [-14, 14]) {
        const mini = createEnemy('mini', enemy.x + offset, enemy.y, this.director.wave);
        this.enemies.push(mini);
      }
      this.texts.push(createFloatText(enemy.x, enemy.y - 24, 'IT SPLIT!', '#7dff5c', 18));
    }
    if (enemy.type === 'bulwark') {
      this.director.boss = null;
      this.sound.bigExplosion();
      this.shake = 24;
      for (let i = 0; i < 5; i += 1) {
        this.cores.push(createCore(
          enemy.x + (Math.random() - 0.5) * 160,
          enemy.y + (Math.random() - 0.5) * 160,
        ));
      }
      this.announce('BULWARK DESTROYED', `+${(enemy.score * this.multiplier).toLocaleString('en-US')}`);
    } else if (enemy.type === 'splitter' || enemy.type === 'minelayer' || Math.random() < 0.55) {
      this.cores.push(createCore(enemy.x, enemy.y));
    }
  }

  fireBullet() {
    const player = this.player;
    const noseX = player.x + Math.cos(player.angle) * (player.radius + 6);
    const noseY = player.y + Math.sin(player.angle) * (player.radius + 6);
    this.bullets.push(createBullet(noseX, noseY, player.angle, true));
    player.fireTimer = CONFIG.fireCooldown;
    this.sound.shoot();
  }

  // --- per-frame ----------------------------------------------------------

  update(dt) {
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 40 * dt);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - 2.4 * dt);
    if (this.announcement) {
      this.announcement.timer -= dt;
      if (this.announcement.timer <= 0) this.announcement = null;
    }

    // Keys are read once per frame into locals so one press can never fire
    // two branches (pause then instantly un-pause, restart twice).
    const pPressed = this.input.wasPressed('KeyP') || this.input.wasPressed('Escape');
    const rPressed = this.input.wasPressed('KeyR');
    const mPressed = this.input.wasPressed('KeyM');
    const launchPressed = this.input.wasPressed('Enter') || this.input.wasPressed('Mouse0') || this.input.wasPressed('Space');

    if (this.state === 'title') {
      for (const drifter of this.titleDrift) {
        drifter.t += dt;
        drifter.x += Math.sin(drifter.t) * 12 * dt;
        drifter.y += Math.cos(drifter.t * 0.7) * 10 * dt;
      }
      if (launchPressed) this.startGame();
    } else if (this.state === 'playing') {
      if (pPressed) this.state = 'paused';
      else if (rPressed) this.startGame();
      else this.updatePlaying(dt);
    } else if (this.state === 'paused') {
      if (pPressed) this.state = 'playing';
      else if (rPressed) this.startGame();
    } else if (this.state === 'gameover') {
      this.updateVisuals(dt);
      if (rPressed || launchPressed) this.startGame();
    }

    if (mPressed) this.sound.setMuted(!this.sound.muted);
  }

  updatePlaying(dt) {
    const player = this.player;
    updatePlayer(player, this.input, dt);

    if (this.input.firing && player.fireTimer <= 0) this.fireBullet();

    // Chain decay: stop collecting and the multiplier bleeds away.
    if (this.chain > 0) {
      this.chainTimer -= dt;
      if (this.chainTimer <= 0) {
        this.chain = 0;
        this.multiplier = 1;
      }
    }

    // Trickle fresh cores onto the field.
    this.coreTimer -= dt;
    if (this.coreTimer <= 0) {
      this.coreTimer = CONFIG.coreSpawnSeconds;
      if (this.cores.length < CONFIG.maxFieldCores) {
        let x = 0;
        let y = 0;
        for (let tries = 0; tries < 8; tries += 1) {
          x = 60 + Math.random() * (VIEW.width - 120);
          y = 120 + Math.random() * (VIEW.height - 200);
          if (Math.hypot(x - player.x, y - player.y) > 160) break;
        }
        this.cores.push(createCore(x, y));
      }
    }

    this.director.update(dt, this);

    const world = {
      player,
      enemyBullets: this.enemyBullets,
      mines: this.mines,
      bossFired: false,
    };
    for (const enemy of this.enemies) updateEnemy(enemy, dt, world);

    // Player bullets vs enemies (and mines).
    for (let i = this.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = this.bullets[i];
      updateBullet(bullet, dt);
      if (bullet.life <= 0 || bullet.x < 0 || bullet.x > VIEW.width || bullet.y < 0 || bullet.y > VIEW.height) {
        this.bullets.splice(i, 1);
        continue;
      }
      let consumed = false;
      for (let j = this.enemies.length - 1; j >= 0; j -= 1) {
        const enemy = this.enemies[j];
        const rr = enemy.radius + bullet.radius;
        if ((enemy.x - bullet.x) ** 2 + (enemy.y - bullet.y) ** 2 < rr * rr) {
          enemy.hp -= 1;
          enemy.flash = 0.12;
          this.particles.push(...createParticle(bullet.x, bullet.y, '#ffe98a', 4, 160, 0.35));
          if (enemy.hp <= 0) this.killEnemy(enemy, j);
          consumed = true;
          break;
        }
      }
      if (!consumed) {
        for (let j = this.mines.length - 1; j >= 0; j -= 1) {
          const mine = this.mines[j];
          const rr = mine.radius + bullet.radius;
          if ((mine.x - bullet.x) ** 2 + (mine.y - bullet.y) ** 2 < rr * rr) {
            this.mines.splice(j, 1);
            this.particles.push(...createParticle(mine.x, mine.y, '#ffb84d', 10, 200, 0.5));
            this.addScore(25, mine.x, mine.y);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) this.bullets.splice(i, 1);
    }

    // Enemy bullets vs the player.
    for (let i = this.enemyBullets.length - 1; i >= 0; i -= 1) {
      const bullet = this.enemyBullets[i];
      updateBullet(bullet, dt);
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > VIEW.width + 20 || bullet.y < -20 || bullet.y > VIEW.height + 20) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      const rr = player.radius + bullet.radius;
      if ((player.x - bullet.x) ** 2 + (player.y - bullet.y) ** 2 < rr * rr) {
        this.enemyBullets.splice(i, 1);
        this.hitPlayer('bullet', null);
      }
    }

    // Enemies vs the player: hit, or a graze that pays for the risk. An
    // enemy that rams the skiff is destroyed in the impact, so one body can
    // never drain two lives.
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      const hitR = enemy.radius + player.radius - 2;
      if (d < hitR) {
        this.enemies.splice(i, 1);
        this.particles.push(...createParticle(enemy.x, enemy.y, enemy.color, 14, 240, 0.6));
        this.hitPlayer('enemy', enemy);
        if (this.state !== 'playing') return;
      } else if (d < hitR + CONFIG.grazeRadius && enemy.grazeTimer <= 0) {
        enemy.grazeTimer = 1.2;
        const amount = CONFIG.grazeValue * this.multiplier;
        this.score += amount;
        this.texts.push(createFloatText(player.x, player.y - 30, `GRAZE +${amount}`, '#4de8ff', 18));
        this.sound.graze();
      }
    }

    // Mines vs the player.
    for (let i = this.mines.length - 1; i >= 0; i -= 1) {
      const mine = this.mines[i];
      updateMine(mine, dt);
      if (mine.life <= 0) {
        this.mines.splice(i, 1);
        continue;
      }
      if (mine.armed <= 0) {
        const d = Math.hypot(mine.x - player.x, mine.y - player.y);
        if (d < mine.radius + player.radius + 6) {
          this.mines.splice(i, 1);
          this.particles.push(...createParticle(mine.x, mine.y, '#ff4d6d', 18, 280, 0.7));
          this.sound.bigExplosion();
          this.hitPlayer('mine', null);
          if (this.state !== 'playing') return;
        }
      }
    }

    // Cores vs the player.
    for (let i = this.cores.length - 1; i >= 0; i -= 1) {
      const core = this.cores[i];
      updateCore(core, dt, player);
      if (core.life <= 0) {
        this.cores.splice(i, 1);
        continue;
      }
      const d = Math.hypot(core.x - player.x, core.y - player.y);
      if (d < CONFIG.coreCollectRadius + core.radius) {
        this.cores.splice(i, 1);
        this.collectCore(core);
      }
    }

    this.updateVisuals(dt);
  }

  // Particles, floating text and enemy idle motion: also used to settle a
  // staged screenshot scene a few frames before it is captured.
  updateVisuals(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      updateParticle(this.particles[i], dt);
      if (this.particles[i].life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i -= 1) {
      updateFloatText(this.texts[i], dt);
      if (this.texts[i].life <= 0) this.texts.splice(i, 1);
    }
    for (const enemy of this.enemies) enemy.t += dt * 0.4;
    for (const core of this.cores) core.t += dt;
    for (const bullet of this.bullets) updateBullet(bullet, dt);
    for (const bullet of this.enemyBullets) updateBullet(bullet, dt);
  }

  advanceShotFrames(frames) {
    for (let i = 0; i < frames; i += 1) this.updateVisuals(1 / 60);
  }

  // --- loop ---------------------------------------------------------------

  frame(now) {
    const dt = Math.min(0.033, (now - (this.lastNow ?? now)) / 1000 || 0.016);
    this.lastNow = now;
    if (this.shotMode) {
      // Staged scene: frozen after staging, painted a few frames in. The
      // clock stays put so blinking cues (PRESS R, CLICK TO LAUNCH) are
      // always in their visible phase in the captured frame.
      this.shotFrames += 1;
      // Screenshots wait for the painted sprites (or 30 frames, so a
      // failed load can never hang the capture).
      if (this.shotFrames >= 3 && (spritesReady() || this.shotFrames >= 30)) window.__shotReady = true;
    } else {
      this.update(dt);
    }
    drawGame(this.ctx, this);
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  start() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      this.shotMode = shot;
      const seed = Number(params.get('seed') || '7');
      stageShotScene(this, shot, Number.isFinite(seed) ? seed : 7);
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}

const canvas = document.getElementById('game');
const game = new NovaSalvage(canvas);
game.start();

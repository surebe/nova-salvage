// NOVA SALVAGE — entities.js
// Factories and per-frame behaviour for everything that moves: the player
// skiff, the five enemy types plus the Bulwark boss, nova cores, bullets,
// mines, particles and floating score text. Drawing lives in render.js;
// this file only owns data and movement.

import { CONFIG, ENEMY_STATS, VIEW, clamp, dist2 } from './config.js';

export function createPlayer() {
  return {
    kind: 'player',
    x: VIEW.width / 2,
    y: VIEW.height / 2 + 120,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: CONFIG.playerRadius,
    lives: CONFIG.maxLives,
    invulnerable: 0,
    fireTimer: 0,
    thrust: 0,
  };
}

export function createEnemy(type, x, y, wave, rng = Math.random) {
  const stats = ENEMY_STATS[type];
  return {
    kind: 'enemy',
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    speed: stats.speed * (1 + (wave - 1) * 0.06),
    score: stats.score,
    color: stats.color,
    name: stats.name,
    // Per-type behaviour state.
    t: rng() * Math.PI * 2,
    state: 'stalk',
    stateTimer: 0.8 + rng() * 0.8,
    lockX: 0,
    lockY: 0,
    grazeTimer: 0,
    fireTimer: 1.5 + rng() * 1.5,
    mineTimer: 2 + rng() * 2,
    angle: 0,
    flash: 0,
  };
}

export function createCore(x, y, value = CONFIG.coreValue) {
  return {
    kind: 'core',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 11,
    value,
    t: Math.random() * Math.PI * 2,
    life: 14,
  };
}

export function createBullet(x, y, angle, friendly) {
  const speed = friendly ? CONFIG.bulletSpeed : 260;
  return {
    kind: 'bullet',
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: CONFIG.bulletRadius,
    friendly,
    life: friendly ? CONFIG.bulletLife : 3.2,
    angle,
  };
}

export function createMine(x, y) {
  return {
    kind: 'mine',
    x,
    y,
    radius: 12,
    t: 0,
    life: 9,
    armed: 0.6,
  };
}

export function createParticle(x, y, color, count, speed = 220, life = 0.6) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    out.push({
      kind: 'particle',
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      radius: 1.5 + Math.random() * 3,
      color,
      life: life * (0.5 + Math.random() * 0.5),
      maxLife: life,
    });
  }
  return out;
}

export function createFloatText(x, y, text, color, size = 20) {
  return { kind: 'text', x, y, text, color, size, life: 1.1, maxLife: 1.1 };
}

// --- player ---------------------------------------------------------------

export function updatePlayer(player, input, dt) {
  const move = input.moveVector();
  player.thrust = move.x !== 0 || move.y !== 0 ? 1 : 0;
  const accel = 2400;
  player.vx += move.x * accel * dt;
  player.vy += move.y * accel * dt;
  // Drag keeps the skiff from sliding forever.
  player.vx *= Math.pow(0.12, dt);
  player.vy *= Math.pow(0.12, dt);
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > CONFIG.playerSpeed) {
    player.vx = (player.vx / speed) * CONFIG.playerSpeed;
    player.vy = (player.vy / speed) * CONFIG.playerSpeed;
  }
  player.x = clamp(player.x + player.vx * dt, player.radius, VIEW.width - player.radius);
  player.y = clamp(player.y + player.vy * dt, player.radius, VIEW.height - player.radius);
  player.angle = Math.atan2(input.mouse.y - player.y, input.mouse.x - player.x);
  if (player.invulnerable > 0) player.invulnerable -= dt;
  if (player.fireTimer > 0) player.fireTimer -= dt;
}

// --- enemies --------------------------------------------------------------

// `world` is the live game state the behaviours read: player position,
// enemy bullets and mines to spawn into, and the clock.
export function updateEnemy(enemy, dt, world) {
  const player = world.player;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  enemy.t += dt;
  if (enemy.flash > 0) enemy.flash -= dt;
  if (enemy.grazeTimer > 0) enemy.grazeTimer -= dt;

  switch (enemy.type) {
    case 'drifter':
    case 'mini':
    case 'splitter': {
      // Slow, honest chase: accelerate toward the skiff.
      enemy.vx += (dx / d) * enemy.speed * 2.2 * dt;
      enemy.vy += (dy / d) * enemy.speed * 2.2 * dt;
      const s = Math.hypot(enemy.vx, enemy.vy);
      if (s > enemy.speed) {
        enemy.vx = (enemy.vx / s) * enemy.speed;
        enemy.vy = (enemy.vy / s) * enemy.speed;
      }
      enemy.angle = Math.atan2(enemy.vy, enemy.vx);
      break;
    }
    case 'dart': {
      enemy.stateTimer -= dt;
      if (enemy.state === 'stalk') {
        enemy.vx += (dx / d) * 90 * dt;
        enemy.vy += (dy / d) * 90 * dt;
        enemy.angle = Math.atan2(dy, dx);
        if (enemy.stateTimer <= 0) {
          enemy.state = 'telegraph';
          enemy.stateTimer = 0.38;
        }
      } else if (enemy.state === 'telegraph') {
        // Locked on, flashing, about to lunge: dodge NOW.
        enemy.vx *= 0.9;
        enemy.vy *= 0.9;
        enemy.lockX = dx / d;
        enemy.lockY = dy / d;
        enemy.angle = Math.atan2(enemy.lockY, enemy.lockX);
        if (enemy.stateTimer <= 0) {
          enemy.state = 'lunge';
          enemy.stateTimer = 0.55;
          enemy.vx = enemy.lockX * 620;
          enemy.vy = enemy.lockY * 620;
        }
      } else if (enemy.state === 'lunge') {
        if (enemy.stateTimer <= 0) {
          enemy.state = 'stalk';
          enemy.stateTimer = 1.1 + Math.random() * 0.7;
        }
      }
      break;
    }
    case 'weaver': {
      // Sine weave across the approach line: readable, dodgeable.
      const nx = -dy / d;
      const ny = dx / d;
      const sway = Math.sin(enemy.t * 3.2) * 150;
      enemy.vx += ((dx / d) * enemy.speed + nx * sway - enemy.vx) * 3 * dt;
      enemy.vy += ((dy / d) * enemy.speed + ny * sway - enemy.vy) * 3 * dt;
      enemy.angle = Math.atan2(enemy.vy, enemy.vx);
      break;
    }
    case 'minelayer': {
      // Keeps its distance and seeds the arena with mines.
      const away = d < 260 ? -1 : 0.4;
      enemy.vx += (dx / d) * enemy.speed * away * dt * 2;
      enemy.vy += (dy / d) * enemy.speed * away * dt * 2;
      const s = Math.hypot(enemy.vx, enemy.vy);
      if (s > enemy.speed) {
        enemy.vx = (enemy.vx / s) * enemy.speed;
        enemy.vy = (enemy.vy / s) * enemy.speed;
      }
      enemy.mineTimer -= dt;
      if (enemy.mineTimer <= 0) {
        enemy.mineTimer = 2.6 + Math.random() * 1.2;
        world.mines.push(createMine(enemy.x, enemy.y));
      }
      enemy.angle = Math.atan2(enemy.vy, enemy.vx);
      break;
    }
    case 'bulwark': {
      enemy.vx += (dx / d) * enemy.speed * 1.6 * dt;
      enemy.vy += (dy / d) * enemy.speed * 1.6 * dt;
      const s = Math.hypot(enemy.vx, enemy.vy);
      if (s > enemy.speed) {
        enemy.vx = (enemy.vx / s) * enemy.speed;
        enemy.vy = (enemy.vy / s) * enemy.speed;
      }
      enemy.angle = Math.atan2(dy, dx);
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        enemy.fireTimer = 2.4;
        // Radial burst: a ring the player must slip between.
        const count = 10;
        const offset = Math.random() * Math.PI;
        for (let i = 0; i < count; i += 1) {
          world.enemyBullets.push(createBullet(
            enemy.x, enemy.y, offset + (i / count) * Math.PI * 2, false,
          ));
        }
        world.bossFired = true;
      }
      break;
    }
    default:
      break;
  }

  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  // Enemies bounce softly off the arena walls instead of leaving.
  if (enemy.x < enemy.radius) { enemy.x = enemy.radius; enemy.vx = Math.abs(enemy.vx); }
  if (enemy.x > VIEW.width - enemy.radius) { enemy.x = VIEW.width - enemy.radius; enemy.vx = -Math.abs(enemy.vx); }
  if (enemy.y < enemy.radius) { enemy.y = enemy.radius; enemy.vy = Math.abs(enemy.vy); }
  if (enemy.y > VIEW.height - enemy.radius) { enemy.y = VIEW.height - enemy.radius; enemy.vy = -Math.abs(enemy.vy); }
}

// --- cores, bullets, mines, particles ------------------------------------

export function updateCore(core, dt, player) {
  core.t += dt;
  core.life -= dt;
  const d2 = dist2(core.x, core.y, player.x, player.y);
  if (d2 < CONFIG.coreMagnetRadius * CONFIG.coreMagnetRadius) {
    // Cores drift toward a near skiff: collecting feels generous.
    const d = Math.sqrt(d2) || 1;
    const pull = 900 * (1 - d / CONFIG.coreMagnetRadius);
    core.vx += ((player.x - core.x) / d) * pull * dt;
    core.vy += ((player.y - core.y) / d) * pull * dt;
  }
  core.vx *= Math.pow(0.2, dt);
  core.vy *= Math.pow(0.2, dt);
  core.x += core.vx * dt;
  core.y += core.vy * dt;
}

export function updateBullet(bullet, dt) {
  bullet.x += bullet.vx * dt;
  bullet.y += bullet.vy * dt;
  bullet.life -= dt;
}

export function updateMine(mine, dt) {
  mine.t += dt;
  mine.life -= dt;
  if (mine.armed > 0) mine.armed -= dt;
}

export function updateParticle(particle, dt) {
  particle.x += particle.vx * dt;
  particle.y += particle.vy * dt;
  particle.vx *= Math.pow(0.1, dt);
  particle.vy *= Math.pow(0.1, dt);
  particle.life -= dt;
}

export function updateFloatText(text, dt) {
  text.y -= 42 * dt;
  text.life -= dt;
}

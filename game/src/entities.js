// NOVA SALVAGE — entities.js
// The things that fly: hostile ships and their AI, bolts, nova cores,
// mines, explosion particles and debris. Factories make plain objects;
// the update functions move them. Everything streams from far ahead (-z)
// toward the player at z=0: the starfield's scroll plus each ship's own
// drive. All randomness comes from the game's seeded RNG.

import { CONFIG, ENEMY_STATS, clamp, hexToRgb } from './config.js';

export function createEnemy(type, x, y, z, wave, rng) {
  const stats = ENEMY_STATS[type];
  const speedScale = 1 + (wave - 1) * 0.04;
  return {
    kind: 'enemy',
    type,
    x, y, z,
    vx: 0, vy: 0, vz: 0,
    hp: type === 'bulwark' ? stats.hp + Math.max(0, wave - 5) * 12 : stats.hp,
    maxHp: type === 'bulwark' ? stats.hp + Math.max(0, wave - 5) * 12 : stats.hp,
    radius: stats.radius,
    speed: stats.speed * speedScale,
    score: stats.score,
    accent: stats.accent,
    deathName: stats.deathName,
    verb: stats.verb,
    name: stats.name,
    t: rng() * Math.PI * 2,
    seed: rng() * 100,
    state: type === 'dart' ? 'stalk' : type === 'bulwark' ? 'enter' : 'chase',
    stateTimer: type === 'dart' ? 0.9 + rng() * 0.5 : 0,
    lockX: 0, lockY: 0,
    fireTimer: 1.6 + rng() * 2.0,
    burstTimer: 2.2,
    mineTimer: 1.4 + rng() * 1.2,
    roll: 0,
    flash: 0,
    grazed: false,
    dead: false,
  };
}

export function createBolt(x, y, z, vx, vy, vz, friendly, source) {
  return {
    kind: 'bolt', friendly, x, y, z, vx, vy, vz, radius: 0.55, life: 6, grazed: false, dead: false,
    sourceDeath: source ? source.deathName : 'A DRIFTER',
    sourceVerb: source ? source.verb : 'SHOT DOWN',
  };
}

export function createCore(x, y, z, rng) {
  return {
    kind: 'core', x, y, z, vx: 0, vy: 0, vz: 0,
    radius: 1.15, value: CONFIG.coreValue, t: rng() * Math.PI * 2, dead: false,
  };
}

export function createMine(x, y, z, wave, rng) {
  const mine = createEnemy('mine', x, y, z, wave, rng);
  mine.state = 'drift';
  return mine;
}

// Aim from a shooter at the player's current position: bolts lead nothing,
// they are dodged by moving after they are fired.
function aimAtPlayer(game, x, y, z, speed) {
  const p = game.player;
  const dx = p.x - x;
  const dy = p.y - y;
  const dz = 0 - z;
  const len = Math.hypot(dx, dy, dz) || 1;
  return [(dx / len) * speed, (dy / len) * speed, (dz / len) * speed];
}

export function fireBoltAtPlayer(game, enemy, speed = 40) {
  const [vx, vy, vz] = aimAtPlayer(game, enemy.x, enemy.y, enemy.z, speed);
  game.bolts.push(createBolt(enemy.x, enemy.y, enemy.z + 2, vx, vy, vz, false, { deathName: enemy.deathName, verb: 'SHOT DOWN' }));
  game.sound.shoot();
}

function steerToward(e, tx, ty, strength, dt) {
  e.vx += clamp(tx - e.x, -1, 1) * strength * dt;
  e.vy += clamp(ty - e.y, -1, 1) * strength * dt;
  e.vx *= 0.92;
  e.vy *= 0.92;
}

// Move one hostile. `game` gives the player, the scroll and the bolt/core
// arrays. Kills and collisions are the caller's job (main.js).
export function updateEnemy(e, dt, game) {
  const scroll = CONFIG.scrollSpeed;
  const p = game.player;
  e.t += dt;
  if (e.flash > 0) e.flash -= dt * 6;

  switch (e.type) {
    case 'drifter': {
      steerToward(e, p.x, p.y, 26, dt);
      e.z += (scroll + e.speed) * dt;
      e.roll = Math.sin(e.t * 1.7 + e.seed) * 0.35;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && e.z > -130 && e.z < -18) {
        e.fireTimer = 2.4 + game.rng() * 1.6;
        fireBoltAtPlayer(game, e, 42);
      }
      break;
    }
    case 'dart': {
      if (e.state === 'stalk') {
        steerToward(e, p.x, p.y, 20, dt);
        e.z += (scroll + e.speed * 0.45) * dt;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0 && e.z > -120) {
          e.state = 'lunge';
          e.lockX = p.x;
          e.lockY = p.y;
          const dx = e.lockX - e.x;
          const dy = e.lockY - e.y;
          const len = Math.hypot(dx, dy) || 1;
          e.vx = (dx / len) * 26;
          e.vy = (dy / len) * 26;
        }
      } else {
        e.z += (scroll + e.speed * 2.6) * dt;
      }
      e.roll = Math.atan2(e.vy, e.vx) * 0.2;
      break;
    }
    case 'weaver': {
      e.z += (scroll + e.speed) * dt;
      e.x += Math.sin(e.t * 2.3 + e.seed) * 13 * dt;
      e.y += Math.cos(e.t * 1.9 + e.seed) * 6 * dt;
      e.roll = Math.cos(e.t * 2.3 + e.seed) * 0.7;
      break;
    }
    case 'splitter': {
      steerToward(e, p.x, p.y, 10, dt);
      e.z += (scroll + e.speed) * dt;
      e.roll = Math.sin(e.t * 0.9 + e.seed) * 0.2;
      break;
    }
    case 'mini': {
      steerToward(e, p.x, p.y, 44, dt);
      e.z += (scroll + e.speed) * dt;
      e.roll = Math.sin(e.t * 6 + e.seed) * 0.4;
      break;
    }
    case 'minelayer': {
      // It keeps its distance and seeds the lane with mines.
      const holdZ = -64;
      const approach = e.z < holdZ - 4 ? scroll + e.speed : scroll * 0.22;
      e.z += approach * dt;
      e.x += Math.sin(e.t * 0.7 + e.seed) * 7 * dt;
      e.y += Math.cos(e.t * 0.53 + e.seed) * 3.5 * dt;
      e.x = clamp(e.x, -CONFIG.fieldX - 4, CONFIG.fieldX + 4);
      e.y = clamp(e.y, -CONFIG.fieldY - 3, CONFIG.fieldY + 3);
      e.mineTimer -= dt;
      if (e.mineTimer <= 0 && e.z > -110) {
        e.mineTimer = 2.8;
        game.enemies.push(createMine(e.x, e.y - 0.6, e.z + 1.5, game.director.wave, game.rng));
      }
      break;
    }
    case 'mine': {
      e.z += (scroll * 0.8 + e.speed) * dt;
      e.roll = e.t * 1.4;
      break;
    }
    case 'bulwark': {
      if (e.state === 'enter') {
        e.z += 16 * dt;
        if (e.z >= -98) {
          e.z = -98;
          e.state = 'fight';
          game.announce('THE BULWARK', 'BRING IT DOWN');
        }
      } else {
        e.x = Math.sin(e.t * 0.22) * 9;
        e.y = Math.cos(e.t * 0.17) * 2.6;
        e.burstTimer -= dt;
        if (e.burstTimer <= 0) {
          e.burstTimer = e.hp < e.maxHp * 0.4 ? 1.7 : 2.4;
          for (let i = 0; i < 3; i += 1) {
            const spread = (i - 1) * 0.16;
            const [vx, vy, vz] = aimAtPlayer(game, e.x, e.y, e.z, 44);
            const len = Math.hypot(vx, vy) || 1;
            const px = (-vy / len) * spread * 44;
            const py = (vx / len) * spread * 44;
            game.bolts.push(createBolt(e.x, e.y - 2, e.z + 14, vx + px, vy + py, vz, false, { deathName: 'THE BULWARK', verb: 'SHOT DOWN' }));
          }
          game.sound.shoot();
        }
      }
      break;
    }
    default:
      e.z += (scroll + e.speed) * dt;
  }

  if (e.type !== 'minelayer' && e.type !== 'bulwark') {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
  }
  if (e.z > CONFIG.despawnZ) e.dead = true;
}

export function updateBolt(bolt, dt) {
  bolt.x += bolt.vx * dt;
  bolt.y += bolt.vy * dt;
  bolt.z += bolt.vz * dt;
  bolt.life -= dt;
  if (bolt.life <= 0 || bolt.z < -240 || bolt.z > 20) bolt.dead = true;
}

export function updateCore(core, dt, game) {
  core.t += dt;
  const p = game.player;
  const dx = p.x - core.x;
  const dy = p.y - core.y;
  const dz = 0 - core.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < CONFIG.coreMagnetRadius && game.state === 'playing') {
    // Close cores stream toward the ship: salvage tractor, short range.
    const pull = 34 * (1 - dist / CONFIG.coreMagnetRadius) + 8;
    core.vx = (dx / (dist || 1)) * pull;
    core.vy = (dy / (dist || 1)) * pull;
    core.vz = (dz / (dist || 1)) * pull;
  } else {
    core.vx = 0;
    core.vy = 0;
    core.vz = CONFIG.scrollSpeed;
  }
  core.x += core.vx * dt;
  core.y += core.vy * dt;
  core.z += core.vz * dt;
  if (core.z > CONFIG.despawnZ) core.dead = true;
}

// ---- explosions -------------------------------------------------------------
// Particles are simulated points (render.js draws them); debris chunks are
// tumbling boxes. A flash entry lights the meshes around it for a moment.

export function spawnExplosion(game, x, y, z, accentHex, scale = 1, debrisCount = 5) {
  const rng = game.rng;
  const accent = hexToRgb(accentHex);
  const sparks = Math.round(26 * scale);
  for (let i = 0; i < sparks; i += 1) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const speed = (4 + rng() * 15) * (0.7 + scale * 0.3);
    const warm = rng() < 0.62;
    const colour = warm
      ? [1.0, 0.45 + rng() * 0.35, 0.10]
      : accent;
    game.particles.push({
      kind: 'spark',
      x, y, z,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed,
      life: 0, maxLife: 0.45 + rng() * 0.7,
      size: (0.5 + rng() * 0.9) * (0.8 + scale * 0.25),
      colour,
      drag: 1.6,
    });
  }
  for (let i = 0; i < debrisCount; i += 1) {
    game.debris.push({
      kind: 'debris',
      x: x + (rng() - 0.5) * 1.5, y: y + (rng() - 0.5) * 1.5, z: z + (rng() - 0.5) * 1.5,
      vx: (rng() - 0.5) * 13, vy: (rng() - 0.5) * 13, vz: (rng() - 0.5) * 13 + 6,
      rx: rng() * 3, ry: rng() * 3, rz: rng() * 3,
      vrx: (rng() - 0.5) * 7, vry: (rng() - 0.5) * 7, vrz: (rng() - 0.5) * 7,
      life: 0, maxLife: 0.9 + rng() * 0.8,
      scale: (0.35 + rng() * 0.75) * (0.7 + scale * 0.3),
    });
  }
  game.flashes.push({ x, y, z, t: 0, maxT: 0.28, scale: 7 * scale });
}

export function spawnPickupBurst(game, x, y, z) {
  const rng = game.rng;
  for (let i = 0; i < 10; i += 1) {
    const theta = rng() * Math.PI * 2;
    const speed = 3 + rng() * 6;
    game.particles.push({
      kind: 'spark',
      x, y, z,
      vx: Math.cos(theta) * speed, vy: Math.sin(theta) * speed, vz: (rng() - 0.5) * 5,
      life: 0, maxLife: 0.35 + rng() * 0.3,
      size: 0.55 + rng() * 0.5,
      colour: [0.35, 0.95, 1.0],
      drag: 2.4,
    });
  }
}

export function updateParticles(game, dt) {
  for (const listName of ['particles', 'debris']) {
    const list = game[listName];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        list.splice(i, 1);
        continue;
      }
      const drag = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'debris') {
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;
      }
    }
  }
  for (let i = game.flashes.length - 1; i >= 0; i -= 1) {
    game.flashes[i].t += dt;
    if (game.flashes[i].t >= game.flashes[i].maxT) game.flashes.splice(i, 1);
  }
}

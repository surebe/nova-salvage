// NEON RUSH — entities.js
// The things on the road: rival cars and their driving, gold coins,
// dropped crates, and the particles — tyre spray, crash sparks, smoke
// and coin sparkles. Factories make plain objects; the update functions
// move them. Everything sits still in the world and streams toward the
// player at z = 0 at the player's speed, minus whatever pace of its own
// it carries. All randomness comes from the game's seeded RNG.

import { CONFIG, clamp, lerp } from './config.js';

// A rival car in a lane, cruising slower than the player. Some rivals
// change lanes on a slow timer; all of them brake when the player crowds
// their rear bumper, which lights their tail bar in the renderer.
export function createRival(typeDef, lane, z, rng) {
  return {
    kind: 'rival',
    type: typeDef.id,
    name: typeDef.name,
    deathName: typeDef.deathName,
    paint: typeDef.paint,
    x: CONFIG.laneCenters[lane],
    lane,
    targetX: CONFIG.laneCenters[lane],
    z,
    speed: typeDef.cruise,
    radius: 1.05,
    halfLength: 2.35,
    t: rng() * Math.PI * 2,
    seed: rng() * 100,
    changeTimer: 2.5 + rng() * 5,
    brake: false,
    grazed: false,
    counted: false,
    flash: 0,
    dead: false,
  };
}

export function updateRival(rival, dt, game) {
  rival.t += dt;
  const pace = 1 + (game.stage - 1) * 0.02;
  // Lane changes: ease toward the target lane centre when the timer fires.
  rival.changeTimer -= dt;
  if (rival.changeTimer <= 0) {
    rival.changeTimer = 3 + game.rng() * 5;
    const next = clamp(rival.lane + (game.rng() < 0.5 ? -1 : 1), 0, 3);
    if (next !== rival.lane) {
      rival.lane = next;
      rival.targetX = CONFIG.laneCenters[next];
    }
  }
  rival.x = lerp(rival.x, rival.targetX, 1 - Math.exp(-dt * 1.4));
  // The world streams past: the gap closes at the speed difference.
  rival.z += (game.speed - rival.speed * pace) * dt;
  // Braking: the player is close behind and roughly in line.
  const p = game.player;
  rival.brake = rival.z < -3 && rival.z > -26 && Math.abs(rival.x - p.x) < 2.2;
  if (rival.flash > 0) rival.flash = Math.max(0, rival.flash - dt * 3);
  if (rival.z > CONFIG.despawnZ + 6 || rival.z < -300) rival.dead = true;
}

export function createCoin(x, z) {
  return { kind: 'coin', x, z, radius: 0.85, t: 0, dead: false };
}

export function updateCoin(coin, dt, game) {
  coin.t += dt;
  coin.z += game.speed * dt;
  // A soft magnet in the last stretch: a coin near the car bends in.
  const p = game.player;
  const dz = coin.z;
  if (dz > -8 && dz < 1.5 && Math.abs(coin.x - p.x) < 3.0) {
    coin.x = lerp(coin.x, p.x, 1 - Math.exp(-dt * 7));
    coin.z += dt * 7;
  }
  if (coin.z > CONFIG.despawnZ) coin.dead = true;
}

export function createCrate(x, z) {
  return { kind: 'crate', x, z, radius: 0.95, halfLength: 0.7, dead: false };
}

export function updateCrate(crate, dt, game) {
  crate.z += game.speed * dt;
  if (crate.z > CONFIG.despawnZ) crate.dead = true;
}

// ---- particles -------------------------------------------------------------
// One pool, five flavours told apart by `flavour`: spray (pale blue-white,
// thrown back and up off tyres, fades fast), spark (orange, ballistic,
// for crashes and near-miss scrapes), smoke (grey, slow rise, the wreck),
// sparkle (gold, the coin pickup burst) and fruit (fat coloured discs in
// fruit colours, thrown up off a smashed fruit stall, bouncing as they land).

export function spawnParticles(game, flavour, x, y, z, count, opts = {}) {
  const colours = {
    spray: [0.75, 0.85, 1.0],
    spark: [1.0, 0.62, 0.2],
    smoke: [0.32, 0.32, 0.38],
    sparkle: [1.0, 0.82, 0.3],
  };
  const fruitColours = [
    [1.0, 0.55, 0.1], [0.95, 0.15, 0.2], [0.35, 0.85, 0.25],
    [1.0, 0.85, 0.2], [0.6, 0.3, 0.9],
  ];
  for (let i = 0; i < count; i += 1) {
    const r = game.rng;
    let vx = 0; let vy = 0; let vz = 0; let life = 0.5; let size = 1.4; let gravity = 0;
    let colour = colours[flavour];
    if (flavour === 'spray') {
      vx = (r() - 0.5) * 2.4 + (opts.vx || 0);
      vy = 1.2 + r() * 2.6;
      vz = 5 + r() * 6;
      life = 0.34 + r() * 0.3;
      size = 0.45 + r() * 0.5;
    } else if (flavour === 'fruit') {
      vx = (r() - 0.5) * 7 + (opts.vx || 0);
      vy = 5 + r() * 8;
      vz = (r() - 0.5) * 9 + (opts.vz || 0);
      life = 1.0 + r() * 0.7;
      size = 1.9 + r() * 1.6;
      gravity = -18;
      colour = fruitColours[Math.floor(r() * fruitColours.length)];
    } else if (flavour === 'spark') {
      vx = (r() - 0.5) * 15 + (opts.vx || 0);
      vy = r() * 9 + 1;
      vz = (r() - 0.5) * 15 + 4 + (opts.vz || 0);
      life = 0.4 + r() * 0.5;
      size = 1.0 + r() * 1.3;
      gravity = -16;
    } else if (flavour === 'sparkle') {
      // Coin pickup: a soft, slow fountain of pale gold — no hard pop.
      vx = (r() - 0.5) * 3.4;
      vy = 0.8 + r() * 2.4;
      vz = (r() - 0.5) * 3.4;
      life = 0.55 + r() * 0.35;
      size = 0.8 + r() * 0.7;
      gravity = -3;
      colour = [1.0, 0.87, 0.45];
    } else if (flavour === 'smoke') {
      vx = (r() - 0.5) * 1.6;
      vy = 1.6 + r() * 1.8;
      vz = 2 + r() * 3;
      life = 0.9 + r() * 0.9;
      size = 2.4 + r() * 2.6;
    } else {
      vx = (r() - 0.5) * 6;
      vy = (r() - 0.5) * 6 + 1.5;
      vz = (r() - 0.5) * 6;
      life = 0.35 + r() * 0.3;
      size = 1.0 + r() * 1.1;
    }
    game.particles.push({
      flavour, x, y, z, vx, vy, vz,
      life: 0, maxLife: life, size, gravity,
      colour,
    });
  }
  // Keep the pool bounded: the oldest particles die first.
  if (game.particles.length > 2400) {
    game.particles.splice(0, game.particles.length - 2400);
  }
}

// A smashed fruit stall: the whole display bursts up off the crates and
// rains back down, bouncing on the wet road. dirX is the sideways push
// away from the shopfront, toward the road.
export function spawnFruitBurst(game, x, y, z, dirX) {
  spawnParticles(game, 'fruit', x, y, z, 42, { vx: dirX * 6 });
  spawnParticles(game, 'spark', x, y + 0.4, z, 8, { vx: dirX * 4, vz: -6 });
  game.flashes.push({ x, y: y + 0.8, z, t: 0, maxT: 0.25, scale: 1.8 });
}

// A crash burst: sparks, smoke, tumbling chunks and a light flash the
// mesh shader uses to light the cars around it.
export function spawnCrash(game, x, y, z, scale = 1) {
  spawnParticles(game, 'spark', x, y + 0.6, z, Math.round(26 * scale));
  spawnParticles(game, 'smoke', x, y + 0.8, z, Math.round(10 * scale));
  game.flashes.push({ x, y: y + 0.8, z, t: 0, maxT: 0.32, scale: 2.8 * scale });
  for (let i = 0; i < 5 * scale; i += 1) {
    const r = game.rng;
    game.debris.push({
      x, y: y + 0.7, z,
      vx: (r() - 0.5) * 13, vy: 3 + r() * 7, vz: (r() - 0.5) * 10 + 5,
      rx: r() * 3, ry: r() * 3, rz: r() * 3,
      vrx: (r() - 0.5) * 9, vry: (r() - 0.5) * 9, vrz: (r() - 0.5) * 9,
      scale: 0.3 + r() * 0.55, life: 0, maxLife: 0.9 + r() * 0.5,
    });
  }
}

export function updateParticles(game, dt) {
  for (const p of game.particles) {
    p.life += dt;
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += (p.vz + game.speed * 0.55) * dt;
    if (p.y < 0.05 && p.flavour === 'spark') {
      p.y = 0.05;
      p.vy = Math.abs(p.vy) * 0.4;
    }
    // Fruit hits the wet asphalt and bounces, losing energy each time.
    if (p.y < 0.12 && p.flavour === 'fruit') {
      p.y = 0.12;
      p.vy = Math.abs(p.vy) * 0.45;
      p.vx *= 0.7;
      p.vz *= 0.7;
    }
  }
  game.particles = game.particles.filter((p) => p.life < p.maxLife && p.z < 20);
  for (const d of game.debris) {
    d.life += dt;
    d.vy -= 22 * dt;
    d.x += d.vx * dt;
    d.y = Math.max(0.2, d.y + d.vy * dt);
    d.z += (d.vz + game.speed * 0.55) * dt;
    d.rx += d.vrx * dt;
    d.ry += d.vry * dt;
    d.rz += d.vrz * dt;
  }
  game.debris = game.debris.filter((d) => d.life < d.maxLife && d.z < 20);
  for (const f of game.flashes) f.t += dt;
  game.flashes = game.flashes.filter((f) => f.t < f.maxT);
}

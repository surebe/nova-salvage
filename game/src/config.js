// NOVA SALVAGE — config.js
// The numbers that make the game: tuning, wave tables, enemy stats and the
// palette. Kept apart from the code that uses them so a balance pass touches
// one file only. The world is 3D: the player flies in the x/y plane at z=0
// and the collapsing starfield streams past from far ahead (-z) toward the
// camera. Distances are world units; the hero ship is about 4 units long.

export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  fog: [0.055, 0.023, 0.11],
  hudText: '#eaf6ff',
  hudDim: '#8fb8d8',
  scoreGold: '#ffd94a',
  coreCyan: '#4de8ff',
  danger: '#ff4d6d',
  hullTeal: [0.145, 0.475, 0.545],
  hullTealDark: [0.075, 0.30, 0.36],
  goldTrim: [0.79, 0.635, 0.15],
  cockpitGlow: [0.21, 0.88, 1.0],
  enemyHull: [0.20, 0.20, 0.27],
  enemyHullLight: [0.31, 0.31, 0.41],
};

export const CONFIG = {
  // The flight corridor the player can strafe around in.
  fieldX: 24,
  fieldY: 13.5,
  playerRadius: 1.45,
  playerSpeed: 30,
  fireCooldown: 0.13,
  bulletSpeed: 105,
  bulletLife: 1.9,
  maxLives: 3,
  invulnerableSeconds: 2.0,
  // Scoring: chained cores raise the multiplier, a hit resets it to x1.
  coreValue: 50,
  grazeValue: 25,
  grazeRadius: 4.4,
  chainWindowSeconds: 4.0,
  maxMultiplier: 8,
  coreSpawnSeconds: 2.2,
  maxFieldCores: 10,
  waveClearBonus: 250,
  coreMagnetRadius: 9,
  coreCollectRadius: 2.7,
  // The starfield's own drift toward the camera, before enemy motion.
  scrollSpeed: 26,
  spawnZ: -175,
  despawnZ: 14,
};

// Per-enemy-type stats. `name` is what the death banner prints, `accent` is
// the type's signature colour, reused by its mesh, bolts and explosions.
export const ENEMY_STATS = {
  drifter:   { hp: 1, speed: 9,  radius: 1.75, score: 50,   accent: '#ff8a5c', name: 'DRIFTER', deathName: 'A DRIFTER', verb: 'MAULED' },
  dart:      { hp: 1, speed: 16, radius: 1.25, score: 100,  accent: '#ff4d6d', name: 'DART', deathName: 'A DART', verb: 'SHREDDED' },
  weaver:    { hp: 2, speed: 12, radius: 1.6,  score: 100,  accent: '#c77dff', name: 'WEAVER', deathName: 'A WEAVER', verb: 'SLICED' },
  splitter:  { hp: 3, speed: 8,  radius: 2.15, score: 150,  accent: '#7dff5c', name: 'SPLITTER', deathName: 'A SPLITTER', verb: 'CRUSHED' },
  mini:      { hp: 1, speed: 19, radius: 0.95, score: 50,   accent: '#a8ff7d', name: 'MINI', deathName: 'A MINI', verb: 'NIPPED' },
  minelayer: { hp: 2, speed: 7,  radius: 1.7,  score: 150,  accent: '#ffb84d', name: 'MINE-LAYER', deathName: 'A MINE-LAYER', verb: 'GUNNED DOWN' },
  mine:      { hp: 1, speed: 4,  radius: 1.05, score: 25,   accent: '#ff5c48', name: 'MINE', deathName: 'A MINE', verb: 'BLOWN UP' },
  bulwark:   { hp: 60, speed: 5, radius: 15,   score: 1000, accent: '#ff4d6d', name: 'BULWARK', deathName: 'THE BULWARK', verb: 'CRUSHED' },
};

// How many of each enemy a wave throws at the player. Difficulty climbs
// through counts first, then new types, then speed (see createEnemy).
export function waveComposition(wave) {
  const comp = [];
  const add = (type, count) => { if (count > 0) comp.push({ type, count }); };
  add('drifter', 4 + wave * 2);
  add('dart', wave >= 2 ? 2 + wave : 0);
  add('weaver', wave >= 3 ? 1 + wave : 0);
  add('splitter', wave >= 3 ? Math.floor(wave / 2) : 0);
  add('minelayer', wave >= 4 ? Math.floor(wave / 2) : 0);
  return comp;
}

export function waveSpawnInterval(wave) {
  return Math.max(0.45, 1.5 - wave * 0.09);
}

export function isBossWave(wave) {
  return wave % 5 === 0;
}

// Small deterministic RNG (mulberry32): one stream drives all gameplay
// randomness, so staged screenshot scenes are reproducible from a seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// "#rrggbb" -> [r, g, b] in 0..1, for mesh colours and particle tints.
export function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

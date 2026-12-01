// NOVA SALVAGE — config.js
// The numbers that make the game: tuning, wave tables, enemy stats and the
// palette. Kept apart from the code that uses them so a balance pass touches
// one file only.

export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  bgDeep: '#04050e',
  bgMid: '#0a0f2c',
  nebulaA: '#1c2a6e',
  nebulaB: '#5b1b6b',
  nebulaC: '#0b4b5b',
  hudText: '#eaf6ff',
  hudDim: '#8fb8d8',
  scoreGold: '#ffd94a',
  coreCyan: '#4de8ff',
  danger: '#ff4d6d',
  player: '#7dffce',
  playerDark: '#1d7a55',
};

export const CONFIG = {
  playerRadius: 16,
  playerSpeed: 360,
  fireCooldown: 0.13,
  bulletSpeed: 780,
  bulletRadius: 5,
  bulletLife: 0.85,
  maxLives: 3,
  invulnerableSeconds: 2.0,
  coreValue: 50,
  grazeValue: 25,
  grazeRadius: 52,
  chainWindowSeconds: 4.0,
  maxMultiplier: 8,
  coreSpawnSeconds: 2.4,
  maxFieldCores: 10,
  waveClearBonus: 250,
  coreMagnetRadius: 110,
  coreCollectRadius: 26,
};

// Per-enemy-type stats. `name` is what the death banner prints.
export const ENEMY_STATS = {
  drifter:   { hp: 1, speed: 72,  radius: 18, score: 50,   color: '#ff8a5c', name: 'DRIFTER' },
  dart:      { hp: 1, speed: 150, radius: 13, score: 100,  color: '#ff4d6d', name: 'DART' },
  weaver:    { hp: 2, speed: 112, radius: 16, score: 100,  color: '#c77dff', name: 'WEAVER' },
  splitter:  { hp: 3, speed: 86,  radius: 22, score: 150,  color: '#7dff5c', name: 'SPLITTER' },
  mini:      { hp: 1, speed: 175, radius: 10, score: 50,   color: '#a8ff7d', name: 'MINI' },
  minelayer: { hp: 2, speed: 62,  radius: 17, score: 150,  color: '#ffb84d', name: 'MINE-LAYER' },
  bulwark:   { hp: 60, speed: 46, radius: 54, score: 1000, color: '#ff4d6d', name: 'BULWARK' },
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

// Small deterministic RNG (mulberry32) so staged screenshot scenes are
// reproducible from a seed.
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

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

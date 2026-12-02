// NEON RUSH — config.js
// The numbers that make the game: tuning, stage tables, rival stats and
// the palette. Kept apart from the code that uses them so a balance pass
// touches one file only. The world is a straight neon highway: the player
// car sits at z = 0 and the city streams past from far ahead (-z) toward
// the camera. Distances are world units; a car is about 4.5 units long.

export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  fog: [0.045, 0.03, 0.10],
  hudText: '#eaf2ff',
  hudDim: '#8fa8d8',
  scoreGold: '#ffd94a',
  coinGold: '#ffcf4d',
  danger: '#ff4d6d',
  neonMagenta: [0.85, 0.25, 0.95],
  neonCyan: [0.25, 0.75, 1.0],
  lampAmber: [1.0, 0.62, 0.25],
  playerRed: [0.66, 0.045, 0.06],
  playerRedDark: [0.40, 0.03, 0.045],
  glass: [0.03, 0.07, 0.11],
  tire: [0.015, 0.015, 0.02],
  rim: [0.55, 0.58, 0.66],
};

export const CONFIG = {
  // The road: four lanes on a wet city highway.
  roadHalfWidth: 7.4,
  // How far the player can steer off the road: up onto the sidewalk and
  // into the shopfronts, so a wall hit (and its fruit burst) is possible.
  driveLimit: 13.0,
  laneCenters: [-4.8, -1.6, 1.6, 4.8],
  playerHalfWidth: 1.0,
  playerHalfLength: 2.3,
  steerSpeed: 27,
  maxLives: 3,
  invulnerableSeconds: 2.0,
  // Speed: the cruise pace climbs per stage; W/S (or up/down) trims it.
  baseSpeed: 31,
  speedPerStage: 1.7,
  maxBaseSpeed: 47,
  boostMax: 10,
  brakeMax: -9,
  boostAccel: 14,
  // Scoring: coins and near misses feed the chain; the multiplier is the
  // chain itself, capped at x8, and a crash resets it to x1.
  coinValue: 50,
  nearMissValue: 100,
  overtakeValue: 25,
  chainWindowSeconds: 4.0,
  maxMultiplier: 8,
  stageClearPerStage: 250,
  duelWinBonus: 1500,
  // Spawning and stage shape.
  rivalsOnRoad: 5,
  rivalSpawnZ: -225,
  despawnZ: 15,
  stageLengthBase: 850,
  stageLengthPerStage: 120,
  duelLength: 680,
  truckSpeedFactor: 0.80,
  coinTrailGap: 4.6,
};

// The five rival cars. `name` is what the death banner prints, `paint` is
// the body colour the model is built in, `cruise` is the car's own speed
// before the stage's pace factor — always slower than the player's cruise,
// so every rival is a rolling obstacle to thread past.
export const RIVAL_TYPES = [
  { id: 'yellow', name: 'YELLOW VIPER', deathName: 'THE YELLOW VIPER', paint: [0.85, 0.62, 0.05], cruise: 19.5, style: 'super' },
  { id: 'blue', name: 'BLUE COMET', deathName: 'THE BLUE SEDAN', paint: [0.13, 0.25, 0.62], cruise: 17.5, style: 'sedan' },
  { id: 'green', name: 'GREEN MAMBA', deathName: 'THE GREEN MAMBA', paint: [0.08, 0.52, 0.16], cruise: 21.0, style: 'sport' },
  { id: 'white', name: 'WHITE GHOST', deathName: 'THE WHITE GHOST', paint: [0.82, 0.84, 0.88], cruise: 20.0, style: 'sport' },
  { id: 'black', name: 'BLACK PHANTOM', deathName: 'THE BLACK PHANTOM', paint: [0.05, 0.05, 0.075], cruise: 18.5, style: 'sedan' },
];

export function isBossStage(stage) {
  return stage % 5 === 0;
}

export function stageLength(stage) {
  return CONFIG.stageLengthBase + (stage - 1) * CONFIG.stageLengthPerStage;
}

export function stageBaseSpeed(stage) {
  return Math.min(CONFIG.maxBaseSpeed, CONFIG.baseSpeed + (stage - 1) * CONFIG.speedPerStage);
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

// "#rrggbb" -> [r, g, b] in 0..1, for particle tints and HUD accents.
export function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

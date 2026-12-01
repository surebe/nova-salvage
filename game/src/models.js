// NOVA SALVAGE — models.js
// Every ship in the game, built from boxes, tubes, cones and spheres with
// the MeshBuilder: no model files, no textures on the hulls — flat-shaded
// metal in the concept art's palette. Models face -z (nose first), up is
// +y. The hero is the SALV-07: teal hull, gold trim, a glowing cyan cockpit,
// twin rear engines and a little salvage claw on its right flank. Hostiles
// wear dark hulls with one hot accent colour each; the Bulwark is a small
// dreadnought of stacked hull blocks and red window light.

import { MeshBuilder, place } from './gl.js';
import { ENEMY_STATS, PALETTE, hexToRgb } from './config.js';

const TEAL = PALETTE.hullTeal;
const TEAL_DARK = PALETTE.hullTealDark;
const GOLD = PALETTE.goldTrim;
const STEEL = [0.16, 0.17, 0.21];
const COCKPIT = { colour: [0.03, 0.10, 0.13], emissive: [0.30, 1.05, 1.25] };
const ENGINE_GLOW = [1.9, 0.85, 0.18];
const BLACK = [0, 0, 0];

function accentOf(type) {
  return hexToRgb(ENEMY_STATS[type].accent);
}

function buildPlayer() {
  const b = new MeshBuilder();
  // Hull: a heavy rear block, a slimmer midsection, a wedged nose.
  b.box(place(0, 0, 0.75, 0, 0, 0, 1.9, 1.0, 2.3), TEAL);
  b.box(place(0, 0.10, -0.65, 0, 0, 0, 1.55, 0.82, 1.5), TEAL_DARK);
  b.wedge(place(0, -0.04, -1.95, 0, 0, 0, 1.30, 0.78, 1.6), TEAL);
  b.box(place(0, -0.30, -0.2, 0, 0, 0, 1.2, 0.35, 3.4), TEAL_DARK); // keel
  // Gold trim: spine stripe, flank stripes, wing tips.
  b.box(place(0, 0.53, 0.45, 0, 0, 0, 0.5, 0.10, 2.7), GOLD);
  b.box(place(0.99, 0.02, 0.55, 0, 0, 0, 0.09, 0.5, 2.0), GOLD);
  b.box(place(-0.99, 0.02, 0.55, 0, 0, 0, 0.09, 0.5, 2.0), GOLD);
  // The glowing cockpit canopy, set into the midsection.
  b.sphere(place(0, 0.48, -0.62, 0, 0, 0, 0.88, 0.52, 1.25), 10, 6, COCKPIT.colour, COCKPIT.emissive);
  b.box(place(0, 0.30, -1.28, 0, 0, 0, 0.6, 0.28, 0.5), TEAL_DARK);
  // Swept wings with gold tips.
  b.box(place(1.42, -0.06, 0.92, 0, 0.38, -0.16, 1.8, 0.14, 0.9), TEAL_DARK);
  b.box(place(-1.42, -0.06, 0.92, 0, -0.38, 0.16, 1.8, 0.14, 0.9), TEAL_DARK);
  b.box(place(2.18, 0.03, 1.18, 0, 0.38, -0.16, 0.4, 0.17, 0.85), GOLD);
  b.box(place(-2.18, 0.03, 1.18, 0, -0.38, 0.16, 0.4, 0.17, 0.85), GOLD);
  // Twin rear engines: dark nacelles, bright throats.
  for (const side of [1, -1]) {
    b.tube(place(side * 0.62, -0.02, 1.95, Math.PI / 2, 0, 0, 0.55, 0.55, 1.0), 10, 0.5, 0.42, STEEL, BLACK);
    b.tube(place(side * 0.62, -0.02, 2.42, Math.PI / 2, 0, 0, 0.36, 0.36, 0.10), 10, 0.5, 0.5, STEEL, ENGINE_GLOW);
  }
  // Tail fin and a whip antenna.
  b.box(place(0, 0.68, 1.25, 0, 0, 0, 0.10, 0.6, 0.85), TEAL_DARK);
  b.box(place(0, 1.0, 1.25, 0, 0, 0, 0.34, 0.10, 0.5), GOLD);
  b.tube(place(0.4, 0.85, 1.6, 0, 0, 0, 0.035, 0.035, 0.9), 5, 0.5, 0.5, STEEL, BLACK);
  // The salvage claw on the right flank: arm, knuckle, two prongs.
  b.box(place(1.22, -0.18, -1.05, 0, -0.5, 0, 0.75, 0.13, 0.13), STEEL);
  b.box(place(1.52, -0.18, -1.32, 0, 0, 0, 0.22, 0.2, 0.22), STEEL);
  b.cone(place(1.60, -0.10, -1.52, -Math.PI / 2.4, 0, 0, 0.09, 0.09, 0.42), 6, STEEL, BLACK);
  b.cone(place(1.44, -0.26, -1.52, -Math.PI / 1.9, 0, 0, 0.09, 0.09, 0.42), 6, STEEL, BLACK);
  // Panel accents on the rear deck.
  b.box(place(0.45, 0.53, 1.15, 0, 0, 0, 0.5, 0.06, 0.7), TEAL_DARK);
  b.box(place(-0.45, 0.53, 1.15, 0, 0, 0, 0.5, 0.06, 0.7), TEAL_DARK);
  return b;
}

function buildDrifter() {
  const b = new MeshBuilder();
  const accent = accentOf('drifter');
  const hull = PALETTE.enemyHullLight;
  b.box(place(0, 0, 0.3, 0, 0, 0, 1.5, 0.9, 2.6), hull);
  b.cone(place(0, 0, -1.55, -Math.PI / 2, 0, 0, 0.95, 0.95, 1.5), 8, hull, BLACK);
  b.cone(place(0, 0, -2.35, -Math.PI / 2, 0, 0, 0.3, 0.3, 0.5), 6, accent, accent);
  b.box(place(0, 0.48, -0.7, 0, 0, 0, 0.7, 0.10, 0.9), accent, accent); // lit canopy slit
  b.box(place(1.05, -0.1, 0.9, 0, 0.3, -0.2, 1.1, 0.12, 0.7), PALETTE.enemyHull);
  b.box(place(-1.05, -0.1, 0.9, 0, -0.3, 0.2, 1.1, 0.12, 0.7), PALETTE.enemyHull);
  b.tube(place(0, 0, 1.75, Math.PI / 2, 0, 0, 0.5, 0.5, 0.3), 8, 0.5, 0.5, STEEL, [1.6, 0.6, 0.15]);
  return b;
}

function buildDart() {
  const b = new MeshBuilder();
  const accent = accentOf('dart');
  b.cone(place(0, 0, -0.9, -Math.PI / 2, 0, 0, 0.62, 0.62, 3.2), 8, PALETTE.enemyHullLight, BLACK);
  b.tube(place(0, 0, 0.9, Math.PI / 2, 0, 0, 0.42, 0.5, 1.1), 8, 0.5, 0.42, PALETTE.enemyHull, BLACK);
  b.tube(place(0, 0, -0.15, Math.PI / 2, 0, 0, 0.66, 0.66, 0.16), 10, 0.5, 0.5, accent, accent); // hot ring
  for (const [rx, rz] of [[0, 0], [0, Math.PI / 2]]) {
    void rx;
    b.box(place(0, 0, 1.15, 0, 0, rz, 1.9, 0.09, 0.55), PALETTE.enemyHull);
  }
  b.box(place(0, 0.0, 1.15, 0, 0, Math.PI / 4, 1.5, 0.09, 0.5), PALETTE.enemyHull);
  b.tube(place(0, 0, 1.55, Math.PI / 2, 0, 0, 0.3, 0.3, 0.25), 8, 0.5, 0.5, STEEL, [1.7, 0.35, 0.4]);
  return b;
}

function buildWeaver() {
  const b = new MeshBuilder();
  const accent = accentOf('weaver');
  b.sphere(place(0, 0, 0, 0, 0, 0, 1.25, 1.25, 1.6), 10, 7, PALETTE.enemyHull, BLACK);
  b.sphere(place(0, 0, -0.5, 0, 0, 0, 0.55, 0.55, 0.55), 8, 6, accent, accent); // glowing eye
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    b.box(place(0, 0, 0.35, 0, 0, angle, 3.1, 0.22, 0.5), PALETTE.enemyHullLight);
    b.box(place(0, 0, 0.35, 0, 0, angle + Math.PI / 2, 3.1, 0.22, 0.5), PALETTE.enemyHullLight);
  }
  for (const [x, y] of [[1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]]) {
    b.box(place(x * 0.72, y * 0.72, 0.35, 0, 0, 0, 0.3, 0.3, 0.55), accent, accent);
  }
  b.tube(place(0, 0, 1.05, Math.PI / 2, 0, 0, 0.4, 0.4, 0.3), 8, 0.5, 0.5, STEEL, [1.2, 0.5, 1.8]);
  return b;
}

function buildSplitter() {
  const b = new MeshBuilder();
  const accent = accentOf('splitter');
  const hull = [0.10, 0.16, 0.10];
  b.octahedron(place(0, 0, 0, 0, 0, 0, 2.9, 2.4, 2.9), hull, BLACK);
  b.box(place(0, 0, -1.15, 0, 0, 0, 1.1, 0.5, 0.7), PALETTE.enemyHullLight);
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      b.cone(place(sx * 1.05, sy * 0.85, 0.6, sx * 0.7, 0, sy * 0.7, 0.28, 0.28, 0.9), 6, PALETTE.enemyHullLight, BLACK);
      b.box(place(sx * 0.95, sy * 0.4, -0.6, 0, 0, 0, 0.14, 0.5, 0.8), accent, accent); // lit seams
    }
  }
  b.tube(place(0, 0, 1.55, Math.PI / 2, 0, 0, 0.55, 0.55, 0.3), 8, 0.5, 0.5, STEEL, [0.7, 1.7, 0.4]);
  return b;
}

function buildMini() {
  const b = new MeshBuilder();
  const accent = accentOf('mini');
  b.cone(place(0, 0, -0.4, -Math.PI / 2, 0, 0, 0.5, 0.5, 2.0), 7, PALETTE.enemyHullLight, BLACK);
  b.box(place(0, 0, 0.55, 0, 0, 0, 1.25, 0.08, 0.4), PALETTE.enemyHull);
  b.tube(place(0, 0, 0.75, Math.PI / 2, 0, 0, 0.24, 0.24, 0.2), 7, 0.5, 0.5, STEEL, accent);
  return b;
}

function buildMinelayer() {
  const b = new MeshBuilder();
  const accent = accentOf('minelayer');
  b.box(place(0, 0, 0, 0, 0, 0, 2.7, 0.7, 2.1), PALETTE.enemyHull);
  b.sphere(place(0, 0.42, -0.2, 0, 0, 0, 1.1, 0.55, 1.1), 9, 6, PALETTE.enemyHullLight, BLACK);
  b.box(place(0, 0.1, -1.08, 0, 0, 0, 1.6, 0.3, 0.10), accent, accent); // amber brow light
  for (const side of [1, -1]) {
    b.tube(place(side * 0.75, -0.55, 0.35, 0, 0, 0, 0.34, 0.34, 0.8), 8, 0.5, 0.42, STEEL, BLACK); // mine chutes
    b.box(place(side * 1.45, 0, 0.5, 0, 0, 0, 0.35, 0.4, 1.4), PALETTE.enemyHullLight);
  }
  b.tube(place(0, 0, 1.2, Math.PI / 2, 0, 0, 0.45, 0.45, 0.3), 8, 0.5, 0.5, STEEL, [1.8, 1.0, 0.25]);
  return b;
}

function buildMine() {
  const b = new MeshBuilder();
  const accent = accentOf('mine');
  b.sphere(place(0, 0, 0, 0, 0, 0, 1.05, 1.05, 1.05), 8, 6, [0.09, 0.09, 0.11], BLACK);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    b.cone(place(x * 0.62, y * 0.62, z * 0.62, z !== 0 ? Math.PI / 2 * -z : 0, 0, x !== 0 ? -x * Math.PI / 2 : (y !== 0 ? 0 : 0), 0.16, 0.16, 0.55), 5, STEEL, BLACK);
  }
  b.sphere(place(0, 0, 0.0, 0, 0, 0, 0.42, 0.42, 0.42), 7, 5, accent, [1.9, 0.3, 0.2]);
  return b;
}

function buildBulwark() {
  const b = new MeshBuilder();
  const hull = [0.17, 0.17, 0.23];
  const hullLight = [0.27, 0.27, 0.36];
  const windowRed = [1.9, 0.22, 0.25];
  // Main hull: stacked blocks, prow wedge forward (-z), slab sides.
  b.box(place(0, 0, 2, 0, 0, 0, 20, 7, 30), hull);
  b.box(place(0, -4.6, 4, 0, 0, 0, 15, 2.8, 24), hullLight);
  b.wedge(place(0, -0.5, -17.5, 0, 0, 0, 16, 6, 11), hull);
  b.box(place(11.6, 0, -1, 0, 0, 0, 3.4, 5, 19), hullLight);
  b.box(place(-11.6, 0, -1, 0, 0, 0, 3.4, 5, 19), hullLight);
  b.box(place(0, 4.6, -6, 0, 0, 0, 17, 2.2, 16), hullLight);
  // Command tower and bridge, lit from within.
  b.box(place(0, 7.2, 7, 0, 0, 0, 7, 6.5, 9), hullLight);
  b.box(place(0, 11.2, 6, 0, 0, 0, 5.4, 2.6, 6.5), hull);
  b.box(place(0, 11.2, 2.6, 0, 0, 0, 5.5, 1.1, 0.3), windowRed, windowRed);
  b.tube(place(2.2, 13.6, 8, 0, 0, 0, 0.09, 0.09, 3.4), 5, 0.5, 0.5, STEEL, BLACK);
  b.tube(place(-2.6, 13.2, 9, 0, 0, 0, 0.09, 0.09, 2.6), 5, 0.5, 0.5, STEEL, BLACK);
  // Rows of red window light along both flanks and the prow.
  for (const side of [1, -1]) {
    for (let i = 0; i < 4; i += 1) {
      b.box(place(side * 10.06, 1.2 - (i % 2) * 1.8, -9 + i * 5.2, 0, 0, 0, 0.18, 0.5, 1.7), windowRed, windowRed);
    }
    b.box(place(side * 13.36, 0.8, -4, 0, 0, 0, 0.18, 0.6, 2.6), windowRed, windowRed);
  }
  // The prow face the player actually sees: a row of lit windows and a
  // long warning strip, sitting proud of the hull's front face (z = -13).
  for (let i = 0; i < 5; i += 1) {
    b.box(place(-7.2 + i * 3.6, 1.6, -13.12, 0, 0, 0, 1.8, 0.55, 0.24), windowRed, windowRed);
  }
  b.box(place(0, -1.8, -13.12, 0, 0, 0, 14, 0.35, 0.24), windowRed, windowRed);
  b.box(place(-4.5, 5.78, -6, 0, 0, 0, 6, 0.18, 0.8), windowRed, windowRed);
  b.box(place(4.5, 5.78, -6, 0, 0, 0, 6, 0.18, 0.8), windowRed, windowRed);
  // Four turrets: round bases, twin barrels aimed back at the player (+z).
  for (const [x, y, z] of [[6.5, 5.9, -8], [-6.5, 5.9, -8], [8.6, 3.4, 6], [-8.6, 3.4, 6]]) {
    b.tube(place(x, y, z, 0, 0, 0, 1.5, 1.5, 1.1), 10, 0.5, 0.42, hullLight, BLACK);
    b.box(place(x, y + 0.8, z, 0, 0, 0, 1.7, 0.8, 2.0), hull);
    b.tube(place(x - 0.4, y + 0.85, z + 1.7, Math.PI / 2, 0, 0, 0.16, 0.16, 2.2), 6, 0.5, 0.5, STEEL, BLACK);
    b.tube(place(x + 0.4, y + 0.85, z + 1.7, Math.PI / 2, 0, 0, 0.16, 0.16, 2.2), 6, 0.5, 0.5, STEEL, BLACK);
  }
  // Engine block at the stern, glowing slits.
  b.box(place(0, 0, 18.2, 0, 0, 0, 13, 5.4, 2.4), hullLight);
  for (let i = 0; i < 3; i += 1) {
    b.box(place(-4 + i * 4, 0, 19.45, 0, 0, 0, 2.2, 1.4, 0.2), [1.8, 0.5, 0.2], [1.8, 0.5, 0.2]);
  }
  return b;
}

function buildCrystal() {
  const b = new MeshBuilder();
  b.octahedron(place(0, 0, 0, 0, 0, 0, 0.95, 1.8, 0.95), [0.08, 0.42, 0.58], [0.22, 0.80, 1.05]);
  b.octahedron(place(0, 0, 0, 0, 0, 0, 0.45, 0.95, 0.45), [0.35, 0.85, 1.0], [0.55, 1.15, 1.35]);
  return b;
}

function buildBolt(colour, emissive) {
  const b = new MeshBuilder();
  b.sphere(place(0, 0, 0, 0, 0, 0, 0.34, 0.34, 2.3), 7, 5, colour, emissive);
  return b;
}

function buildChunk() {
  const b = new MeshBuilder();
  b.box(place(0, 0, 0, 0, 0, 0, 1, 1, 1), [0.10, 0.10, 0.13], BLACK);
  b.box(place(0.2, 0.2, 0, 0, 0, 0.6, 0.55, 0.55, 0.55), [0.16, 0.15, 0.13], [0.5, 0.18, 0.03]);
  return b;
}

// Build every model once and upload it; entities then share the buffers.
export function buildModels(gl) {
  const make = (builder) => builder.build(gl);
  return {
    player: make(buildPlayer()),
    drifter: make(buildDrifter()),
    dart: make(buildDart()),
    weaver: make(buildWeaver()),
    splitter: make(buildSplitter()),
    mini: make(buildMini()),
    minelayer: make(buildMinelayer()),
    mine: make(buildMine()),
    bulwark: make(buildBulwark()),
    crystal: make(buildCrystal()),
    boltPlayer: make(buildBolt([1.0, 0.8, 0.2], [2.2, 1.6, 0.35])),
    boltEnemy: make(buildBolt([1.0, 0.38, 0.12], [2.2, 0.8, 0.25])),
    chunk: make(buildChunk()),
  };
}

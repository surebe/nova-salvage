// NEON RUSH — models.js
// Every vehicle in the game, built with the MeshBuilder: car bodies are
// lofted through cross-sections (see gl.js) so they taper and swell like
// real cars instead of reading as boxes, then dressed with glass cabins,
// wings, light bars, wheels and trim. Models face -z (nose first), up is
// +y, the ground is y = 0. The hero is a glossy red supercar with a big
// rear wing and a full-width tail light; the five rivals wear the concept
// art's colours; the BIG RIG is a cab and a long box trailer.

import { MeshBuilder, place } from './gl.js';
import { PALETTE, RIVAL_TYPES } from './config.js';

const GLASS = { colour: PALETTE.glass, emissive: [0.06, 0.12, 0.20] };
const TAIL_RED = { colour: [0.25, 0.01, 0.02], emissive: [2.3, 0.16, 0.22] };
const HEADLIGHT = { colour: [0.7, 0.8, 0.9], emissive: [1.7, 1.9, 2.1] };
const DARK_TRIM = [0.03, 0.03, 0.045];
const BLACK = [0, 0, 0];

// One wheel: a dark tyre, a lighter rim disc proud of its outer face and
// a small hub. The tube's axis runs along z, so a quarter turn about y
// lays it along x.
function wheel(b, x, y, z, radius, width) {
  b.tube(place(x, y, z, 0, Math.PI / 2, 0, radius * 2, radius * 2, width), 12, 0.5, 0.5, PALETTE.tire, BLACK);
  const outer = x + Math.sign(x) * width * 0.30;
  b.tube(place(outer, y, z, 0, Math.PI / 2, 0, radius * 1.16, radius * 1.16, width * 0.42), 10, 0.5, 0.5, PALETTE.rim, BLACK);
  b.tube(place(outer, y, z, 0, Math.PI / 2, 0, radius * 0.5, radius * 0.5, width * 0.5), 8, 0.5, 0.5, DARK_TRIM, BLACK);
}

function wheels(b, halfTrack, radius, width, frontZ, rearZ) {
  for (const sx of [1, -1]) {
    wheel(b, sx * halfTrack, radius, frontZ, radius, width);
    wheel(b, sx * halfTrack, radius, rearZ, radius, width);
  }
}

// The shared car build: a lofted body and glass cabin from the style's
// cross-sections, then the dressing every car carries. `style` changes
// the silhouette: super is low and wide with a tall wing, sedan is tall
// and long with separate tail lamps, sport sits between.
function buildCar(paint, style) {
  const b = new MeshBuilder();
  const dark = [paint[0] * 0.55, paint[1] * 0.55, paint[2] * 0.55];
  const S = {
    super: {
      body: [
        { z: -2.35, w: 0.76, yb: 0.32, yt: 0.48 }, { z: -1.85, w: 0.94, yb: 0.26, yt: 0.58 },
        { z: -1.00, w: 1.03, yb: 0.24, yt: 0.70 }, { z: -0.10, w: 1.05, yb: 0.24, yt: 0.76 },
        { z: 0.90, w: 1.05, yb: 0.25, yt: 0.80 }, { z: 1.70, w: 1.02, yb: 0.28, yt: 0.84 },
        { z: 2.35, w: 0.97, yb: 0.34, yt: 0.80 },
      ],
      cabin: [
        { z: -0.80, w: 0.66, yb: 0.68, yt: 0.98 }, { z: -0.05, w: 0.70, yb: 0.72, yt: 1.14 },
        { z: 0.70, w: 0.66, yb: 0.74, yt: 1.12 }, { z: 1.30, w: 0.56, yb: 0.76, yt: 0.94 },
      ],
      wheelR: 0.35, track: 0.90, frontZ: -1.48, rearZ: 1.52, wing: 1.06, wingW: 1.86,
    },
    sport: {
      body: [
        { z: -2.30, w: 0.74, yb: 0.34, yt: 0.50 }, { z: -1.80, w: 0.90, yb: 0.28, yt: 0.62 },
        { z: -1.00, w: 0.99, yb: 0.26, yt: 0.74 }, { z: -0.10, w: 1.01, yb: 0.26, yt: 0.80 },
        { z: 0.90, w: 1.01, yb: 0.27, yt: 0.84 }, { z: 1.70, w: 0.99, yb: 0.30, yt: 0.88 },
        { z: 2.30, w: 0.95, yb: 0.36, yt: 0.84 },
      ],
      cabin: [
        { z: -0.85, w: 0.70, yb: 0.72, yt: 1.06 }, { z: -0.10, w: 0.74, yb: 0.76, yt: 1.24 },
        { z: 0.75, w: 0.70, yb: 0.78, yt: 1.22 }, { z: 1.35, w: 0.60, yb: 0.80, yt: 1.02 },
      ],
      wheelR: 0.36, track: 0.88, frontZ: -1.45, rearZ: 1.50, wing: 0, wingW: 0,
    },
    sedan: {
      body: [
        { z: -2.45, w: 0.82, yb: 0.36, yt: 0.62 }, { z: -1.90, w: 0.94, yb: 0.30, yt: 0.74 },
        { z: -1.00, w: 0.99, yb: 0.28, yt: 0.82 }, { z: 0.00, w: 1.00, yb: 0.28, yt: 0.86 },
        { z: 1.10, w: 1.00, yb: 0.29, yt: 0.88 }, { z: 1.90, w: 0.98, yb: 0.32, yt: 0.90 },
        { z: 2.45, w: 0.96, yb: 0.38, yt: 0.88 },
      ],
      cabin: [
        { z: -1.05, w: 0.74, yb: 0.78, yt: 1.18 }, { z: -0.20, w: 0.78, yb: 0.82, yt: 1.38 },
        { z: 0.80, w: 0.76, yb: 0.84, yt: 1.36 }, { z: 1.55, w: 0.66, yb: 0.85, yt: 1.12 },
      ],
      wheelR: 0.37, track: 0.87, frontZ: -1.55, rearZ: 1.60, wing: 0, wingW: 0,
    },
  }[style];

  // Body and cabin lofts, plus a painted roof spine over the glass.
  b.loft(place(0, 0, 0), S.body, paint);
  b.loft(place(0, 0, 0), S.cabin, GLASS.colour, GLASS.emissive);
  const roofTop = S.cabin[1].yt;
  b.box(place(0, roofTop + 0.012, 0.32, 0, 0, 0, 0.44, 0.03, 1.55), dark);
  // Lower dressing: front splitter, side skirts, rear diffuser.
  const nose = S.body[0];
  const tail = S.body[S.body.length - 1];
  b.box(place(0, 0.30, nose.z + 0.18, 0, 0, 0, nose.w * 1.9, 0.10, 0.42), DARK_TRIM);
  for (const sx of [1, -1]) b.box(place(sx * 0.99, 0.30, 0.1, 0, 0, 0, 0.07, 0.16, 3.1), DARK_TRIM);
  b.box(place(0, 0.36, tail.z - 0.16, 0, 0, 0, tail.w * 1.86, 0.30, 0.36), DARK_TRIM);
  // Exhausts: two dark pipes in the diffuser.
  for (const sx of [1, -1]) {
    b.tube(place(sx * 0.42, 0.34, tail.z + 0.05, 0, 0, 0, 0.11, 0.11, 0.22), 8, 0.5, 0.5, [0.30, 0.30, 0.34], BLACK);
  }
  // Lights: a full-width tail bar (separate lamps on the sedan), and two
  // headlight blocks set into the nose.
  if (style === 'sedan') {
    for (const sx of [1, -1]) {
      b.box(place(sx * 0.58, 0.74, tail.z + 0.015, 0, 0, 0, 0.62, 0.11, 0.05), TAIL_RED.colour, TAIL_RED.emissive);
    }
  } else {
    b.box(place(0, 0.72, tail.z + 0.015, 0, 0, 0, tail.w * 1.78, 0.10, 0.05), TAIL_RED.colour, TAIL_RED.emissive);
  }
  for (const sx of [1, -1]) {
    b.box(place(sx * 0.52, 0.52, nose.z + 0.06, 0.10, 0, 0, 0.52, 0.09, 0.10), HEADLIGHT.colour, HEADLIGHT.emissive);
    // Mirrors on thin stalks at the cabin's front corners.
    b.box(place(sx * (S.cabin[0].w + 0.10), 1.02, -0.78, 0, 0, 0, 0.20, 0.05, 0.05), dark);
    b.box(place(sx * (S.cabin[0].w + 0.20), 1.04, -0.78, 0, 0, 0, 0.07, 0.13, 0.16), dark);
  }
  // The rear wing: two pylons and a dark blade (super and the hero).
  if (S.wing > 0) {
    for (const sx of [1, -1]) b.box(place(sx * 0.52, S.wing - 0.14, tail.z - 0.28, 0, 0, 0, 0.07, 0.30, 0.16), DARK_TRIM);
    b.box(place(0, S.wing, tail.z - 0.28, 0.06, 0, 0, S.wingW, 0.05, 0.42), DARK_TRIM);
    for (const sx of [1, -1]) b.box(place(sx * (S.wingW / 2 - 0.02), S.wing + 0.05, tail.z - 0.28, 0, 0, 0, 0.04, 0.16, 0.40), dark);
  }
  wheels(b, S.track, S.wheelR, 0.30, S.frontZ, S.rearZ);
  return b;
}

function buildPlayer() {
  const b = buildCar(PALETTE.playerRed, 'sport');
  // The hero's own marks: a tall GT wing and a black deck stripe.
  const tailZ = 2.30;
  for (const sx of [1, -1]) b.box(place(sx * 0.52, 1.02, tailZ - 0.30, 0, 0, 0, 0.08, 0.36, 0.18), DARK_TRIM);
  b.box(place(0, 1.22, tailZ - 0.30, 0.05, 0, 0, 1.98, 0.055, 0.46), DARK_TRIM);
  b.box(place(0, 0.885, 1.95, 0, 0, 0, 0.52, 0.02, 0.62), PALETTE.playerRedDark);
  return b;
}

// The BIG RIG: a cab, a long box trailer on a dark chassis, six wheels,
// lit markers and ribbed rear doors — the face the player stares at for
// the whole duel is the trailer's rear, so it gets the detail.
function buildTruck() {
  const b = new MeshBuilder();
  const trailerPaint = [0.50, 0.52, 0.58];
  const trailerShade = [0.34, 0.36, 0.42];
  const cabPaint = [0.11, 0.14, 0.20];
  // Trailer box and its rear doors (the +z face).
  b.box(place(0, 2.02, -2.1, 0, 0, 0, 2.62, 3.05, 7.4), trailerPaint);
  for (const sx of [1, -1]) {
    b.box(place(sx * 0.64, 2.02, 1.66, 0, 0, 0, 1.24, 2.9, 0.08), trailerShade);
  }
  for (let i = 0; i < 4; i += 1) {
    b.box(place(0, 0.95 + i * 0.72, 1.71, 0, 0, 0, 2.5, 0.07, 0.05), trailerPaint);
  }
  // Roof edge markers and low tail lights on the rear face.
  for (const mx of [-1.1, 0, 1.1]) {
    b.box(place(mx, 3.62, 1.68, 0, 0, 0, 0.22, 0.09, 0.06), TAIL_RED.colour, [1.9, 0.2, 0.2]);
  }
  for (const sx of [1, -1]) {
    b.box(place(sx * 1.08, 0.62, 1.70, 0, 0, 0, 0.34, 0.16, 0.06), TAIL_RED.colour, TAIL_RED.emissive);
    b.box(place(sx * 0.62, 0.62, 1.70, 0, 0, 0, 0.20, 0.12, 0.06), [0.3, 0.18, 0.02], [1.6, 0.9, 0.15]);
    // Mudflaps behind the rear wheels.
    b.box(place(sx * 1.02, 0.42, 1.30, 0, 0, 0, 0.5, 0.62, 0.06), DARK_TRIM);
  }
  // Chassis and side gear.
  b.box(place(0, 0.62, -2.4, 0, 0, 0, 1.7, 0.35, 8.6), DARK_TRIM);
  for (const sx of [1, -1]) {
    b.tube(place(sx * 1.05, 0.78, -4.6, 0, 0, 0, 0.42, 0.42, 1.5), 10, 0.5, 0.5, PALETTE.rim, BLACK);
    b.box(place(sx * 1.34, 1.15, -0.6, 0, 0, 0, 0.05, 0.5, 5.6), trailerShade);
  }
  // The cab: block, sloped glass, grille, stack and mirrors.
  b.box(place(0, 1.42, -7.15, 0, 0, 0, 2.42, 2.05, 2.1), cabPaint);
  b.wedge(place(0, 1.98, -8.28, 0, 0, 0, 2.2, 0.95, 0.75), GLASS.colour, GLASS.emissive);
  b.box(place(0, 0.78, -8.24, 0, 0, 0, 1.9, 0.62, 0.08), DARK_TRIM);
  for (const sx of [1, -1]) {
    b.box(place(sx * 0.82, 1.06, -8.26, 0, 0, 0, 0.44, 0.13, 0.06), HEADLIGHT.colour, HEADLIGHT.emissive);
    b.tube(place(sx * 1.28, 2.6, -6.35, Math.PI / 2, 0, 0, 0.13, 0.13, 2.1), 8, 0.5, 0.5, PALETTE.rim, BLACK);
    b.box(place(sx * 1.32, 2.15, -7.9, 0, 0, 0, 0.06, 0.2, 0.3), cabPaint);
  }
  b.box(place(0, 2.52, -7.15, 0, 0, 0, 2.3, 0.14, 1.9), DARK_TRIM);
  // Six wheels: steer pair at the cab, two pairs under the trailer rear.
  for (const sx of [1, -1]) {
    wheel(b, sx * 1.02, 0.52, -7.7, 0.52, 0.4);
    wheel(b, sx * 1.02, 0.52, 0.15, 0.52, 0.4);
    wheel(b, sx * 1.02, 0.52, 1.05, 0.52, 0.4);
  }
  return b;
}

// A dropped cargo crate: wood body, darker frame edges, a hazard stripe.
function buildCrate() {
  const b = new MeshBuilder();
  const wood = [0.40, 0.28, 0.14];
  const frame = [0.26, 0.17, 0.08];
  b.box(place(0, 0.62, 0, 0, 0, 0, 1.24, 1.24, 1.24), wood);
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      b.box(place(sx * 0.60, 0.62, sz * 0.60, 0, 0, 0, 0.10, 1.28, 0.10), frame);
    }
    b.box(place(sx * 0.635, 0.62, 0, 0, 0, 0, 0.04, 0.16, 1.24), [0.45, 0.22, 0.03], [0.85, 0.38, 0.05]);
  }
  b.box(place(0, 1.26, 0, 0, 0, 0, 1.28, 0.06, 1.28), frame);
  return b;
}

// A gold coin: a thick disc with a brighter core, spun around y in play.
function buildCoin() {
  const b = new MeshBuilder();
  b.tube(place(0, 0, 0, 0, 0, 0, 0.85, 0.85, 0.16), 18, 0.5, 0.5, [0.80, 0.55, 0.08], [0.55, 0.34, 0.03]);
  b.tube(place(0, 0, 0, 0, 0, 0, 0.52, 0.52, 0.20), 14, 0.5, 0.5, [0.95, 0.70, 0.14], [1.15, 0.78, 0.14]);
  return b;
}

// A chunk of wreckage for crashes: dark bent metal with an ember heart.
function buildChunk() {
  const b = new MeshBuilder();
  b.box(place(0, 0, 0, 0, 0, 0, 1, 1, 1), [0.07, 0.07, 0.09], BLACK);
  b.box(place(0.2, 0.2, 0, 0, 0, 0.6, 0.55, 0.55, 0.55), [0.13, 0.11, 0.09], [0.5, 0.18, 0.03]);
  return b;
}

// Build every model once and upload it; entities then share the buffers.
export function buildModels(gl) {
  const make = (builder) => builder.build(gl);
  const models = {
    player: make(buildPlayer()),
    truck: make(buildTruck()),
    crate: make(buildCrate()),
    coin: make(buildCoin()),
    chunk: make(buildChunk()),
  };
  for (const rival of RIVAL_TYPES) {
    models[`rival-${rival.id}`] = make(buildCar(rival.paint, rival.style));
  }
  return models;
}

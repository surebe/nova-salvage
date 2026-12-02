// NEON RUSH — render.js
// The 3D renderer: raw WebGL, no engine. One lit-mesh shader (warm key
// light, cool neon fill, a specular streak for glossy paint, the player's
// headlight pool and a point flash so crashes light the cars around
// them) draws every vehicle; painted textures carry the city — two neon
// facades on recycled building fronts, a skyline backdrop, and a wet
// asphalt texture under geometry lane dashes and neon edge strips.
// Additive glow billboards fake the lamps and light bars; flat decals
// stretch their reflections down the wet road; two point clouds carry
// the rain and the spray. The HUD lives in hud.js on a 2D canvas above.

import {
  MeshBuilder, createProgram, loadTexture, loadTextureRepeat, makeGlowTexture,
  mat4Compose, mat4Identity, mat4LookAt, mat4Multiply, mat4Perspective,
  mat3Normal, place, transformPoint,
} from './gl.js';
import { buildModels } from './models.js';
import { CONFIG, PALETTE, RIVAL_TYPES, VIEW, clamp, lerp, mulberry32 } from './config.js';
import { Hud } from './hud.js';

const MESH_VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec3 aEmissive;
uniform mat4 uMvp;
uniform mat4 uModel;
uniform mat3 uNormalMat;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vEmissive;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNormal = uNormalMat * aNormal;
  vColor = aColor;
  vEmissive = aEmissive;
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

const MESH_FS = `
precision mediump float;
uniform vec3 uCamPos;
uniform vec3 uFlashPos;
uniform float uFlashStrength;
uniform vec3 uLampPos;
uniform float uLampStrength;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uHitMix;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vEmissive;
void main() {
  vec3 n = normalize(vNormal);
  vec3 viewDir = normalize(uCamPos - vWorld);
  vec3 keyDir = normalize(vec3(-0.45, 0.75, 0.35));
  vec3 fillDir = normalize(vec3(0.55, -0.25, -0.65));
  vec3 light = vec3(0.26, 0.27, 0.46) * 1.10;
  light += vec3(1.0, 0.62, 0.34) * (max(dot(n, keyDir), 0.0) * 1.02);
  light += vec3(0.36, 0.52, 0.95) * (max(dot(n, fillDir), 0.0) * 0.60);
  vec3 toFlash = uFlashPos - vWorld;
  float flashDist = length(toFlash);
  float flashAtt = uFlashStrength / (1.0 + flashDist * flashDist * 0.004);
  light += vec3(1.0, 0.52, 0.18) * (flashAtt * max(dot(n, normalize(toFlash + vec3(0.001))), 0.0));
  vec3 toLamp = uLampPos - vWorld;
  float lampDist = length(toLamp);
  float lampAtt = uLampStrength / (1.0 + lampDist * lampDist * 0.010);
  light += vec3(0.75, 0.85, 1.0) * (lampAtt * max(dot(n, normalize(toLamp + vec3(0.001))), 0.0));
  vec3 col = vColor * light + vEmissive;
  vec3 halfDir = normalize(keyDir + viewDir);
  float spec = pow(max(dot(n, halfDir), 0.0), 42.0) * max(dot(n, keyDir), 0.0);
  col += vec3(1.0, 0.82, 0.62) * (spec * 0.85);
  float rim = pow(1.0 - abs(dot(n, viewDir)), 3.0);
  col += uRimColor * (rim * uRimStrength);
  col = mix(col, vec3(1.25), uHitMix * 0.65);
  float fog = smoothstep(uFogNear, uFogFar, length(uCamPos - vWorld));
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}`;

const TEX_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
uniform mat4 uMvp;
uniform vec2 uUvShift;
uniform vec2 uUvScale;
varying vec2 vUv;
void main() {
  vUv = aUv * uUvScale + uUvShift;
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

const TEX_FS = `
precision mediump float;
uniform sampler2D uTex;
uniform vec4 uTint;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(uTex, vUv) * uTint;
}`;

const POINT_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
uniform mat4 uView;
uniform mat4 uProj;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = uView * vec4(aPos, 1.0);
  gl_PointSize = clamp(aSize * (200.0 / max(1.0, -mv.z)), 1.0, 34.0);
  vColor = aColor;
  vAlpha = aAlpha;
  gl_Position = uProj * mv;
}`;

const POINT_FS = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  float alpha = vAlpha * smoothstep(0.5, 0.06, d);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vColor, alpha);
}`;

const GLOW_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute vec4 aColor;
uniform mat4 uVp;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vUv = aUv;
  vColor = aColor;
  gl_Position = uVp * vec4(aPos, 1.0);
}`;

const GLOW_FS = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  gl_FragColor = texture2D(uTex, vUv) * vColor;
}`;

// The car shader: the vehicles are painted sprites (one rear-view
// painting per car, cut out) standing on the road as billboards, so this
// program only has to sample the painting, cut its transparent surround
// with a hard alpha edge (no blending, so depth stays exact) and fold
// the scene's fog over it exactly like the mesh shader does.
const SPRITE_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
uniform mat4 uVp;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = aUv;
  vWorld = aPos;
  gl_Position = uVp * vec4(aPos, 1.0);
}`;

const SPRITE_FS = `
precision mediump float;
uniform sampler2D uTex;
uniform vec4 uTint;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec4 tex = texture2D(uTex, vUv);
  if (tex.a < 0.45) discard;
  vec3 col = tex.rgb * uTint.rgb;
  float fog = smoothstep(uFogNear, uFogFar, length(uCamPos - vWorld));
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}`;

// Billboard size per car: world width, and height as a fraction of that
// width taken from each painting's own aspect (tall sedans, a taller
// rig), so every sprite keeps the proportions it was painted with.
const SPRITE_DIMS = {
  player: { w: 2.35, a: 352 / 512 },
  truck: { w: 2.95, a: 1033 / 640 },
  'rival-yellow': { w: 2.3, a: 344 / 512 },
  'rival-blue': { w: 2.25, a: 402 / 512 },
  'rival-green': { w: 2.3, a: 352 / 512 },
  'rival-white': { w: 2.3, a: 345 / 512 },
  'rival-black': { w: 2.25, a: 419 / 512 },
};

// Deterministic 0..1 hash from an integer seed (rain placement).
function hash1(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

// The festoon parabola: strings anchored at y 9.4 on the building
// lines, sagging to 7.6 at mid-street. Shared by the wire mesh in
// drawFurniture and the bulb glows in collectGlows.
function festoonY(t) {
  return 9.4 - 1.8 * (1 - Math.pow(2 * t - 1, 2));
}

const MAX_PARTICLES = 2600;
const MAX_GLOWS = 460;
const RAIN_DROPS = 650;
// Shared with main.js, which replays the same building math to collide
// the player with the shopfronts.
export const CITY_SPAN = 276;

function quadBufferData() {
  return new Float32Array([
    -0.5, -0.5, 0, 0, 0, 0.5, -0.5, 0, 1, 0, 0.5, 0.5, 0, 1, 1,
    -0.5, -0.5, 0, 0, 0, 0.5, 0.5, 0, 1, 1, -0.5, 0.5, 0, 0, 1,
  ]);
}

// The road surface in camera space: one long quad whose texture scrolls
// with the game's distance (uv v runs along -z, shifted per frame).
function buildRoadData() {
  const data = [];
  const x0 = -9.2;
  const x1 = 9.2;
  const zNear = 20;
  const zFar = -252;
  const vNear = 0;
  const vFar = (zNear - zFar) / 26;
  const push = (x, z, u, v) => data.push(x, 0, z, u, v);
  push(x0, zNear, 0, vNear); push(x1, zNear, 1, vNear); push(x1, zFar, 1, vFar);
  push(x0, zNear, 0, vNear); push(x1, zFar, 1, vFar); push(x0, zFar, 0, vFar);
  return new Float32Array(data);
}

export class Renderer {
  constructor(canvas, hudCanvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    this.gl = gl;
    this.ok = Boolean(gl);
    this.hud = new Hud(hudCanvas);
    this.time = 0;
    if (!this.ok) return;

    this.meshProgram = createProgram(gl, MESH_VS, MESH_FS);
    this.texProgram = createProgram(gl, TEX_VS, TEX_FS);
    this.pointProgram = createProgram(gl, POINT_VS, POINT_FS);
    this.glowProgram = createProgram(gl, GLOW_VS, GLOW_FS);
    this.spriteProgram = createProgram(gl, SPRITE_VS, SPRITE_FS);
    this.models = buildModels(gl);
    // Every photo texture reports back as it lands; shot mode waits for
    // the whole set so a staged frame never catches a placeholder.
    this.pendingTextures = 0;
    const onTex = () => { this.pendingTextures -= 1; };
    this.pendingTextures += 6;
    this.facadeTextures = [
      loadTexture(gl, './tex/facade-a.jpg', onTex),
      loadTexture(gl, './tex/facade-b.jpg', onTex),
    ];
    this.shopsTexture = loadTexture(gl, './tex/shops.jpg', onTex);
    this.adTexture = loadTexture(gl, './tex/ad.jpg', onTex);
    this.skylineTexture = loadTexture(gl, './tex/skyline.jpg', onTex);
    this.roadTexture = loadTextureRepeat(gl, './tex/road.jpg', onTex);
    this.glowTexture = makeGlowTexture(gl);
    this.pendingTextures += 3 + RIVAL_TYPES.length;
    this.spriteTextures = {
      player: loadTexture(gl, './sprites/hero.webp', onTex),
      truck: loadTexture(gl, './sprites/truck.webp', onTex),
      coin: loadTexture(gl, './sprites/coin.webp', onTex),
    };
    for (const rival of RIVAL_TYPES) {
      this.spriteTextures[`rival-${rival.id}`] = loadTexture(gl, `./sprites/${rival.id}.webp`, onTex);
    }
    this.spriteBuffer = gl.createBuffer();

    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, quadBufferData(), gl.STATIC_DRAW);
    this.roadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.roadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, buildRoadData(), gl.STATIC_DRAW);
    this.furnitureBuffer = gl.createBuffer();
    this.furniture = new MeshBuilder();

    // Buildings: two seeded rows flanking the road, recycled by wrapping
    // their z through the city span as the distance scrolls.
    const rng = mulberry32(1977);
    this.buildings = [];
    const adTints = [[1.3, 1.3, 1.3], [1.35, 0.95, 1.15], [0.95, 1.2, 1.35]];
    for (const side of [-1, 1]) {
      let z = 26;
      while (z > -CITY_SPAN + 26) {
        const depth = 13 + rng() * 8;
        const height = 17 + rng() * 36;
        z -= depth / 2;
        // The slot after this building is narrow (1.2–2.6) and always
        // filled by an ad pillar, so the street front never shows an
        // empty dark gap.
        const gapAfter = 1.2 + rng() * 1.4;
        this.buildings.push({
          side,
          zBase: z + CITY_SPAN / 2,
          depth,
          height,
          front: 13.5 + rng() * 2.0,
          tex: rng() < 0.55 ? 0 : 1,
          shop: Math.floor(rng() * 3),
          tint: 0.62 + rng() * 0.45,
          gapAfter,
          adTint: adTints[Math.floor(rng() * 3)],
        });
        z -= depth / 2 + gapAfter;
      }
    }

    // Rain: drops in a box around the camera, recycled as they fall.
    this.rain = [];
    for (let i = 0; i < RAIN_DROPS; i += 1) {
      this.rain.push({
        x: (rng() * 2 - 1) * 34,
        y: rng() * 42,
        z: 16 - rng() * 140,
        speed: 46 + rng() * 22,
      });
    }

    this.particleBuffer = gl.createBuffer();
    this.particleData = new Float32Array(MAX_PARTICLES * 8);
    this.glowBuffer = gl.createBuffer();
    this.glowData = new Float32Array(MAX_GLOWS * 6 * 9);
    this.decalData = new Float32Array(MAX_GLOWS * 6 * 9);

    this.projection = mat4Perspective((62 * Math.PI) / 180, VIEW.width / VIEW.height, 0.1, 700);
    this.view = mat4Identity();
    this.viewProj = mat4Identity();
    this.camPos = [0, 4, 10];
    this.camTarget = [0, 1, -16];
    this.lampPositions = [];
  }

  // World -> HUD pixel coordinates (for floating score text).
  project(x, y, z) {
    const p = transformPoint(this.viewProj, x, y, z);
    return {
      x: (p[0] * 0.5 + 0.5) * VIEW.width,
      y: (0.5 - p[1] * 0.5) * VIEW.height,
      visible: p[2] < 1 && p[2] > -1,
    };
  }

  render(game, dt) {
    this.hud.draw(game, this);
    if (!this.ok) return;
    const gl = this.gl;
    this.time += dt;
    const player = game.player;
    const speedNorm = clamp(game.speed / 52, 0, 1);

    // ---- camera: a chase view behind the car, FOV widening with speed --
    const shake = game.shake || 0;
    const shakeX = shake > 0 ? Math.sin(this.time * 71) * shake * 0.35 : 0;
    const shakeY = shake > 0 ? Math.cos(this.time * 83) * shake * 0.28 : 0;
    const camX = player.x * 0.60 + shakeX;
    const camY = 2.3 + shakeY;
    const camZ = 5.4;
    this.camPos = [camX, camY, camZ];
    this.camTarget = [player.x * 0.88, 1.0, -15];
    const roll = clamp(-player.steer * 0.05, -0.06, 0.06);
    const up = [Math.sin(roll), Math.cos(roll), 0];
    this.view = mat4LookAt(this.camPos, this.camTarget, up);
    const fov = (62 + speedNorm * 8) * Math.PI / 180;
    this.projection = mat4Perspective(fov, VIEW.width / VIEW.height, 0.1, 700);
    this.viewProj = mat4Multiply(this.projection, this.view);

    gl.viewport(0, 0, VIEW.width, VIEW.height);
    gl.clearColor(PALETTE.fog[0], PALETTE.fog[1], PALETTE.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    this.drawBackdrop(game);
    this.drawRoad(game);
    this.drawBuildings(game);
    this.drawFurniture(game);
    this.drawMeshes(game);
    this.drawCars(game);
    this.drawCoins(game);
    this.drawDecals(game);
    this.drawGlows(game);
    this.drawParticles(game, dt);
  }

  texUniforms() {
    const gl = this.gl;
    const program = this.texProgram;
    return {
      aPos: gl.getAttribLocation(program, 'aPos'),
      aUv: gl.getAttribLocation(program, 'aUv'),
      uMvp: gl.getUniformLocation(program, 'uMvp'),
      uUvShift: gl.getUniformLocation(program, 'uUvShift'),
      uUvScale: gl.getUniformLocation(program, 'uUvScale'),
      uTex: gl.getUniformLocation(program, 'uTex'),
      uTint: gl.getUniformLocation(program, 'uTint'),
    };
  }

  bindTexAttribs(u, buffer, strideBytes) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(u.aPos);
    gl.enableVertexAttribArray(u.aUv);
    gl.vertexAttribPointer(u.aPos, 3, gl.FLOAT, false, strideBytes, 0);
    gl.vertexAttribPointer(u.aUv, 2, gl.FLOAT, false, strideBytes, 12);
  }

  // The skyline backdrop: a wide painted plane far ahead, drifting a
  // little with the camera for parallax, over a deep gradient sky quad.
  drawBackdrop(game) {
    const gl = this.gl;
    const u = this.texUniforms();
    gl.useProgram(this.texProgram);
    gl.depthMask(false);
    this.bindTexAttribs(u, this.quadBuffer, 20);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uUvShift, 0, 0);
    gl.uniform2f(u.uUvScale, 1, 1);
    // Sky gradient: reuse the skyline texture stretched tall and
    // darkened — it reads as night haze above the towers. It samples
    // only a moon-free side band of the texture: the city quad below
    // draws the whole texture, and sampling it whole here too would
    // paint the moon twice.
    gl.bindTexture(gl.TEXTURE_2D, this.skylineTexture);
    gl.uniform2f(u.uUvShift, 0.02, 0);
    gl.uniform2f(u.uUvScale, 0.30, 1);
    const skyModel = mat4Compose(this.camPos[0] * 0.92, 120, -330, 0, 0, 0, 900, 300, 1);
    gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, skyModel));
    gl.uniform4fv(u.uTint, [0.55, 0.55, 0.75, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform2f(u.uUvShift, 0, 0);
    gl.uniform2f(u.uUvScale, 1, 1);
    const cityModel = mat4Compose(this.camPos[0] * 0.88, 52, -300, 0, 0, 0, 780, 150, 1);
    gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, cityModel));
    gl.uniform4fv(u.uTint, [0.92, 0.90, 1.05, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    void game;
  }

  drawRoad(game) {
    const gl = this.gl;
    const u = this.texUniforms();
    gl.useProgram(this.texProgram);
    this.bindTexAttribs(u, this.roadBuffer, 20);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.roadTexture);
    gl.uniform1i(u.uTex, 0);
    gl.uniformMatrix4fv(u.uMvp, false, this.viewProj);
    const shift = (game.distance / 26) % 1;
    gl.uniform2f(u.uUvShift, 0, shift);
    gl.uniform2f(u.uUvScale, 1, 1);
    gl.uniform4fv(u.uTint, [0.94, 0.96, 1.06, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // Building fronts: a street-level band of real shopfronts (phone shop,
  // clothing store, fresh fruit — one shop per building, cycling) with a
  // photo facade above it, tinted down toward the fog colour as they
  // recede so the street feels deep.
  drawBuildings(game) {
    const gl = this.gl;
    const u = this.texUniforms();
    gl.useProgram(this.texProgram);
    this.bindTexAttribs(u, this.quadBuffer, 20);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uTex, 0);
    const rotY = (b) => (b.side > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (const b of this.buildings) {
      const z = ((b.zBase + game.distance) % CITY_SPAN) - CITY_SPAN / 2 - 12;
      if (z > 30 || z < -252) continue;
      const fogMix = clamp((-z - 30) / 200, 0, 0.72);
      const t = b.tint * (1 - fogMix * 0.55);
      const tint = [
        lerp(t, PALETTE.fog[0] * 2.2, fogMix),
        lerp(t, PALETTE.fog[1] * 2.2, fogMix),
        lerp(t * 1.08, PALETTE.fog[2] * 2.2, fogMix),
      ];
      const bandH = Math.min(9.5, b.height * 0.6);
      // Ground band: one shop from the storefront strip.
      gl.bindTexture(gl.TEXTURE_2D, this.shopsTexture);
      // Negative u scale: the building quads run u against the viewing
      // direction, which would mirror the shop signs — flip the slice.
      // Negative v scale: textures upload without a Y flip, so v runs
      // bottom-up against the painting — flip it or the shop signs read
      // upside down (the same trap the car sprites hit).
      gl.uniform2f(u.uUvScale, 1 / 3, -1);
      gl.uniform2f(u.uUvShift, b.shop / 3, 1);
      const bandModel = mat4Compose(
        b.side * b.front, bandH / 2 - 0.5, z,
        0, rotY(b), 0,
        b.depth, bandH, 1,
      );
      gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, bandModel));
      const bt = Math.min(t * 1.22, 1.3);
      gl.uniform4fv(u.uTint, [
        lerp(bt, PALETTE.fog[0] * 2.2, fogMix),
        lerp(bt, PALETTE.fog[1] * 2.2, fogMix),
        lerp(bt * 1.05, PALETTE.fog[2] * 2.2, fogMix),
        1,
      ]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      // The narrow slot after this building carries a neon ad pillar,
      // so no empty dark gap ever shows between the fronts.
      if (b.gapAfter > 0.9) {
        gl.bindTexture(gl.TEXTURE_2D, this.adTexture);
        gl.uniform2f(u.uUvScale, 1, -1);
        gl.uniform2f(u.uUvShift, 0, 1);
        const gapZ = z - b.depth / 2 - b.gapAfter / 2;
        const adModel = mat4Compose(
          b.side * (b.front + 0.55), 2.85, gapZ,
          0, rotY(b), 0,
          b.gapAfter + 0.3, 5.7, 1,
        );
        gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, adModel));
        const at = b.adTint;
        gl.uniform4fv(u.uTint, [
          Math.min(at[0] * bt, 1.45),
          Math.min(at[1] * bt, 1.45),
          Math.min(at[2] * bt, 1.45),
          1,
        ]);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      // Upper floors: the photo facade.
      const upH = b.height - bandH;
      if (upH < 0.5) continue;
      gl.bindTexture(gl.TEXTURE_2D, this.facadeTextures[b.tex]);
      gl.uniform2f(u.uUvScale, 1, 1);
      gl.uniform2f(u.uUvShift, 0, 0);
      const upModel = mat4Compose(
        b.side * b.front, bandH + upH / 2 - 0.5, z,
        0, rotY(b), 0,
        b.depth, upH, 1,
      );
      gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, upModel));
      gl.uniform4fv(u.uTint, [tint[0], tint[1], tint[2], 1]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  // Road furniture in one dynamic mesh: sidewalks, the neon edge strips,
  // lane dashes and the streetlight poles — everything that gives the
  // street its motion and rhythm.
  drawFurniture(game) {
    const gl = this.gl;
    const b = this.furniture;
    b.clear();
    const I = null;
    // Sidewalks: long raised slabs flanking the asphalt.
    for (const side of [-1, 1]) {
      b.box(place(side * 10.6, 0.02, -116, 0, 0, 0, 3.6, 0.22, 268), [0.05, 0.055, 0.09]);
      // The signature neon edge strip where road meets sidewalk.
      const strip = side < 0 ? PALETTE.neonMagenta : PALETTE.neonCyan;
      b.box(place(side * 8.72, 0.06, -116, 0, 0, 0, 0.14, 0.10, 268), [0.02, 0.02, 0.03], [strip[0] * 0.9, strip[1] * 0.9, strip[2] * 0.9]);
    }
    // Lane dashes: three broken lines, offset by the distance travelled.
    const period = 6.5;
    const offset = game.distance % period;
    for (const x of [-3.2, 0, 3.2]) {
      for (let k = 0; k < 42; k += 1) {
        const z = 15 + offset - k * period;
        b.box(place(x, 0.035, z, 0, 0, 0, 0.15, 0.025, 3.1), [0.62, 0.66, 0.75], [0.05, 0.05, 0.06]);
      }
    }
    // Streetlights: poles every 24 units on BOTH sides of the road, so
    // twin rows of lamps run ahead into the distance like the reference
    // avenue. Positions are shared with the glow pass.
    this.lampPositions = [];
    const spacing = 24;
    const base = game.distance % spacing;
    for (let k = 0; k < 12; k += 1) {
      const z = 14 + base - k * spacing;
      for (const side of [-1, 1]) {
        const poleX = side * 9.9;
        b.box(place(poleX, 2.9, z, 0, 0, 0, 0.17, 5.8, 0.17), [0.04, 0.045, 0.07]);
        b.box(place(poleX - side * 0.85, 5.72, z, 0, 0, 0, 1.9, 0.13, 0.13), [0.04, 0.045, 0.07]);
        b.box(place(poleX - side * 1.75, 5.62, z, 0, 0, 0, 0.72, 0.10, 0.30), [0.35, 0.22, 0.06], [3.8, 2.2, 0.65]);
        this.lampPositions.push({ x: poleX - side * 1.75, y: 5.55, z });
      }
    }
    // Festoon wires: dark cords strung across the street every 18
    // units, sagging in the middle; the bulbs ride in the glow pass on
    // the same parabola (festoonY).
    const fSpacing = 18;
    const fBase = game.distance % fSpacing;
    for (let k = 0; k < 15; k += 1) {
      const z = 10 + fBase - k * fSpacing;
      const SEG = 12;
      for (let i = 0; i < SEG; i += 1) {
        const t1 = i / SEG;
        const t2 = (i + 1) / SEG;
        const x1 = -12.6 + 25.2 * t1;
        const x2 = -12.6 + 25.2 * t2;
        const y1 = festoonY(t1);
        const y2 = festoonY(t2);
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const len = Math.hypot(x2 - x1, y2 - y1);
        const rz = Math.atan2(y2 - y1, x2 - x1);
        b.box(place(mx, my, z, 0, 0, rz, len, 0.035, 0.035), [0.02, 0.02, 0.035]);
      }
    }
    // Rain: thin pale streaks cycling down around the camera — the
    // reference avenue is raining, and the wet air has to show it.
    for (let i = 0; i < 220; i += 1) {
      const x = (hash1(i * 3 + 1) - 0.5) * 56 + game.player.x * 0.9;
      const z = 8 - hash1(i * 7 + 2) * 130;
      const y = 15.5 - ((this.time * 26 + hash1(i * 13 + 3) * 17) % 16);
      if (y < 0.2) continue;
      b.box(place(x, y, z, 0, 0, 0.06, 0.016, 0.85, 0.016), [0.55, 0.68, 0.95], [0.35, 0.45, 0.7]);
    }
    void I;
    const count = b.buildInto(gl, this.furnitureBuffer);
    const u = this.meshUniforms();
    gl.useProgram(this.meshProgram);
    this.setSceneUniforms(game, u);
    this.drawMeshBuffer(this.furnitureBuffer, count, u, mat4Identity(), [0.3, 0.4, 0.6], 0.05, 0);
  }

  meshUniforms() {
    const gl = this.gl;
    const program = this.meshProgram;
    return {
      aPos: gl.getAttribLocation(program, 'aPos'),
      aNormal: gl.getAttribLocation(program, 'aNormal'),
      aColor: gl.getAttribLocation(program, 'aColor'),
      aEmissive: gl.getAttribLocation(program, 'aEmissive'),
      uMvp: gl.getUniformLocation(program, 'uMvp'),
      uModel: gl.getUniformLocation(program, 'uModel'),
      uNormalMat: gl.getUniformLocation(program, 'uNormalMat'),
      uCamPos: gl.getUniformLocation(program, 'uCamPos'),
      uFlashPos: gl.getUniformLocation(program, 'uFlashPos'),
      uFlashStrength: gl.getUniformLocation(program, 'uFlashStrength'),
      uLampPos: gl.getUniformLocation(program, 'uLampPos'),
      uLampStrength: gl.getUniformLocation(program, 'uLampStrength'),
      uRimColor: gl.getUniformLocation(program, 'uRimColor'),
      uRimStrength: gl.getUniformLocation(program, 'uRimStrength'),
      uHitMix: gl.getUniformLocation(program, 'uHitMix'),
      uFogColor: gl.getUniformLocation(program, 'uFogColor'),
      uFogNear: gl.getUniformLocation(program, 'uFogNear'),
      uFogFar: gl.getUniformLocation(program, 'uFogFar'),
    };
  }

  setSceneUniforms(game, u) {
    const gl = this.gl;
    gl.uniform3fv(u.uCamPos, this.camPos);
    let flashPos = [0, 0, -60];
    let flashStrength = 0;
    for (const flash of game.flashes) {
      const strength = (1 - flash.t / flash.maxT) * (flash.scale / 7) * 2.4;
      if (strength > flashStrength) {
        flashStrength = strength;
        flashPos = [flash.x, flash.y, flash.z];
      }
    }
    gl.uniform3fv(u.uFlashPos, flashPos);
    gl.uniform1f(u.uFlashStrength, flashStrength);
    // The headlight pool: a cool light a few units ahead of the hero car.
    const p = game.player;
    gl.uniform3fv(u.uLampPos, [p.x, 1.1, -7.5]);
    gl.uniform1f(u.uLampStrength, game.state === 'gameover' ? 0 : 5.2);
    gl.uniform3fv(u.uFogColor, PALETTE.fog);
    gl.uniform1f(u.uFogNear, 48);
    gl.uniform1f(u.uFogFar, 205);
  }

  drawMeshBuffer(buffer, count, u, matrix, rimColour, rimStrength, hitMix) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(u.aPos);
    gl.enableVertexAttribArray(u.aNormal);
    gl.enableVertexAttribArray(u.aColor);
    gl.enableVertexAttribArray(u.aEmissive);
    const strideBytes = 12 * 4;
    gl.vertexAttribPointer(u.aPos, 3, gl.FLOAT, false, strideBytes, 0);
    gl.vertexAttribPointer(u.aNormal, 3, gl.FLOAT, false, strideBytes, 12);
    gl.vertexAttribPointer(u.aColor, 3, gl.FLOAT, false, strideBytes, 24);
    gl.vertexAttribPointer(u.aEmissive, 3, gl.FLOAT, false, strideBytes, 36);
    gl.uniformMatrix4fv(u.uModel, false, matrix);
    gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, matrix));
    gl.uniformMatrix3fv(u.uNormalMat, false, mat3Normal(matrix));
    gl.uniform3fv(u.uRimColor, rimColour);
    gl.uniform1f(u.uRimStrength, rimStrength);
    gl.uniform1f(u.uHitMix, hitMix);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  drawMesh(mesh, matrix, u, rimColour, rimStrength, hitMix) {
    this.drawMeshBuffer(mesh.buffer, mesh.count, u, matrix, rimColour, rimStrength, hitMix);
  }

  drawMeshes(game) {
    const gl = this.gl;
    gl.useProgram(this.meshProgram);
    const u = this.meshUniforms();
    this.setSceneUniforms(game, u);

    for (const crate of game.crates) {
      const m = mat4Compose(crate.x, 0, crate.z, 0, crate.seed || 0, 0, 1, 1, 1);
      this.drawMesh(this.models.crate, m, u, [0.9, 0.5, 0.15], 0.12, 0);
    }



    for (const d of game.debris) {
      const fade = 1 - Math.max(0, d.life / d.maxLife - 0.7) / 0.3;
      const s = d.scale * Math.max(0.05, fade);
      const m = mat4Compose(d.x, d.y, d.z, d.rx, d.ry, d.rz, s, s, s);
      this.drawMesh(this.models.chunk, m, u, [0.6, 0.3, 0.1], 0.1, 0);
    }
  }

  allTexturesReady() {
    return this.pendingTextures === undefined || this.pendingTextures <= 0;
  }

  // The coins: the painted gold coin (star-embossed, ridged edge) on a
  // camera-facing quad, squashed horizontally on a spin cycle so it
  // reads as a turning coin, bobbing at collection height. No halo —
  // the painting carries it; the wet-road reflection lives in the
  // decal pass.
  drawCoins(game) {
    const gl = this.gl;
    const program = this.spriteProgram;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aUv = gl.getAttribLocation(program, 'aUv');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uVp'), false, this.viewProj);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spriteTextures.coin);
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0);
    gl.uniform4fv(gl.getUniformLocation(program, 'uTint'), [1, 1, 1, 1]);
    gl.uniform3fv(gl.getUniformLocation(program, 'uCamPos'), this.camPos);
    gl.uniform3fv(gl.getUniformLocation(program, 'uFogColor'), PALETTE.fog);
    gl.uniform1f(gl.getUniformLocation(program, 'uFogNear'), 48);
    gl.uniform1f(gl.getUniformLocation(program, 'uFogFar'), 205);
    const SIZE = 0.95;
    const data = new Float32Array(6 * 5);
    for (const coin of game.coins) {
      if (coin.z < -210 || coin.z > 14) continue;
      const bobY = 1.05 + Math.sin(coin.t * 2.6) * 0.13;
      const squash = 0.14 + 0.86 * Math.abs(Math.cos(coin.t * 2.4));
      const hw = (SIZE / 2) * squash;
      const hh = SIZE / 2;
      // The coin texture samples flipped against the car paintings:
      // its base carries v = 0, its top edge v = 1 (verified in shots).
      const corners = [
        [-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1],
        [-hw, -hh, 0, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1],
      ];
      let o = 0;
      for (const [lx, ly, uu, vv] of corners) {
        data[o++] = coin.x + lx;
        data[o++] = bobY + ly;
        data[o++] = coin.z;
        data[o++] = uu;
        data[o++] = vv;
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  // The vehicles: painted rear-view sprites on road-standing billboards.
  // Each car still publishes the renderMatrix the glow and decal passes
  // read (tail-light positions, reflection streaks), so the light rig
  // behaves exactly as it did around the old mesh cars.
  drawCars(game) {
    const player = game.player;
    const cars = [];
    // The hero, blinking out during post-crash invulnerability.
    const blinkOff = player.invulnerable > 0 && Math.floor(this.time * 14) % 2 === 0 && game.state === 'playing';
    const pYaw = clamp(-player.vx * 0.013, -0.4, 0.4);
    const pRoll = clamp(-player.vx * 0.006, -0.12, 0.12);
    player.renderMatrix = blinkOff
      ? null
      : mat4Compose(player.x, 0, 0, player.pitch || 0, pYaw, pRoll, 1, 1, 1);
    if (!blinkOff) {
      cars.push({ tex: 'player', x: player.x, z: 0, yaw: pYaw, roll: pRoll, flash: game.state === 'gameover' ? 0.25 : 0 });
    }
    for (const rival of game.rivals) {
      const yaw = clamp(-(rival.targetX - rival.x) * 0.10, -0.28, 0.28);
      rival.renderMatrix = mat4Compose(rival.x, 0, rival.z, 0, yaw, 0, 1, 1, 1);
      cars.push({ tex: `rival-${rival.type}`, x: rival.x, z: rival.z, yaw, roll: 0, flash: rival.flash > 0 ? Math.min(1, rival.flash) : 0 });
    }
    if (game.boss && !game.boss.done) {
      const boss = game.boss;
      const yaw = clamp(-(boss.targetX - boss.x) * 0.05, -0.14, 0.14);
      boss.renderMatrix = mat4Compose(boss.x, 0, boss.z, 0, yaw, 0, 1.18, 1.18, 1.18);
      cars.push({ tex: 'truck', x: boss.x, z: boss.z, yaw, roll: 0, flash: boss.flash > 0 ? Math.min(1, boss.flash) : 0 });
    }
    for (const car of cars) this.drawCarShadow(car);
    for (const car of cars) this.drawSpriteQuad(car);
  }

  // A soft dark pool under the car: the glow disc texture laid flat on
  // the asphalt with normal blending, so the painting sits ON the road
  // instead of hovering over it.
  drawCarShadow(car) {
    const dims = SPRITE_DIMS[car.tex];
    if (!dims) return;
    const gl = this.gl;
    const u = this.texUniforms();
    gl.useProgram(this.texProgram);
    this.bindTexAttribs(u, this.quadBuffer, 20);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glowTexture);
    gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uUvShift, 0, 0);
    gl.uniform2f(u.uUvScale, 1, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const w = dims.w * 1.35;
    const model = mat4Compose(car.x, 0.04, car.z + dims.w * 0.28, -Math.PI / 2, 0, 0, w, dims.w * 1.15, 1);
    gl.uniformMatrix4fv(u.uMvp, false, mat4Multiply(this.viewProj, model));
    gl.uniform4fv(u.uTint, [0, 0, 0, 0.52]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  // One billboard: the painting's quad built in world space — rolled in
  // its own plane first (the hero leaning through a steer), then yawed
  // around its base centre toward the camera's road axis.
  drawSpriteQuad(car) {
    const dims = SPRITE_DIMS[car.tex];
    if (!dims) return;
    const gl = this.gl;
    const w = dims.w;
    const h = dims.w * dims.a;
    const cy = Math.cos(car.yaw);
    const sy = Math.sin(car.yaw);
    const cr = Math.cos(car.roll);
    const sr = Math.sin(car.roll);
    // Texture row 0 is the painting's TOP row, and WebGL samples it at
    // v = 0 — so the quad's top edge carries v = 0, its base v = 1.
    const corners = [
      [-w / 2, 0, 0, 1], [w / 2, 0, 1, 1], [w / 2, h, 1, 0],
      [-w / 2, 0, 0, 1], [w / 2, h, 1, 0], [-w / 2, h, 0, 0],
    ];
    const data = new Float32Array(6 * 5);
    let o = 0;
    for (const [lx, ly, uu, vv] of corners) {
      const rx = lx * cr - ly * sr;
      const ry = lx * sr + ly * cr;
      data[o++] = car.x + rx * cy;
      data[o++] = ry;
      data[o++] = car.z - rx * sy;
      data[o++] = uu;
      data[o++] = vv;
    }
    const program = this.spriteProgram;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aUv = gl.getAttribLocation(program, 'aUv');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uVp'), false, this.viewProj);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spriteTextures[car.tex]);
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0);
    const f = 1 + car.flash * 0.9;
    gl.uniform4fv(gl.getUniformLocation(program, 'uTint'), [f, f, f, 1]);
    gl.uniform3fv(gl.getUniformLocation(program, 'uCamPos'), this.camPos);
    gl.uniform3fv(gl.getUniformLocation(program, 'uFogColor'), PALETTE.fog);
    gl.uniform1f(gl.getUniformLocation(program, 'uFogNear'), 48);
    gl.uniform1f(gl.getUniformLocation(program, 'uFogFar'), 205);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  addGlow(list, x, y, z, size, colour, alpha) {
    list.push({ x, y, z, size, colour, alpha });
  }

  collectGlows(game) {
    const glows = [];
    const player = game.player;
    // Streetlight halos.
    for (const lamp of this.lampPositions) {
      if (lamp.z < -230) continue;
      this.addGlow(glows, lamp.x, lamp.y, lamp.z, 11, [1.0, 0.66, 0.28], 0.85);
    }
    // The hero's lights: tail bar behind, headlights ahead.
    if (player.renderMatrix) {
      const braking = game.input && game.input.axisY() < 0;
      for (const side of [1, -1]) {
        const tail = transformPoint(player.renderMatrix, side * 0.55, 0.74, 2.38);
        this.addGlow(glows, tail[0], tail[1], tail[2], braking ? 1.7 : 1.15, [1.0, 0.10, 0.14], braking ? 0.85 : 0.55);
        const head = transformPoint(player.renderMatrix, side * 0.52, 0.54, -2.36);
        this.addGlow(glows, head[0], head[1], head[2], 1.25, [0.85, 0.92, 1.0], 0.38);
      }
    }
    for (const rival of game.rivals) {
      if (!rival.renderMatrix || rival.z < -190) continue;
      for (const side of [1, -1]) {
        const tail = transformPoint(rival.renderMatrix, side * 0.55, 0.74, 2.42);
        this.addGlow(glows, tail[0], tail[1], tail[2], rival.brake ? 1.5 : 0.95, [1.0, 0.12, 0.16], rival.brake ? 0.8 : 0.45);
      }
    }
    if (game.boss && !game.boss.done && game.boss.renderMatrix) {
      const boss = game.boss;
      for (const mx of [-1.1, 0, 1.1]) {
        const pos = transformPoint(boss.renderMatrix, mx, 3.62, 1.72);
        this.addGlow(glows, pos[0], pos[1], pos[2], 1.5, [1.0, 0.15, 0.18], 0.5);
      }
      for (const side of [1, -1]) {
        const pos = transformPoint(boss.renderMatrix, side * 1.08, 0.62, 1.74);
        this.addGlow(glows, pos[0], pos[1], pos[2], 1.6, [1.0, 0.12, 0.15], 0.6);
      }
    }
    for (const coin of game.coins) {
      const pulse = 0.55 + Math.sin(coin.t * 3.4) * 0.05;
      this.addGlow(glows, coin.x, 1.05 + Math.sin(coin.t * 2.6) * 0.13, coin.z, pulse, [1.0, 0.88, 0.55], 0.14);
    }
    // Festoon bulbs hanging off the cross-street wires (same spacing
    // and parabola as the wire mesh in drawFurniture).
    const bulbColours = [[1.0, 0.75, 0.35], [1.0, 0.35, 0.75], [0.35, 0.85, 1.0], [0.45, 1.0, 0.55]];
    const fSpacing = 18;
    const fBase = game.distance % fSpacing;
    for (let k = 0; k < 15; k += 1) {
      const z = 10 + fBase - k * fSpacing;
      if (z < -235) continue;
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        this.addGlow(glows, -12.6 + 25.2 * t, festoonY(t) - 0.3, z, 1.9, bulbColours[i % 4], 1.0);
      }
    }
    for (const flash of game.flashes) {
      const k = flash.t / flash.maxT;
      this.addGlow(glows, flash.x, flash.y, flash.z, flash.scale * (0.7 + k * 1.7), [1.0, 0.62, 0.22], 0.9 * (1 - k));
      this.addGlow(glows, flash.x, flash.y, flash.z, flash.scale * 0.5 * (1 - k * 0.5), [1.0, 0.92, 0.75], 0.95 * (1 - k));
    }
    // Distant city glow on the horizon, left purple and right blue.
    this.addGlow(glows, this.camPos[0] - 120, 26, -235, 190, [0.55, 0.25, 0.95], 0.13);
    this.addGlow(glows, this.camPos[0] + 120, 26, -235, 190, [0.25, 0.5, 1.0], 0.13);
    return glows;
  }

  drawGlows(game) {
    const gl = this.gl;
    const glows = this.collectGlows(game);
    const count = Math.min(glows.length, MAX_GLOWS);
    if (count === 0) return;
    const v = this.view;
    const right = [v[0], v[4], v[8]];
    const up = [v[1], v[5], v[9]];
    const data = this.glowData;
    let o = 0;
    for (let i = 0; i < count; i += 1) {
      const g = glows[i];
      const h = g.size / 2;
      const corners = [
        [-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1],
        [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1],
      ];
      for (const [cx, cy, uu, vv] of corners) {
        data[o++] = g.x + (right[0] * cx + up[0] * cy) * h;
        data[o++] = g.y + (right[1] * cx + up[1] * cy) * h;
        data[o++] = g.z + (right[2] * cx + up[2] * cy) * h;
        data[o++] = uu;
        data[o++] = vv;
        data[o++] = g.colour[0];
        data[o++] = g.colour[1];
        data[o++] = g.colour[2];
        data[o++] = g.alpha;
      }
    }
    this.drawGlowBuffer(data.subarray(0, count * 6 * 9), count);
  }

  // Flat reflections on the wet asphalt: elongated glow quads lying on
  // the road under lamps, tail lights and the neon edge strips.
  drawDecals(game) {
    const decals = [];
    const add = (x, z, w, len, colour, alpha) => decals.push({ x, z, w, len, colour, alpha });
    for (const lamp of this.lampPositions) {
      if (lamp.z < -225) continue;
      add(lamp.x, lamp.z + 2.5, 3.6, 17, [1.0, 0.62, 0.25], 0.34);
    }
    const player = game.player;
    if (player.renderMatrix && game.state !== 'gameover') {
      add(player.x, 2.2, 2.0, 7.5, [1.0, 0.12, 0.16], 0.30);
      add(player.x, -6.5, 3.6, 10, [0.75, 0.85, 1.0], 0.09);
    }
    for (const rival of game.rivals) {
      if (rival.z < -190 || rival.z > 8) continue;
      add(rival.x, rival.z + 2.4, 1.9, 6.5, [1.0, 0.12, 0.16], rival.brake ? 0.26 : 0.13);
    }
    if (game.boss && !game.boss.done) {
      add(game.boss.x, game.boss.z + 3.2, 2.6, 9, [1.0, 0.12, 0.16], 0.22);
    }
    // Gold smears under the coins: their reflection on the wet road.
    for (const coin of game.coins) {
      if (coin.z < -160 || coin.z > 10) continue;
      add(coin.x, coin.z + 1.7, 0.85, 3.4, [1.0, 0.78, 0.30], 0.12);
    }
    // The neon strips reflect along both edges of the road.
    add(-7.7, -110, 1.2, 235, PALETTE.neonMagenta, 0.10);
    add(7.7, -110, 1.2, 235, PALETTE.neonCyan, 0.10);

    const count = Math.min(decals.length, MAX_GLOWS);
    if (count === 0) return;
    const data = this.decalData;
    let o = 0;
    for (let i = 0; i < count; i += 1) {
      const d = decals[i];
      const hw = d.w / 2;
      const hl = d.len / 2;
      const corners = [
        [-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1],
        [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1],
      ];
      for (const [cx, cz, uu, vv] of corners) {
        data[o++] = d.x + cx * hw;
        data[o++] = 0.045;
        data[o++] = d.z + cz * hl;
        data[o++] = uu;
        data[o++] = vv;
        data[o++] = d.colour[0];
        data[o++] = d.colour[1];
        data[o++] = d.colour[2];
        data[o++] = d.alpha;
      }
    }
    this.drawGlowBuffer(data.subarray(0, count * 6 * 9), count);
  }

  drawGlowBuffer(data, count) {
    const gl = this.gl;
    const program = this.glowProgram;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aUv = gl.getAttribLocation(program, 'aUv');
    const aColor = gl.getAttribLocation(program, 'aColor');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aUv);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 36, 12);
    gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, 36, 20);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uVp'), false, this.viewProj);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glowTexture);
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, count * 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawPointCloud(count, dynamicData, additive) {
    const gl = this.gl;
    const program = this.pointProgram;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
    if (dynamicData) gl.bufferData(gl.ARRAY_BUFFER, dynamicData, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aColor = gl.getAttribLocation(program, 'aColor');
    const aSize = gl.getAttribLocation(program, 'aSize');
    const aAlpha = gl.getAttribLocation(program, 'aAlpha');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aColor);
    gl.enableVertexAttribArray(aSize);
    gl.enableVertexAttribArray(aAlpha);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 32, 12);
    gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, 32, 24);
    gl.vertexAttribPointer(aAlpha, 1, gl.FLOAT, false, 32, 28);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uView'), false, this.view);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uProj'), false, this.projection);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawParticles(game, dt) {
    // Rain first: slanted-feeling streaks of pale points falling fast,
    // dragged toward the camera by the car's own speed.
    const rainData = new Float32Array(RAIN_DROPS * 8);
    let o = 0;
    const drift = game.speed * 0.92;
    for (const drop of this.rain) {
      drop.y -= drop.speed * dt;
      drop.z += drift * dt;
      if (drop.y < 0) {
        drop.y = 38 + Math.random() * 5;
        drop.x = this.camPos[0] + (Math.random() * 2 - 1) * 34;
        drop.z = 14 - Math.random() * 130;
      }
      if (drop.z > 16) drop.z -= 132;
      rainData[o++] = drop.x;
      rainData[o++] = drop.y;
      rainData[o++] = drop.z;
      rainData[o++] = 0.62; rainData[o++] = 0.72; rainData[o++] = 1.0;
      rainData[o++] = 1.15;
      rainData[o++] = 0.34;
    }
    this.drawPointCloud(RAIN_DROPS, rainData, false);

    // Game particles: spray, sparks, smoke, sparkles.
    const particles = game.particles;
    const count = Math.min(particles.length, MAX_PARTICLES);
    if (count === 0) return;
    const data = this.particleData;
    o = 0;
    for (let i = 0; i < count; i += 1) {
      const p = particles[i];
      const rawFade = 1 - p.life / p.maxLife;
      // Smoothstep fade: particles ease in and out instead of popping.
      const fade = rawFade * rawFade * (3 - 2 * rawFade);
      // Bursts (spark, sparkle) also breathe through a sine envelope so a
      // newborn cluster never reads as one solid blob of light.
      const burst = p.flavour === 'spark' || p.flavour === 'sparkle';
      const env = burst ? Math.sin(Math.PI * (1 - rawFade)) : 1;
      data[o++] = p.x; data[o++] = p.y; data[o++] = p.z;
      data[o++] = p.colour[0]; data[o++] = p.colour[1]; data[o++] = p.colour[2];
      data[o++] = p.size * (p.flavour === 'smoke' ? 2.6 : 1.5) * (0.72 + 0.28 * fade) * (burst ? 0.55 + 0.45 * env : 1);
      data[o++] = fade * env * (p.flavour === 'smoke' ? 0.30 : 0.85);
    }
    this.drawPointCloud(count, data.subarray(0, count * 8), true);
  }
}

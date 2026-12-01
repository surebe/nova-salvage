// NOVA SALVAGE — render.js
// The 3D renderer: raw WebGL, no engine. One lit-mesh shader (warm key
// light, cool fill, cyan rim, purple fog, and a point flash so explosions
// light the hulls around them) draws every ship; a textured sphere wrapped
// in the painted nebula photo is the sky; layered nebula billboards and two
// star fields give the flight its depth; additive glow billboards fake the
// engine flames, bolt cores and explosion flashes; a point cloud carries
// the sparks. The HUD lives in hud.js on a 2D canvas above this one.

import {
  createProgram, loadTexture, makeGlowTexture, mat4Compose, mat4Identity,
  mat4LookAt, mat4Multiply, mat4Perspective, mat3Normal, transformPoint,
} from './gl.js';
import { buildModels } from './models.js';
import { CONFIG, PALETTE, VIEW, clamp, hexToRgb } from './config.js';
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
  vec3 light = vec3(0.30, 0.28, 0.44) * 1.08;
  light += vec3(1.0, 0.60, 0.32) * (max(dot(n, keyDir), 0.0) * 1.05);
  light += vec3(0.34, 0.50, 0.86) * (max(dot(n, fillDir), 0.0) * 0.55);
  vec3 toFlash = uFlashPos - vWorld;
  float flashDist = length(toFlash);
  float flashAtt = uFlashStrength / (1.0 + flashDist * flashDist * 0.004);
  light += vec3(1.0, 0.52, 0.18) * (flashAtt * max(dot(n, normalize(toFlash + vec3(0.001))), 0.0));
  vec3 col = vColor * light + vEmissive;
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
varying vec2 vUv;
void main() {
  vUv = aUv;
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
  gl_PointSize = aSize * (200.0 / max(1.0, -mv.z));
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

const MAX_PARTICLES = 2600;
const MAX_GLOWS = 420;
const NEAR_STARS = 340;

function buildSkySphere() {
  // A big inside-out sphere carrying the nebula photo (positions + uvs).
  const data = [];
  const widthSegs = 24;
  const heightSegs = 14;
  const radius = 430;
  const pt = (i, j) => {
    const phi = (j / heightSegs) * Math.PI - Math.PI / 2;
    const theta = (i / widthSegs) * Math.PI * 2;
    return [
      Math.cos(phi) * Math.cos(theta) * radius,
      Math.sin(phi) * radius,
      Math.cos(phi) * Math.sin(theta) * radius,
      i / widthSegs,
      1 - j / heightSegs,
    ];
  };
  const push = (p) => data.push(p[0], p[1], p[2], p[3], p[4]);
  for (let i = 0; i < widthSegs; i += 1) {
    for (let j = 0; j < heightSegs; j += 1) {
      const a = pt(i, j); const b = pt(i + 1, j); const c = pt(i + 1, j + 1); const d = pt(i, j + 1);
      push(a); push(c); push(b);
      push(a); push(d); push(c);
    }
  }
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
    this.models = buildModels(gl);
    this.nebulaTexture = loadTexture(gl, './sprites/nebula.jpg', null);
    this.glowTexture = makeGlowTexture(gl);

    // Sky sphere buffer (stride 5: pos3 + uv2).
    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, buildSkySphere(), gl.STATIC_DRAW);
    this.skyCount = buildSkySphere().length / 5;

    // A unit quad for nebula billboards, in the same pos+uv layout.
    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -0.5, -0.5, 0, 0, 0, 0.5, -0.5, 0, 1, 0, 0.5, 0.5, 0, 1, 1,
      -0.5, -0.5, 0, 0, 0, 0.5, 0.5, 0, 1, 1, -0.5, 0.5, 0, 0, 1,
    ]), gl.STATIC_DRAW);

    // Far stars: fixed points on a shell, drawn with the sky.
    const farData = [];
    const starRng = (() => { let s = 1234567; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
    for (let i = 0; i < 650; i += 1) {
      const theta = starRng() * Math.PI * 2;
      const phi = Math.acos(2 * starRng() - 1);
      const r = 395;
      const bright = 0.35 + starRng() * 0.65;
      const tint = starRng();
      farData.push(
        Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r * 0.7, Math.sin(phi) * Math.sin(theta) * r,
        0.75 + tint * 0.25, 0.8 + tint * 0.15, 1.0,
        1.1 + starRng() * 1.6, bright,
      );
    }
    this.farStarBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.farStarBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(farData), gl.STATIC_DRAW);
    this.farStarCount = 650;

    // Near stars stream past for speed; recycled in a box around the camera.
    this.nearStars = [];
    for (let i = 0; i < NEAR_STARS; i += 1) {
      this.nearStars.push({
        x: (starRng() * 2 - 1) * 95,
        y: (starRng() * 2 - 1) * 62,
        z: -230 + starRng() * 245,
        size: 0.8 + starRng() * 1.5,
        bright: 0.25 + starRng() * 0.6,
      });
    }

    // Nebula billboards: big soft copies of the photo, tinted, far ahead.
    this.billboards = [];
    const tints = [
      [0.55, 0.30, 0.85], [0.85, 0.35, 0.75], [0.30, 0.55, 0.90],
      [0.65, 0.30, 0.95], [0.45, 0.25, 0.80], [0.90, 0.45, 0.65],
    ];
    for (let i = 0; i < 15; i += 1) {
      this.billboards.push({
        x: (starRng() * 2 - 1) * 190,
        y: (starRng() * 2 - 1) * 110,
        z: -215 - starRng() * 130,
        size: 130 + starRng() * 170,
        rot: starRng() * Math.PI * 2,
        spin: (starRng() - 0.5) * 0.01,
        tint: tints[i % tints.length],
        alpha: 0.19 + starRng() * 0.15,
        flip: starRng() < 0.5 ? -1 : 1,
      });
    }

    // Dynamic buffers for particles and glow quads.
    this.particleBuffer = gl.createBuffer();
    this.particleData = new Float32Array(MAX_PARTICLES * 8);
    this.glowBuffer = gl.createBuffer();
    this.glowData = new Float32Array(MAX_GLOWS * 6 * 9);
    this.glowCount = 0;

    this.projection = mat4Perspective((62 * Math.PI) / 180, VIEW.width / VIEW.height, 0.1, 900);
    this.view = mat4Identity();
    this.viewProj = mat4Identity();
    this.camPos = [0, 5, 14];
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

  addGlow(list, x, y, z, size, colour, alpha) {
    list.push({ x, y, z, size, colour, alpha });
  }

  render(game, dt) {
    this.hud.draw(game, this);
    if (!this.ok) return;
    const gl = this.gl;
    this.time += dt;
    const player = game.player;
    const speedFactor = game.state === 'playing' ? 1 : game.state === 'title' ? 0.25 : game.state === 'gameover' ? 0.35 : 0;

    // ---- camera: a chase view, lagging the ship and rolling with it ----
    const shake = game.shake || 0;
    const shakeX = shake > 0 ? Math.sin(this.time * 71) * shake * 0.5 : 0;
    const shakeY = shake > 0 ? Math.cos(this.time * 83) * shake * 0.4 : 0;
    const camX = player.x * 0.55 + shakeX;
    const camY = 4.8 + player.y * 0.38 + shakeY;
    const camZ = 12.4;
    this.camPos = [camX, camY, camZ];
    const roll = clamp(-player.bank * 0.30, -0.2, 0.2);
    const up = [Math.sin(roll), Math.cos(roll), 0];
    this.camTarget = [player.x * 0.82, 0.9 + player.y * 0.55, -26];
    this.view = mat4LookAt(this.camPos, this.camTarget, up);
    this.viewProj = mat4Multiply(this.projection, this.view);

    gl.viewport(0, 0, VIEW.width, VIEW.height);
    gl.clearColor(PALETTE.fog[0], PALETTE.fog[1], PALETTE.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    this.drawSky(game);
    this.drawBillboards(game);
    this.drawMeshes(game);
    this.drawGlows(game, speedFactor);
    this.drawParticles(game, dt, speedFactor);
  }

  drawSky(game) {
    const gl = this.gl;
    const program = this.texProgram;
    gl.useProgram(program);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aUv = gl.getAttribLocation(program, 'aUv');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12);
    // The sky is centred on the camera and drifts very slowly.
    const skyModel = mat4Multiply(
      mat4Compose(this.camPos[0], this.camPos[1], this.camPos[2], 0, this.time * 0.004, 0, 1, 1, 1),
      mat4Identity(),
    );
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uMvp'), false, mat4Multiply(this.viewProj, skyModel));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.nebulaTexture);
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0);
    gl.uniform4fv(gl.getUniformLocation(program, 'uTint'), [1.02, 0.95, 1.12, 1.0]);
    gl.drawArrays(gl.TRIANGLES, 0, this.skyCount);
    gl.depthMask(true);

    // Far stars, same pass family (points).
    this.drawPointCloud(this.farStarBuffer, this.farStarCount, null, true);
    void game;
  }

  drawBillboards(game) {
    const gl = this.gl;
    const program = this.texProgram;
    gl.useProgram(program);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aUv = gl.getAttribLocation(program, 'aUv');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.nebulaTexture);
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0);
    const uMvp = gl.getUniformLocation(program, 'uMvp');
    const uTint = gl.getUniformLocation(program, 'uTint');
    for (const b of this.billboards) {
      b.rot += b.spin * 0.016;
      const model = mat4Compose(b.x, b.y, b.z, 0, 0, b.rot, b.size * b.flip, b.size, 1);
      gl.uniformMatrix4fv(uMvp, false, mat4Multiply(this.viewProj, model));
      gl.uniform4fv(uTint, [b.tint[0], b.tint[1], b.tint[2], b.alpha]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    void game;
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
      uRimColor: gl.getUniformLocation(program, 'uRimColor'),
      uRimStrength: gl.getUniformLocation(program, 'uRimStrength'),
      uHitMix: gl.getUniformLocation(program, 'uHitMix'),
      uFogColor: gl.getUniformLocation(program, 'uFogColor'),
      uFogNear: gl.getUniformLocation(program, 'uFogNear'),
      uFogFar: gl.getUniformLocation(program, 'uFogFar'),
    };
  }

  drawMesh(mesh, matrix, u, rimColour, rimStrength, hitMix) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(u.aPos);
    gl.enableVertexAttribArray(u.aNormal);
    gl.enableVertexAttribArray(u.aColor);
    gl.enableVertexAttribArray(u.aEmissive);
    const strideBytes = mesh.stride * 4;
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
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  drawMeshes(game) {
    const gl = this.gl;
    const program = this.meshProgram;
    gl.useProgram(program);
    const u = this.meshUniforms();
    gl.uniform3fv(u.uCamPos, this.camPos);
    // The strongest live explosion flash lights the scene.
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
    gl.uniform3fv(u.uFogColor, PALETTE.fog);
    gl.uniform1f(u.uFogNear, 55);
    gl.uniform1f(u.uFogFar, 208);

    const player = game.player;
    // The hero, unless it is in its post-hit blink.
    const blinkOff = player.invulnerable > 0 && Math.floor(this.time * 14) % 2 === 0 && game.state === 'playing';
    if (game.state !== 'gameover' && !blinkOff) {
      const m = mat4Compose(player.x, player.y, 0, player.pitch, player.yaw, player.bank, 1, 1, 1);
      this.drawMesh(this.models.player, m, u, [0.25, 0.75, 0.9], 0.38, 0);
      player.renderMatrix = m;
    }

    for (const e of game.enemies) {
      const model = this.models[e.type];
      if (!model) continue;
      let rz = e.roll;
      if (e.type === 'weaver') rz += e.t * 1.3;
      if (e.type === 'mine') rz = e.t * 1.4;
      const m = mat4Compose(e.x, e.y, e.z, 0, Math.PI, rz, 1, 1, 1);
      const accent = hexToRgb(e.accent);
      this.drawMesh(model, m, u, accent, e.type === 'bulwark' ? 0.16 : 0.30, e.flash > 0 ? Math.min(1, e.flash) : 0);
      e.renderMatrix = m;
    }

    for (const core of game.cores) {
      const bobY = core.y + Math.sin(core.t * 2.1) * 0.35;
      const m = mat4Compose(core.x, bobY, core.z, Math.sin(core.t) * 0.3, core.t * 0.9, 0, 1, 1, 1);
      this.drawMesh(this.models.crystal, m, u, [0.3, 0.85, 1.0], 0.5, 0);
    }

    for (const bolt of game.bolts) {
      const len = Math.hypot(bolt.vx, bolt.vy, bolt.vz) || 1;
      const yaw = Math.atan2(bolt.vx / len, bolt.vz / len);
      const pitch = -Math.asin(clamp(bolt.vy / len, -1, 1));
      const m = mat4Compose(bolt.x, bolt.y, bolt.z, pitch, yaw, 0, 1, 1, 1);
      this.drawMesh(bolt.friendly ? this.models.boltPlayer : this.models.boltEnemy, m, u, [1, 0.8, 0.3], 0.2, 0);
    }

    for (const d of game.debris) {
      const fade = 1 - Math.max(0, d.life / d.maxLife - 0.7) / 0.3;
      const s = d.scale * Math.max(0.05, fade);
      const m = mat4Compose(d.x, d.y, d.z, d.rx, d.ry, d.rz, s, s, s);
      this.drawMesh(this.models.chunk, m, u, [0.6, 0.3, 0.1], 0.1, 0);
    }
  }

  collectGlows(game, speedFactor) {
    const glows = [];
    const player = game.player;
    const flicker = 0.85 + Math.sin(this.time * 43) * 0.15 + Math.sin(this.time * 61) * 0.08;
    if (game.state !== 'gameover' && player.renderMatrix) {
      for (const side of [1, -1]) {
        const pos = transformPoint(player.renderMatrix, side * 0.62, -0.02, 2.75);
        this.addGlow(glows, pos[0], pos[1], pos[2], (1.6 + speedFactor * 0.9) * flicker, [1.0, 0.52, 0.14], 0.75);
        this.addGlow(glows, pos[0], pos[1], pos[2], 0.7 * flicker, [1.0, 0.85, 0.55], 0.8);
      }
      if (game.muzzle > 0) {
        const pos = transformPoint(player.renderMatrix, 0, 0.1, -3.4);
        this.addGlow(glows, pos[0], pos[1], pos[2], 2.0, [1.0, 0.85, 0.4], 0.85);
      }
    }
    for (const e of game.enemies) {
      if (!e.renderMatrix || e.z < -190) continue;
      const accent = hexToRgb(e.accent);
      if (e.type === 'bulwark') {
        const pos = transformPoint(e.renderMatrix, 0, 0, 20.5);
        this.addGlow(glows, pos[0], pos[1], pos[2], 9, [1.0, 0.45, 0.15], 0.35);
      } else if (e.type === 'mine') {
        const pulse = 0.8 + Math.sin(this.time * 6 + e.seed) * 0.45;
        this.addGlow(glows, e.x, e.y, e.z, 1.7 * pulse, [1.0, 0.25, 0.15], 0.6);
      } else {
        const pos = transformPoint(e.renderMatrix, 0, 0, 2.0);
        this.addGlow(glows, pos[0], pos[1], pos[2], 1.15, accent, 0.5);
      }
    }
    for (const core of game.cores) {
      const pulse = 2.6 + Math.sin(core.t * 3.2) * 0.5;
      this.addGlow(glows, core.x, core.y + Math.sin(core.t * 2.1) * 0.35, core.z, pulse, [0.30, 0.85, 1.0], 0.55);
    }
    for (const bolt of game.bolts) {
      this.addGlow(glows, bolt.x, bolt.y, bolt.z, 1.5, bolt.friendly ? [1.0, 0.8, 0.25] : [1.0, 0.42, 0.15], 0.65);
    }
    for (const flash of game.flashes) {
      const k = flash.t / flash.maxT;
      this.addGlow(glows, flash.x, flash.y, flash.z, flash.scale * (0.7 + k * 1.7), [1.0, 0.62, 0.22], 0.9 * (1 - k));
      this.addGlow(glows, flash.x, flash.y, flash.z, flash.scale * 0.5 * (1 - k * 0.5), [1.0, 0.92, 0.75], 0.95 * (1 - k));
    }
    return glows;
  }

  drawGlows(game, speedFactor) {
    const gl = this.gl;
    const glows = this.collectGlows(game, speedFactor);
    const count = Math.min(glows.length, MAX_GLOWS);
    if (count === 0) return;
    // Camera right/up from the view matrix, for facing quads.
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
      for (const [cx, cy, u2, v2] of corners) {
        data[o++] = g.x + (right[0] * cx + up[0] * cy) * h;
        data[o++] = g.y + (right[1] * cx + up[1] * cy) * h;
        data[o++] = g.z + (right[2] * cx + up[2] * cy) * h;
        data[o++] = u2;
        data[o++] = v2;
        data[o++] = g.colour[0];
        data[o++] = g.colour[1];
        data[o++] = g.colour[2];
        data[o++] = g.alpha;
      }
    }
    const program = this.glowProgram;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 6 * 9), gl.DYNAMIC_DRAW);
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

  drawPointCloud(buffer, count, dynamicData, additive) {
    const gl = this.gl;
    const program = this.pointProgram;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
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

  drawParticles(game, dt, speedFactor) {
    // Near stars first (behind everything else dynamic).
    const starData = new Float32Array(NEAR_STARS * 8);
    let o = 0;
    for (const s of this.nearStars) {
      s.z += (CONFIG.scrollSpeed * speedFactor + 6) * dt;
      if (s.z > 16) {
        s.z = -230;
        s.x = (Math.random() * 2 - 1) * 95;
        s.y = (Math.random() * 2 - 1) * 62;
      }
      starData[o++] = s.x + this.camPos[0] * 0.4;
      starData[o++] = s.y + this.camPos[1] * 0.3;
      starData[o++] = s.z;
      starData[o++] = 0.85; starData[o++] = 0.9; starData[o++] = 1.0;
      starData[o++] = s.size;
      starData[o++] = s.bright * (0.4 + speedFactor * 0.6);
    }
    this.drawPointCloud(this.particleBuffer, NEAR_STARS, starData, false);

    // Explosion sparks.
    const particles = game.particles;
    const count = Math.min(particles.length, MAX_PARTICLES);
    if (count === 0) return;
    const data = this.particleData;
    o = 0;
    for (let i = 0; i < count; i += 1) {
      const p = particles[i];
      const fade = 1 - p.life / p.maxLife;
      data[o++] = p.x; data[o++] = p.y; data[o++] = p.z;
      data[o++] = p.colour[0]; data[o++] = p.colour[1]; data[o++] = p.colour[2];
      data[o++] = p.size * 1.6;
      data[o++] = fade;
    }
    this.drawPointCloud(this.particleBuffer, count, data.subarray(0, count * 8), true);
  }
}

// NEON RUSH — gl.js
// The raw WebGL layer, written by hand (no engine, no library): column-major
// 4x4 matrices, shader program plumbing, texture loading, and a mesh builder
// that assembles flat-shaded triangle soup from primitives and lofted
// cross-sections — every vertex carries a position, a face normal, a
// diffuse colour and an emissive colour, which is all the game's one mesh
// shader needs.

// ---- matrices (column-major, Float32Array(16)) ---------------------------

export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function mat4LookAt(eye, center, up) {
  const zx = eye[0] - center[0];
  const zy = eye[1] - center[1];
  const zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  const z = [zx / len, zy / len, zz / len];
  const x = norm3(cross3(up, z));
  const y = cross3(z, x);
  const out = mat4Identity();
  out[0] = x[0]; out[4] = x[1]; out[8] = x[2];
  out[1] = y[0]; out[5] = y[1]; out[9] = y[2];
  out[2] = z[0]; out[6] = z[1]; out[10] = z[2];
  out[12] = -dot3(x, eye);
  out[13] = -dot3(y, eye);
  out[14] = -dot3(z, eye);
  return out;
}

export function mat4Translate(x, y, z) {
  const out = mat4Identity();
  out[12] = x; out[13] = y; out[14] = z;
  return out;
}

export function mat4RotateX(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const out = mat4Identity();
  out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
  return out;
}

export function mat4RotateY(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const out = mat4Identity();
  out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
  return out;
}

export function mat4RotateZ(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const out = mat4Identity();
  out[0] = c; out[1] = s; out[4] = -s; out[5] = c;
  return out;
}

export function mat4Scale(x, y, z) {
  const out = mat4Identity();
  out[0] = x; out[5] = y; out[10] = z;
  return out;
}

// Compose translate * rotateY * rotateX * rotateZ * scale: the model matrix
// every entity is drawn with.
export function mat4Compose(px, py, pz, rx, ry, rz, sx, sy, sz) {
  let m = mat4Translate(px, py, pz);
  m = mat4Multiply(m, mat4RotateY(ry));
  m = mat4Multiply(m, mat4RotateX(rx));
  m = mat4Multiply(m, mat4RotateZ(rz));
  m = mat4Multiply(m, mat4Scale(sx, sy, sz));
  return m;
}

// The inverse-transpose of the model matrix's upper 3x3, for normals.
export function mat3Normal(m) {
  const a00 = m[0]; const a01 = m[1]; const a02 = m[2];
  const a10 = m[4]; const a11 = m[5]; const a12 = m[6];
  const a20 = m[8]; const a21 = m[9]; const a22 = m[10];
  const det = a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20);
  const inv = det === 0 ? 1 : 1 / det;
  // Cofactor matrix (already the transpose of the inverse's rows we need).
  return new Float32Array([
    (a11 * a22 - a12 * a21) * inv, (a12 * a20 - a10 * a22) * inv, (a10 * a21 - a11 * a20) * inv,
    (a02 * a21 - a01 * a22) * inv, (a00 * a22 - a02 * a20) * inv, (a01 * a20 - a00 * a21) * inv,
    (a01 * a12 - a02 * a11) * inv, (a02 * a10 - a00 * a12) * inv, (a00 * a11 - a01 * a10) * inv,
  ]);
}

export function transformPoint(m, x, y, z) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ];
}

function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function norm3(a) {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}

// ---- shaders and programs -------------------------------------------------

export function createProgram(gl, vertexSource, fragmentSource) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
    }
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`program: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

export function loadTexture(gl, url, onReady) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  // A 1x1 deep-purple placeholder until the image arrives.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([26, 10, 48, 255]));
  const image = new Image();
  image.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    // The painted facade and skyline photos are not power-of-two sized:
    // clamp and skip mipmaps.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (onReady) onReady();
  };
  image.src = url;
  return texture;
}

export function loadTextureRepeat(gl, url, onReady) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 9, 14, 255]));
  const image = new Image();
  image.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    // The road texture is power-of-two sized: it may repeat and mipmap.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (onReady) onReady();
  };
  image.src = url;
  return texture;
}

// A soft radial disc, drawn on a canvas at boot: the glow sprite behind
// engine flames, explosion flashes, bolts and crystal halos.
export function makeGlowTexture(gl) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return texture;
}

// ---- the mesh builder ------------------------------------------------------
// Accumulates transformed primitives into one interleaved vertex array:
// position(3) normal(3) colour(3) emissive(3). Faces are flat-shaded: each
// triangle's vertices all carry the face normal.

const STRIDE = 12;

export class MeshBuilder {
  constructor() {
    this.data = [];
  }

  // Add one triangle from three local points, transformed by `matrix`.
  tri(matrix, normalMatrix, p1, p2, p3, colour, emissive) {
    const a = transformPoint(matrix, p1[0], p1[1], p1[2]);
    const b = transformPoint(matrix, p2[0], p2[1], p2[2]);
    const c = transformPoint(matrix, p3[0], p3[1], p3[2]);
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    void normalMatrix;
    for (const p of [a, b, c]) {
      this.data.push(p[0], p[1], p[2], nx, ny, nz, colour[0], colour[1], colour[2], emissive[0], emissive[1], emissive[2]);
    }
  }

  quad(matrix, p1, p2, p3, p4, colour, emissive) {
    this.tri(matrix, null, p1, p2, p3, colour, emissive);
    this.tri(matrix, null, p1, p3, p4, colour, emissive);
  }

  // A unit box centred on the origin, scaled/rotated by the caller's matrix.
  // Faces are wound so the computed normals point outward.
  box(matrix, colour, emissive = [0, 0, 0]) {
    const h = 0.5;
    const v0 = [-h, -h, -h]; const v1 = [h, -h, -h]; const v2 = [h, h, -h]; const v3 = [-h, h, -h];
    const v4 = [-h, -h, h]; const v5 = [h, -h, h]; const v6 = [h, h, h]; const v7 = [-h, h, h];
    this.quad(matrix, v0, v3, v2, v1, colour, emissive); // -z
    this.quad(matrix, v4, v5, v6, v7, colour, emissive); // +z
    this.quad(matrix, v0, v4, v7, v3, colour, emissive); // -x
    this.quad(matrix, v1, v2, v6, v5, colour, emissive); // +x
    this.quad(matrix, v3, v7, v6, v2, colour, emissive); // +y
    this.quad(matrix, v0, v1, v5, v4, colour, emissive); // -y
  }

  // A tapered tube along z: radiusBottom at z=-0.5, radiusTop at z=+0.5.
  tube(matrix, sides, radiusBottom, radiusTop, colour, emissive = [0, 0, 0], capTop = true, capBottom = true) {
    const ring = (z, r) => {
      const pts = [];
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r, z]);
      }
      return pts;
    };
    const bottom = ring(-0.5, radiusBottom);
    const top = ring(0.5, radiusTop);
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      this.quad(matrix, bottom[i], bottom[j], top[j], top[i], colour, emissive);
    }
    if (capTop) {
      for (let i = 0; i < sides; i += 1) {
        const j = (i + 1) % sides;
        this.tri(matrix, null, [0, 0, 0.5], top[i], top[j], colour, emissive);
      }
    }
    if (capBottom) {
      for (let i = 0; i < sides; i += 1) {
        const j = (i + 1) % sides;
        this.tri(matrix, null, [0, 0, -0.5], bottom[j], bottom[i], colour, emissive);
      }
    }
  }

  cone(matrix, sides, colour, emissive = [0, 0, 0]) {
    this.tube(matrix, sides, 0.5, 0.001, colour, emissive, true, true);
  }

  sphere(matrix, widthSegs, heightSegs, colour, emissive = [0, 0, 0]) {
    const pt = (lon, lat) => {
      const phi = (lat / heightSegs) * Math.PI - Math.PI / 2;
      const theta = (lon / widthSegs) * Math.PI * 2;
      return [Math.cos(phi) * Math.cos(theta) * 0.5, Math.sin(phi) * 0.5, Math.cos(phi) * Math.sin(theta) * 0.5];
    };
    for (let i = 0; i < widthSegs; i += 1) {
      for (let j = 0; j < heightSegs; j += 1) {
        this.quad(matrix, pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), colour, emissive);
      }
    }
  }

  octahedron(matrix, colour, emissive = [0, 0, 0]) {
    const top = [0, 0.5, 0];
    const bottom = [0, -0.5, 0];
    const ring = [[0.5, 0, 0], [0, 0, 0.5], [-0.5, 0, 0], [0, 0, -0.5]];
    for (let i = 0; i < 4; i += 1) {
      const j = (i + 1) % 4;
      this.tri(matrix, null, top, ring[j], ring[i], colour, emissive);
      this.tri(matrix, null, bottom, ring[i], ring[j], colour, emissive);
    }
  }

  // A wedge: full height at the rear (+z), sloping down to the bottom edge
  // at the front (-z) — a ship's nose or a wing root.
  wedge(matrix, colour, emissive = [0, 0, 0]) {
    const h = 0.5;
    const a = [-h, -h, -h]; const b = [h, -h, -h]; const c = [h, -h, h]; const d = [-h, -h, h];
    const e = [-h, h, h]; const f = [h, h, h];
    this.quad(matrix, a, b, c, d, colour, emissive); // bottom
    this.quad(matrix, d, c, f, e, colour, emissive); // rear
    this.quad(matrix, b, a, e, f, colour, emissive); // sloped top
    this.tri(matrix, null, a, d, e, colour, emissive); // left
    this.tri(matrix, null, b, f, c, colour, emissive); // right
  }

  // A lofted body: a series of cross-sections along z, each a rectangle
  // { z, w (half width), yb (bottom), yt (top) }, stitched into a closed
  // solid with end caps. This is how a car body gets its shape — a low
  // nose, swelling fenders, a pinched tail — instead of a plain box.
  // Stations run front (-z) to rear (+z); windings face outward.
  loft(matrix, stations, colour, emissive = [0, 0, 0]) {
    const s = stations;
    for (let i = 0; i + 1 < s.length; i += 1) {
      const a = s[i];
      const b = s[i + 1];
      // Top.
      this.quad(matrix, [-a.w, a.yt, a.z], [-b.w, b.yt, b.z], [b.w, b.yt, b.z], [a.w, a.yt, a.z], colour, emissive);
      // Bottom.
      this.quad(matrix, [-a.w, a.yb, a.z], [a.w, a.yb, a.z], [b.w, b.yb, b.z], [-b.w, b.yb, b.z], colour, emissive);
      // Right (+x).
      this.quad(matrix, [a.w, a.yb, a.z], [a.w, a.yt, a.z], [b.w, b.yt, b.z], [b.w, b.yb, b.z], colour, emissive);
      // Left (-x).
      this.quad(matrix, [-a.w, a.yb, a.z], [-b.w, b.yb, b.z], [-b.w, b.yt, b.z], [-a.w, a.yt, a.z], colour, emissive);
    }
    const f = s[0];
    const r = s[s.length - 1];
    // Front cap (-z) and rear cap (+z).
    this.quad(matrix, [-f.w, f.yb, f.z], [-f.w, f.yt, f.z], [f.w, f.yt, f.z], [f.w, f.yb, f.z], colour, emissive);
    this.quad(matrix, [-r.w, r.yb, r.z], [r.w, r.yb, r.z], [r.w, r.yt, r.z], [-r.w, r.yt, r.z], colour, emissive);
  }

  build(gl) {
    const array = new Float32Array(this.data);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
    return { buffer, count: array.length / STRIDE, stride: STRIDE };
  }

  // Upload into a caller-owned buffer for per-frame geometry (road
  // furniture, lamp posts, dashes): returns the vertex count to draw.
  buildInto(gl, buffer) {
    const array = new Float32Array(this.data);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.DYNAMIC_DRAW);
    return array.length / STRIDE;
  }

  clear() {
    this.data = [];
  }
}

// A local transform for one primitive inside a model: position, euler
// rotation (radians) and scale, applied to the unit primitive.
export function place(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return mat4Compose(x, y, z, rx, ry, rz, sx, sy, sz);
}

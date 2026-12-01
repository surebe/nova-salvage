// NOVA SALVAGE — render.js
// Everything the eye sees: the collapsing starfield, the skiff and the
// enemies (painted sprites, one shared style for the whole game), the
// particles, and the HUD —
// SCORE big at top centre, WAVE top left, LIVES as hearts top right, the
// multiplier under the score, the boss bar, and the title / pause /
// game-over screens. The HUD is drawn large on purpose: it must still read
// when the screenshot is shrunk to a contact-sheet cell.

import { CONFIG, PALETTE, VIEW, clamp, mulberry32 } from './config.js';

const FONT = '"Arial Black", "Segoe UI", Arial, sans-serif';
const FONT_TEXT = '"Segoe UI", Arial, sans-serif';

// Painted sprites: every ship is a rendered 3D model cut out on
// transparency, one shared style for the whole game. They load from
// game/sprites/; the code-drawn shapes stay as the fallback until a
// sprite has loaded, so the first frame never waits on the network.
const SPRITE_FILES = {
  player: 'sprites/player.webp',
  drifter: 'sprites/drifter.webp',
  dart: 'sprites/dart.webp',
  weaver: 'sprites/weaver.webp',
  splitter: 'sprites/splitter.webp',
  minelayer: 'sprites/minelayer.webp',
  bulwark: 'sprites/bulwark.webp',
  core: 'sprites/core.webp',
  nebula: 'sprites/nebula.jpg',
};
const SPRITES = {};
for (const [name, src] of Object.entries(SPRITE_FILES)) {
  const img = new Image();
  img.src = src;
  SPRITES[name] = img;
}
export function spritesReady() {
  return Object.values(SPRITES).every((img) => img.complete && img.naturalWidth > 0);
}
// Draw a sprite centred on the origin, nose up in its own frame, rotated
// so the nose points along `angle` (canvas angle, 0 = +x).
function drawSpriteImg(ctx, name, angle, height) {
  const img = SPRITES[name];
  if (!img || !img.complete || !img.naturalWidth) return false;
  const w = (height * img.naturalWidth) / img.naturalHeight;
  ctx.save();
  ctx.rotate(angle + Math.PI / 2);
  ctx.drawImage(img, -w / 2, -height / 2, w, height);
  ctx.restore();
  return true;
}

// --- background -----------------------------------------------------------

export function createStarfield(seed = 1337) {
  const rng = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 190; i += 1) {
    stars.push({
      x: rng() * VIEW.width,
      y: rng() * VIEW.height,
      r: 0.6 + rng() * 1.8,
      phase: rng() * Math.PI * 2,
      speed: 0.5 + rng() * 1.5,
    });
  }
  const nebulae = [];
  const colors = [PALETTE.nebulaA, PALETTE.nebulaB, PALETTE.nebulaC];
  for (let i = 0; i < 5; i += 1) {
    nebulae.push({
      x: rng() * VIEW.width,
      y: rng() * VIEW.height,
      r: 180 + rng() * 260,
      color: colors[i % colors.length],
    });
  }
  // Pre-render the static backdrop once; stars twinkle on top each frame.
  const backdrop = document.createElement('canvas');
  backdrop.width = VIEW.width;
  backdrop.height = VIEW.height;
  const b = backdrop.getContext('2d');
  const gradient = b.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, PALETTE.bgDeep);
  gradient.addColorStop(0.55, PALETTE.bgMid);
  gradient.addColorStop(1, PALETTE.bgDeep);
  b.fillStyle = gradient;
  b.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const nebula of nebulae) {
    const radial = b.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
    radial.addColorStop(0, nebula.color + '55');
    radial.addColorStop(1, nebula.color + '00');
    b.fillStyle = radial;
    b.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
  }
  // A dying star glows at the far edge of the arena.
  const sun = b.createRadialGradient(1140, 90, 0, 1140, 90, 260);
  sun.addColorStop(0, 'rgba(255, 214, 90, 0.28)');
  sun.addColorStop(0.4, 'rgba(255, 120, 60, 0.10)');
  sun.addColorStop(1, 'rgba(255, 120, 60, 0)');
  b.fillStyle = sun;
  b.fillRect(880, -170, 520, 520);
  return { stars, backdrop };
}

function drawBackground(ctx, game) {
  // The painted nebula replaces the code-drawn gradient once it has
  // loaded; the twinkling stars still play on top of it.
  if (SPRITES.nebula.complete && SPRITES.nebula.naturalWidth) {
    ctx.drawImage(SPRITES.nebula, 0, 0, VIEW.width, VIEW.height);
  } else {
    ctx.drawImage(game.starfield.backdrop, 0, 0);
  }
  for (const star of game.starfield.stars) {
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(game.time * star.speed + star.phase));
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = '#dfeaff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Faint arena border so the playfield reads as a bounded salvage zone.
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, VIEW.width - 20, VIEW.height - 20);
}

// --- entities -------------------------------------------------------------

function drawPlayer(ctx, player, time) {
  ctx.save();
  ctx.translate(player.x, player.y);
  // Engine flame, flickering with thrust, at the rear under the ship.
  const flame = 14 + Math.sin(time * 40) * 4 + (player.thrust ? 8 : 0);
  ctx.save();
  ctx.rotate(player.angle + Math.PI / 2);
  const flameGradient = ctx.createLinearGradient(0, 30, 0, 30 + flame);
  flameGradient.addColorStop(0, 'rgba(255, 190, 80, 0.95)');
  flameGradient.addColorStop(1, 'rgba(255, 80, 40, 0)');
  ctx.fillStyle = flameGradient;
  ctx.beginPath();
  ctx.moveTo(-5, 30);
  ctx.lineTo(0, 30 + flame);
  ctx.lineTo(5, 30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // The painted salvage skiff; the code-drawn hull stays as the fallback
  // until the sprite has loaded.
  if (!drawSpriteImg(ctx, 'player', player.angle, 72)) {
    ctx.save();
    ctx.rotate(player.angle);
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -13);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-16, 6);
    ctx.lineTo(-10, 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.playerDark;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -13);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eafff5';
    ctx.beginPath();
    ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Shield ring while invulnerable: blink so the player knows they are safe.
  if (player.invulnerable > 0 && Math.floor(time * 10) % 2 === 0) {
    ctx.strokeStyle = 'rgba(125, 255, 206, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 9, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDrifter(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  // Painted diamond hunter (minis use the same sprite, smaller).
  if (drawSpriteImg(ctx, 'drifter', e.t * 0.8, e.radius * 2.8)) { ctx.restore(); return; }
  ctx.rotate(e.t * 0.8);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? e.radius + 6 : e.radius - 3;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b0d05';
  ctx.beginPath();
  ctx.arc(0, 0, e.radius * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDart(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  const telegraphing = e.state === 'telegraph';
  // Painted needle; the telegraph aim line still draws over it.
  if (drawSpriteImg(ctx, 'dart', 0, e.radius * 3.4)) {
    if (telegraphing) {
      ctx.strokeStyle = 'rgba(255, 77, 109, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(e.radius, 0);
      ctx.lineTo(140, 0);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    return;
  }
  ctx.fillStyle = telegraphing && Math.floor(e.t * 20) % 2 === 0 ? '#ffffff' : e.color;
  ctx.beginPath();
  ctx.moveTo(e.radius + 10, 0);
  ctx.lineTo(-e.radius, -e.radius * 0.7);
  ctx.lineTo(-e.radius * 0.4, 0);
  ctx.lineTo(-e.radius, e.radius * 0.7);
  ctx.closePath();
  ctx.fill();
  if (telegraphing) {
    // Aim line: the telegraph the player is meant to read.
    ctx.strokeStyle = 'rgba(255, 77, 109, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(e.radius, 0);
    ctx.lineTo(140, 0);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawWeaver(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  // Painted butterfly-wing hunter.
  if (drawSpriteImg(ctx, 'weaver', e.angle, e.radius * 2.8)) { ctx.restore(); return; }
  ctx.rotate(e.angle);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
  // Tail segments trail the head in a sine.
  for (let i = 3; i >= 1; i -= 1) {
    const sway = Math.sin(e.t * 3.2 - i * 0.9) * 10;
    ctx.globalAlpha = 0.55 - i * 0.1;
    ctx.beginPath();
    ctx.arc(-i * 14, sway * 0.5, e.radius - i * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d0533';
  ctx.beginPath();
  ctx.arc(6, -5, 3, 0, Math.PI * 2);
  ctx.arc(6, 5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSplitter(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  // Painted armoured hexagon.
  if (drawSpriteImg(ctx, 'splitter', e.t * 0.5, e.radius * 2.4)) { ctx.restore(); return; }
  ctx.rotate(e.t * 0.5);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const px = Math.cos(angle) * e.radius;
    const py = Math.sin(angle) * e.radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 40, 10, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-e.radius * 0.6, 0);
  ctx.lineTo(e.radius * 0.6, 0);
  ctx.stroke();
  ctx.fillStyle = '#0d2b05';
  ctx.beginPath();
  ctx.arc(-e.radius * 0.35, 0, 4, 0, Math.PI * 2);
  ctx.arc(e.radius * 0.35, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMinelayer(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  // Painted amber mine-layer, bay full of mines.
  if (drawSpriteImg(ctx, 'minelayer', e.t * 0.4, e.radius * 2.6)) { ctx.restore(); return; }
  ctx.rotate(e.t * 0.4);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
  ctx.fillRect(-e.radius * 0.8, -e.radius * 0.8, e.radius * 1.6, e.radius * 1.6);
  ctx.strokeStyle = '#4d2f00';
  ctx.lineWidth = 3;
  ctx.strokeRect(-e.radius * 0.8, -e.radius * 0.8, e.radius * 1.6, e.radius * 1.6);
  ctx.fillStyle = '#4d2f00';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBulwark(ctx, e, time) {
  ctx.save();
  ctx.translate(e.x, e.y);
  // Rotating armour ring.
  ctx.rotate(time * 0.6);
  ctx.strokeStyle = '#8a2438';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, e.radius + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = e.color;
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * (e.radius + 10), Math.sin(angle) * (e.radius + 10), 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(-time * 0.6);
  // Armoured hull: the painted warship, slowly turning; the code-drawn
  // hexagon stays as the fallback until the sprite has loaded.
  if (!drawSpriteImg(ctx, 'bulwark', time * 0.15, e.radius * 2.2)) {
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#3d0a14';
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const px = Math.cos(angle) * e.radius;
      const py = Math.sin(angle) * e.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Molten core: the weak point.
  const pulse = 12 + Math.sin(time * 5) * 3;
  ctx.fillStyle = '#ffd94a';
  ctx.beginPath();
  ctx.arc(0, 0, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(0, 0, pulse * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawEnemy(ctx, e, time) {
  switch (e.type) {
    case 'drifter': case 'mini': drawDrifter(ctx, e); break;
    case 'dart': drawDart(ctx, e); break;
    case 'weaver': drawWeaver(ctx, e); break;
    case 'splitter': drawSplitter(ctx, e); break;
    case 'minelayer': drawMinelayer(ctx, e); break;
    case 'bulwark': drawBulwark(ctx, e, time); break;
    default: drawDrifter(ctx, e); break;
  }
  // Boss HP bar floats over the Bulwark itself as well as in the HUD.
  if (e.type === 'bulwark') {
    const w = 110;
    const ratio = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(e.x - w / 2, e.y - e.radius - 26, w, 9);
    ctx.fillStyle = PALETTE.danger;
    ctx.fillRect(e.x - w / 2, e.y - e.radius - 26, w * ratio, 9);
  }
}

function drawCore(ctx, core) {
  const pulse = 1 + Math.sin(core.t * 5) * 0.12;
  const r = core.radius * pulse;
  ctx.save();
  ctx.translate(core.x, core.y);
  // Painted nova crystal; the code-drawn diamond stays as the fallback.
  if (!drawSpriteImg(ctx, 'core', core.t * 1.5, r * 2.8)) {
    ctx.rotate(core.t * 1.5);
    ctx.shadowColor = PALETTE.coreCyan;
    ctx.shadowBlur = 16;
    ctx.fillStyle = PALETTE.coreCyan;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.75, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.75, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.45);
    ctx.lineTo(r * 0.35, 0);
    ctx.lineTo(0, r * 0.45);
    ctx.lineTo(-r * 0.35, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // A core about to expire blinks so the player hurries.
  if (core.life < 3 && Math.floor(core.t * 6) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(core.x, core.y, r + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawMine(ctx, mine) {
  const blink = mine.armed <= 0 && Math.floor(mine.t * 6) % 2 === 0;
  ctx.save();
  ctx.translate(mine.x, mine.y);
  ctx.fillStyle = blink ? '#ff4d6d' : '#5c5c6e';
  ctx.beginPath();
  ctx.arc(0, 0, mine.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = blink ? '#ffffff' : '#ff4d6d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, mine.radius - 4, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    ctx.strokeStyle = '#c9c9d6';
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * mine.radius, Math.sin(angle) * mine.radius);
    ctx.lineTo(Math.cos(angle) * (mine.radius + 5), Math.sin(angle) * (mine.radius + 5));
    ctx.stroke();
  }
  ctx.restore();
}

function drawBullets(ctx, bullets, friendly) {
  for (const bullet of bullets) {
    ctx.save();
    ctx.translate(bullet.x, bullet.y);
    if (friendly) {
      ctx.rotate(bullet.angle);
      ctx.fillStyle = '#ffe98a';
      ctx.shadowColor = '#ffb84d';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ff4d6d';
      ctx.shadowColor = '#ff4d6d';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloatTexts(ctx, texts) {
  for (const text of texts) {
    ctx.globalAlpha = clamp(text.life / text.maxLife, 0, 1);
    ctx.font = `bold ${text.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = text.color;
    ctx.fillText(text.text, text.x, text.y);
  }
  ctx.globalAlpha = 1;
}

// --- HUD ------------------------------------------------------------------

function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-11, -4, -6, -12, 0, -5);
  ctx.bezierCurveTo(6, -12, 11, -4, 0, 6);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff4d6d' : 'rgba(255, 77, 109, 0.18)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#ff8fa3' : 'rgba(255, 143, 163, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function drawHUD(ctx, game) {
  const director = game.director;
  // SCORE — top centre, the biggest text on the field.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 15px ${FONT_TEXT}`;
  ctx.fillText('S C O R E', VIEW.width / 2, 30);
  ctx.fillStyle = PALETTE.scoreGold;
  ctx.font = `bold 46px ${FONT}`;
  ctx.shadowColor = 'rgba(255, 217, 74, 0.45)';
  ctx.shadowBlur = 12;
  ctx.fillText(game.score.toLocaleString('en-US'), VIEW.width / 2, 72);
  ctx.shadowBlur = 0;
  // Multiplier directly under the score, with a chain timer bar.
  ctx.fillStyle = game.multiplier > 1 ? PALETTE.scoreGold : PALETTE.hudDim;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(`×${game.multiplier}`, VIEW.width / 2, 104);
  if (game.multiplier > 1) {
    const barW = 110;
    const ratio = clamp(game.chainTimer / CONFIG.chainWindowSeconds, 0, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(VIEW.width / 2 - barW / 2, 112, barW, 6);
    ctx.fillStyle = PALETTE.scoreGold;
    ctx.fillRect(VIEW.width / 2 - barW / 2, 112, barW * ratio, 6);
  }
  // WAVE — top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(`WAVE ${director.wave}`, 28, 52);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 16px ${FONT_TEXT}`;
  const left = director.remaining + game.enemies.length;
  ctx.fillText(director.isBetweenWaves ? 'NEXT WAVE INCOMING' : `HOSTILES LEFT ${left}`, 28, 78);
  // LIVES — top right, as hearts.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 15px ${FONT_TEXT}`;
  ctx.fillText('L I V E S', VIEW.width - 28, 30);
  for (let i = 0; i < CONFIG.maxLives; i += 1) {
    drawHeart(ctx, VIEW.width - 40 - i * 36, 56, 26, i < game.player.lives);
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 16px ${FONT_TEXT}`;
  ctx.fillText(`BEST ${game.best.toLocaleString('en-US')}`, VIEW.width - 28, 96);
  // Boss bar — centred under the score while the Bulwark lives.
  if (director.boss) {
    const boss = director.boss;
    const w = 420;
    const ratio = clamp(boss.hp / boss.maxHp, 0, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('— BULWARK —', VIEW.width / 2, 138);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(VIEW.width / 2 - w / 2, 150, w, 12);
    ctx.fillStyle = PALETTE.danger;
    ctx.fillRect(VIEW.width / 2 - w / 2, 150, w * ratio, 12);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(VIEW.width / 2 - w / 2, 150, w, 12);
  }
  // Wave announcement banner.
  if (game.announcement && game.announcement.timer > 0) {
    const alpha = clamp(game.announcement.timer / 0.6, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 54px ${FONT}`;
    ctx.shadowColor = 'rgba(120, 180, 255, 0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText(game.announcement.title, VIEW.width / 2, 300);
    ctx.shadowBlur = 0;
    if (game.announcement.sub) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `bold 22px ${FONT_TEXT}`;
      ctx.fillText(game.announcement.sub, VIEW.width / 2, 336);
    }
    ctx.globalAlpha = 1;
  }
}

// --- screens --------------------------------------------------------------

function dimScreen(ctx, alpha) {
  ctx.fillStyle = `rgba(3, 4, 12, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, game) {
  dimScreen(ctx, 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.scoreGold;
  ctx.font = `bold 92px ${FONT}`;
  ctx.shadowColor = 'rgba(255, 217, 74, 0.5)';
  ctx.shadowBlur = 28;
  ctx.fillText('NOVA SALVAGE', VIEW.width / 2, 210);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 24px ${FONT_TEXT}`;
  ctx.fillText('A collapsing star is throwing off its cores. Grab them. Don\'t get shredded.', VIEW.width / 2, 258);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '20px ' + FONT_TEXT;
  ctx.fillText('WASD / ARROWS — fly      MOUSE — aim      HOLD CLICK / SPACE — fire', VIEW.width / 2, 330);
  ctx.fillText('Chain cores to raise your multiplier up to ×8 — a hit resets it to ×1', VIEW.width / 2, 362);
  ctx.fillText('Graze an enemy up close for a bonus. Every 5th wave the BULWARK comes.', VIEW.width / 2, 394);
  ctx.fillText('P — pause      R — restart      M — mute', VIEW.width / 2, 426);
  if (game.best > 0) {
    ctx.fillStyle = PALETTE.scoreGold;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(`BEST SALVAGE  ${game.best.toLocaleString('en-US')}`, VIEW.width / 2, 478);
  }
  if (Math.floor(game.time * 1.6) % 2 === 0) {
    ctx.fillStyle = PALETTE.player;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText('CLICK  /  ENTER  TO  LAUNCH', VIEW.width / 2, 556);
  }
}

function drawPaused(ctx) {
  dimScreen(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('PAUSED', VIEW.width / 2, 330);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '22px ' + FONT_TEXT;
  ctx.fillText('P to resume  —  R to restart  —  M to mute', VIEW.width / 2, 380);
}

function drawGameOver(ctx, game) {
  dimScreen(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = `bold 68px ${FONT}`;
  ctx.shadowColor = 'rgba(255, 77, 109, 0.5)';
  ctx.shadowBlur = 22;
  ctx.fillText('RUN OVER', VIEW.width / 2, 168);
  ctx.shadowBlur = 0;
  // The death banner: a clear reason for every death.
  ctx.fillStyle = '#ffb3c0';
  ctx.font = `bold 28px ${FONT}`;
  ctx.fillText(`${game.deathReason} — WAVE ${game.deathWave}`, VIEW.width / 2, 216);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 18px ${FONT_TEXT}`;
  ctx.fillText('F I N A L   S C O R E', VIEW.width / 2, 288);
  ctx.fillStyle = PALETTE.scoreGold;
  ctx.font = `bold 84px ${FONT}`;
  ctx.shadowColor = 'rgba(255, 217, 74, 0.45)';
  ctx.shadowBlur = 20;
  ctx.fillText(game.finalScore.toLocaleString('en-US'), VIEW.width / 2, 372);
  ctx.shadowBlur = 0;
  // Run stats.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 24px ${FONT_TEXT}`;
  ctx.fillText(
    `WAVE ${game.waveReached}      BEST COMBO ×${game.bestCombo}      CORES ${game.coresCollected}`,
    VIEW.width / 2,
    432,
  );
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '20px ' + FONT_TEXT;
  ctx.fillText(`BEST SALVAGE  ${game.best.toLocaleString('en-US')}`, VIEW.width / 2, 472);
  if (Math.floor(game.time * 1.6) % 2 === 0) {
    ctx.fillStyle = PALETTE.player;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText('PRESS R TO SALVAGE AGAIN', VIEW.width / 2, 552);
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '18px ' + FONT_TEXT;
  ctx.fillText('or click to launch a new run', VIEW.width / 2, 590);
}

// --- top-level draw -------------------------------------------------------

export function drawGame(ctx, game) {
  ctx.save();
  if (game.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  drawBackground(ctx, game);
  for (const core of game.cores) drawCore(ctx, core);
  for (const mine of game.mines) drawMine(ctx, mine);
  for (const enemy of game.enemies) drawEnemy(ctx, enemy, game.time);
  if (game.state === 'playing' || game.state === 'paused') drawPlayer(ctx, game.player, game.time);
  drawBullets(ctx, game.bullets, true);
  drawBullets(ctx, game.enemyBullets, false);
  drawParticles(ctx, game.particles);
  drawFloatTexts(ctx, game.texts);
  ctx.restore();

  // Hit flash tints the whole frame red for a beat.
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255, 40, 70, ${game.flash * 0.28})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  if (game.state === 'playing' || game.state === 'paused') drawHUD(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  if (game.state === 'paused') drawPaused(ctx);
  if (game.state === 'gameover') drawGameOver(ctx, game);
}

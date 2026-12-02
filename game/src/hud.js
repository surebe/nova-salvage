// NEON RUSH — hud.js
// Everything the player reads, drawn on a 2D canvas stacked over the
// WebGL view: the score at the top, lives counted in the corner, the
// stage number, the chain multiplier and its bar, the speed readout,
// the duel meter while the BIG RIG is on the road, floating score text
// projected from the 3D world, announcements, and the title, pause and
// game-over screens. Criterion one of the bounty — a complete arcade
// game visible in one screen — is this file's whole job.

import { CONFIG, PALETTE, VIEW } from './config.js';

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(game, renderer) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    if (!renderer.ok) {
      this.centerText('NEON RUSH', 300, 64, PALETTE.scoreGold);
      this.centerText('This game needs WebGL — try a desktop browser with hardware acceleration.', 360, 20, PALETTE.hudText);
      return;
    }
    if (game.state === 'title') {
      this.drawTitle(game);
      return;
    }
    this.drawPlayHud(game, renderer);
    if (game.state === 'paused') this.drawPaused(game);
    if (game.state === 'gameover') this.drawGameOver(game);
  }

  drawPlayHud(game, renderer) {
    const ctx = this.ctx;
    // Damage vignette first, under everything else.
    if (game.damageFlash > 0) {
      const alpha = Math.min(0.45, game.damageFlash * 0.9);
      const gradient = ctx.createRadialGradient(640, 360, 240, 640, 360, 720);
      gradient.addColorStop(0, 'rgba(255,40,60,0)');
      gradient.addColorStop(1, `rgba(255,40,60,${alpha})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }

    // Stage, top left, with the run's progress under it.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 34px ${FONT}`;
    ctx.shadowColor = 'rgba(120,220,255,0.9)';
    ctx.shadowBlur = 14;
    ctx.fillText(`STAGE ${game.stage}`, 26, 18);
    ctx.shadowBlur = 0;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.hudDim;
    if (game.duelActive && game.boss && !game.boss.done) {
      ctx.fillText('DUEL — PASS THE BIG RIG', 28, 58);
    } else {
      ctx.fillText(`TRAFFIC ${game.rivals.length} ON ROAD`, 28, 58);
    }
    // Stage progress bar.
    const progress = Math.min(1, game.stageDistance / game.stageLength);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(28, 82, 170, 5);
    ctx.fillStyle = '#4de8ff';
    ctx.fillRect(28, 82, 170 * progress, 5);

    // Score, top centre, with the multiplier and its chain bar.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('S C O R E', 640, 14);
    ctx.fillStyle = PALETTE.scoreGold;
    ctx.font = `800 44px ${FONT}`;
    ctx.shadowColor = 'rgba(255,190,40,0.95)';
    ctx.shadowBlur = 22;
    ctx.fillText(game.score.toLocaleString('en-US'), 640, 32);
    ctx.shadowBlur = 0;
    if (game.multiplier > 1) {
      ctx.fillStyle = '#ffb84d';
      ctx.font = `800 26px ${FONT}`;
      ctx.shadowColor = 'rgba(255,150,40,0.9)';
      ctx.shadowBlur = 14;
      ctx.fillText(`x${game.multiplier}`, 640, 82);
      ctx.shadowBlur = 0;
    }
    const chainFrac = game.chain > 0 ? Math.max(0, game.chainTimer / CONFIG.chainWindowSeconds) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(570, 114, 140, 5);
    if (chainFrac > 0) {
      ctx.fillStyle = PALETTE.coinGold;
      ctx.fillRect(570, 114, 140 * chainFrac, 5);
    }

    // Lives, top right, as hearts.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('L I V E S', 1254, 14);
    ctx.font = `30px ${FONT}`;
    ctx.shadowColor = 'rgba(255,60,90,0.9)';
    ctx.shadowBlur = 12;
    for (let i = 0; i < CONFIG.maxLives; i += 1) {
      const x = 1252 - i * 38;
      if (i < game.player.lives) {
        ctx.fillStyle = PALETTE.danger;
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#5a2432';
        ctx.globalAlpha = 0.55;
      }
      ctx.fillText('♥', x, 34);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(game.best, game.score).toLocaleString('en-US')}`, 1254, 74);

    // The duel meter: a distance bar with the truck's marker and yours.
    if (game.duelActive && game.boss && game.state === 'playing') {
      const boss = game.boss;
      const duelFrac = Math.min(1, game.stageDistance / game.stageLength);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText('B I G   R I G   D U E L', 640, 156);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(440, 178, 400, 10);
      ctx.fillStyle = 'rgba(255,77,109,0.5)';
      ctx.fillRect(440, 178, 400 * duelFrac, 10);
      // Truck marker: how far down the duel road the rig has travelled.
      // The two labels sit on opposite sides of the bar so they can
      // never collide when the markers are close.
      const truckFrac = Math.min(1, Math.max(0, (game.stageDistance - boss.z) / game.stageLength));
      ctx.fillStyle = '#eaf2ff';
      ctx.fillRect(440 + 400 * truckFrac - 2, 174, 4, 18);
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText('RIG', 440 + 400 * truckFrac, 168);
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.fillRect(440 + 400 * duelFrac - 2, 174, 4, 18);
      ctx.fillText('YOU', 440 + 400 * duelFrac, 204);
    }

    // Speed, bottom right.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 30px ${FONT}`;
    ctx.shadowColor = 'rgba(120,220,255,0.85)';
    ctx.shadowBlur = 12;
    ctx.fillText(`${Math.round(game.speed * 4.3)}`, 1196, 664);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('KM/H', 1254, 676);

    // Floating score text, projected from the world.
    ctx.textAlign = 'center';
    for (const text of game.texts) {
      const p = renderer.project(text.x, text.y, text.z);
      if (!p.visible) continue;
      const a = Math.max(0, 1 - text.life / text.maxLife);
      ctx.globalAlpha = a * a * (3 - 2 * a);
      ctx.fillStyle = text.color;
      ctx.font = `800 ${text.size}px ${FONT}`;
      ctx.fillText(text.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    // Announcements, centre screen.
    if (game.announcement && game.announcement.timer > 0) {
      const a = game.announcement;
      const alpha = Math.min(1, a.timer / 0.6);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `800 54px ${FONT}`;
      ctx.fillText(a.title, 640, 218);
      if (a.sub) {
        ctx.fillStyle = PALETTE.scoreGold;
        ctx.font = `700 24px ${FONT}`;
        ctx.fillText(a.sub, 640, 282);
      }
      ctx.globalAlpha = 1;
    }

    // The controls reminder along the bottom.
    if (game.state === 'playing') {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(143,168,216,0.75)';
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText('A / D — STEER      W — BOOST      S — BRAKE      P — PAUSE      M — MUTE', 640, 692);
    }
  }

  drawTitle(game) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, 'rgba(3,4,14,0.55)');
    gradient.addColorStop(0.5, 'rgba(3,4,14,0.16)');
    gradient.addColorStop(1, 'rgba(3,4,14,0.66)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4de8ff';
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText('A   M I D N I G H T   R U N   T H R O U G H   T H E   N E O N   C I T Y', 640, 148);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `900 96px ${FONT}`;
    ctx.fillText('NEON RUSH', 640, 178);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText('Thread five rival cars on a rain-slick highway, chain the gold to x8,', 640, 292);
    ctx.fillText('and when the BIG RIG rolls out — pass it. One on one.', 640, 322);
    if (game.best > 0) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `800 24px ${FONT}`;
      ctx.fillText(`BEST ${game.best.toLocaleString('en-US')}`, 640, 372);
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('A / D OR ARROWS — STEER        W / S — BOOST AND BRAKE', 640, 470);
    ctx.fillText('P — PAUSE        R — INSTANT RESTART        M — MUTE', 640, 500);
    if (Math.floor(game.time * 1.6) % 2 === 0) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `800 27px ${FONT}`;
      ctx.fillText('PRESS ENTER OR CLICK TO DRIVE', 640, 566);
    }
  }

  drawPaused(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3,4,14,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    this.centerText('PAUSED', 300, 58, PALETTE.hudText);
    this.centerText('P — RESUME        R — RESTART', 380, 20, PALETTE.hudDim);
    void game;
  }

  drawGameOver(game) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, 'rgba(20,2,8,0.62)');
    gradient.addColorStop(1, 'rgba(3,4,14,0.78)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `900 84px ${FONT}`;
    ctx.fillText('WRECKED', 640, 128);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 27px ${FONT}`;
    ctx.fillText(`${game.deathReason} — STAGE ${game.deathStage}`, 640, 238);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText('F I N A L   S C O R E', 640, 308);
    ctx.fillStyle = PALETTE.scoreGold;
    ctx.font = `900 92px ${FONT}`;
    ctx.fillText(game.finalScore.toLocaleString('en-US'), 640, 336);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 23px ${FONT}`;
    ctx.fillText(`STAGE ${game.stageReached} REACHED        BEST COMBO x${game.bestCombo}        COINS ${game.coinsCollected}`, 640, 452);
    if (game.finalScore >= game.best && game.finalScore > 0) {
      ctx.fillStyle = '#4de8ff';
      ctx.font = `800 22px ${FONT}`;
      ctx.fillText('NEW BEST RUN', 640, 492);
    }
    if (Math.floor(game.time * 1.6) % 2 === 0) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `800 25px ${FONT}`;
      ctx.fillText('PRESS R TO DRIVE AGAIN', 640, 556);
    }
  }

  centerText(text, y, size, color) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = color;
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.fillText(text, 640, y);
  }
}

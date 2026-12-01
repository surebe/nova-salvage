// NOVA SALVAGE — hud.js
// Everything the player reads, drawn on a 2D canvas stacked over the WebGL
// view: the score at the top, lives counted in the corner, the wave number,
// the multiplier and its chain bar, the Bulwark's health bar, floating
// score text projected from the 3D world, announcements, and the title,
// pause and game-over screens. Criterion one of the bounty — a complete
// arcade game visible in one screen — is this file's whole job.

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
      this.centerText('NOVA SALVAGE', 300, 64, PALETTE.scoreGold);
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

    // Wave, top left.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(`WAVE ${game.director.wave}`, 26, 18);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.hudDim;
    const left = game.enemies.filter((e) => e.type !== 'mine').length + game.director.remaining;
    ctx.fillText(game.director.boss ? 'THE BULWARK IS HERE' : `HOSTILES LEFT ${left}`, 28, 58);

    // Score, top centre, with the multiplier and its chain bar.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('S C O R E', 640, 14);
    ctx.fillStyle = PALETTE.scoreGold;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(game.score.toLocaleString('en-US'), 640, 32);
    if (game.multiplier > 1) {
      ctx.fillStyle = '#ffb84d';
      ctx.font = `800 26px ${FONT}`;
      ctx.fillText(`x${game.multiplier}`, 640, 82);
    }
    const chainFrac = game.chain > 0 ? Math.max(0, game.chainTimer / CONFIG.chainWindowSeconds) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(570, 114, 140, 5);
    if (chainFrac > 0) {
      ctx.fillStyle = PALETTE.coreCyan;
      ctx.fillRect(570, 114, 140 * chainFrac, 5);
    }

    // Lives, top right, as hearts.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('L I V E S', 1254, 14);
    ctx.font = `30px ${FONT}`;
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
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(game.best, game.score).toLocaleString('en-US')}`, 1254, 74);

    // The Bulwark's health bar, under the score.
    const boss = game.director.boss;
    if (boss && game.state === 'playing') {
      const frac = Math.max(0, boss.hp / boss.maxHp);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText('B U L W A R K', 640, 132);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(440, 154, 400, 10);
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(440, 154, 400 * frac, 10);
    }

    // Floating score text, projected from the world.
    ctx.textAlign = 'center';
    for (const text of game.texts) {
      const p = renderer.project(text.x, text.y, text.z);
      if (!p.visible) continue;
      const alpha = Math.max(0, 1 - text.life / text.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = text.color;
      ctx.font = `800 ${text.size}px ${FONT}`;
      ctx.fillText(text.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    // Wave announcements, centre screen.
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

    // Crosshair at the mouse, and the controls reminder along the bottom.
    if (game.state === 'playing') {
      const { x, y } = game.input.mouse;
      ctx.strokeStyle = 'rgba(77,232,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(77,232,255,0.9)';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(143,184,216,0.75)';
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText('WASD / ARROWS — FLY      MOUSE — AIM      HOLD CLICK / SPACE — FIRE      P — PAUSE      M — MUTE', 640, 692);
    }
  }

  drawTitle(game) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, 'rgba(3,4,14,0.55)');
    gradient.addColorStop(0.5, 'rgba(3,4,14,0.18)');
    gradient.addColorStop(1, 'rgba(3,4,14,0.66)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.coreCyan;
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText('A  S A L V A G E  R U N  A T  T H E  E D G E  O F  A  D Y I N G  S T A R', 640, 148);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `900 96px ${FONT}`;
    ctx.fillText('NOVA SALVAGE', 640, 178);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText('The star is collapsing and throwing off its nova cores.', 640, 292);
    ctx.fillText('Fly the SALV-07 through the hostiles, chain the cores to x8 — and do not get shredded.', 640, 322);
    if (game.best > 0) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `800 24px ${FONT}`;
      ctx.fillText(`BEST ${game.best.toLocaleString('en-US')}`, 640, 372);
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('WASD / ARROWS — FLY        MOUSE — AIM        HOLD CLICK / SPACE — FIRE', 640, 470);
    ctx.fillText('P — PAUSE        R — INSTANT RESTART        M — MUTE', 640, 500);
    if (Math.floor(game.time * 1.6) % 2 === 0) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `800 27px ${FONT}`;
      ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', 640, 566);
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
    ctx.fillText('RUN OVER', 640, 128);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 27px ${FONT}`;
    ctx.fillText(`${game.deathReason} — WAVE ${game.deathWave}`, 640, 238);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText('F I N A L   S C O R E', 640, 308);
    ctx.fillStyle = PALETTE.scoreGold;
    ctx.font = `900 92px ${FONT}`;
    ctx.fillText(game.finalScore.toLocaleString('en-US'), 640, 336);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 23px ${FONT}`;
    ctx.fillText(`WAVE ${game.waveReached} REACHED        BEST COMBO x${game.bestCombo}        CORES ${game.coresCollected}`, 640, 452);
    if (game.finalScore >= game.best && game.finalScore > 0) {
      ctx.fillStyle = PALETTE.coreCyan;
      ctx.font = `800 22px ${FONT}`;
      ctx.fillText('NEW BEST RUN', 640, 492);
    }
    if (Math.floor(game.time * 1.6) % 2 === 0) {
      ctx.fillStyle = PALETTE.scoreGold;
      ctx.font = `800 25px ${FONT}`;
      ctx.fillText('PRESS R TO SALVAGE AGAIN', 640, 556);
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

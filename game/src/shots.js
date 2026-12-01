// NOVA SALVAGE — shots.js
// Staged screenshot scenes for ?shot=cover|action|boss|gameover&seed=N.
// Each scene builds a fixed, busy, good-looking frame from a seeded RNG so
// the screenshots are reproducible: the cover is a mid-action wave 3, the
// action shot is heavy combat at ×4, the boss shot is the Bulwark fight on
// wave 5, and the game-over shot is the end screen with a real final score.

import { CONFIG, VIEW, mulberry32 } from './config.js';
import { createBullet, createCore, createEnemy, createFloatText, createParticle } from './entities.js';

function placeEnemies(game, rng, specs) {
  for (const [type, x, y] of specs) {
    const enemy = createEnemy(type, x, y, game.director.wave, rng);
    enemy.t = rng() * Math.PI * 2;
    game.enemies.push(enemy);
  }
}

function scatterCores(game, rng, points) {
  for (const [x, y] of points) game.cores.push(createCore(x, y));
}

export function stageShotScene(game, mode, seed) {
  const rng = mulberry32(seed);
  game.resetRun();
  game.state = 'playing';
  game.best = 12480;
  // The clock is frozen in shot mode, so pin it where every blinking cue
  // (PRESS R, CLICK TO LAUNCH) is in its visible phase.
  game.time = 0;

  if (mode === 'cover') {
    // Wave 3, mid-action: full HUD, multiplier ×4, cores in an arc, a mixed
    // pack closing in, player bullets already flying.
    game.director.wave = 3;
    game.score = 2450;
    game.chain = 4;
    game.multiplier = 4;
    game.chainTimer = CONFIG.chainWindowSeconds * 0.7;
    game.player.x = 640;
    game.player.y = 480;
    game.player.angle = -Math.PI / 3;
    placeEnemies(game, rng, [
      ['drifter', 420, 200],
      ['drifter', 860, 180],
      ['dart', 980, 330],
      ['dart', 300, 360],
      ['weaver', 700, 150],
      ['weaver', 520, 300],
      ['splitter', 1080, 470],
    ]);
    scatterCores(game, rng, [[560, 380], [620, 330], [700, 300], [780, 340], [840, 400], [480, 430]]);
    game.bullets.push(
      createBullet(660, 460, -Math.PI / 3, true),
      createBullet(655, 470, -Math.PI / 3 - 0.12, true),
      createBullet(650, 480, -Math.PI / 3 + 0.12, true),
    );
    game.particles.push(...createParticle(420, 200, '#ff8a5c', 10, 180, 0.7));
    game.texts.push(createFloatText(700, 280, '+200', '#ffd94a', 22));
    game.texts.push(createFloatText(560, 360, 'GRAZE +100', '#4de8ff', 20));
    game.announce('WAVE 3', '');
    game.announcement.timer = 0.5;
  } else if (mode === 'action') {
    // Wave 4, heavy combat: two lives left, ×4, explosions mid-burst.
    game.director.wave = 4;
    game.score = 5870;
    game.chain = 5;
    game.multiplier = 4;
    game.chainTimer = CONFIG.chainWindowSeconds * 0.55;
    game.player.lives = 2;
    game.player.x = 600;
    game.player.y = 520;
    game.player.angle = -Math.PI / 2;
    placeEnemies(game, rng, [
      ['drifter', 380, 220],
      ['drifter', 900, 240],
      ['dart', 1020, 420],
      ['dart', 240, 300],
      ['weaver', 640, 160],
      ['weaver', 820, 380],
      ['splitter', 460, 420],
      ['minelayer', 1080, 180],
    ]);
    scatterCores(game, rng, [[540, 420], [700, 430], [760, 360], [480, 500]]);
    game.bullets.push(
      createBullet(610, 500, -Math.PI / 2, true),
      createBullet(600, 510, -Math.PI / 2 - 0.15, true),
      createBullet(620, 510, -Math.PI / 2 + 0.15, true),
      createBullet(590, 520, -Math.PI / 2 - 0.3, true),
    );
    game.particles.push(...createParticle(380, 220, '#ff8a5c', 16, 260, 0.8));
    game.particles.push(...createParticle(900, 240, '#c77dff', 12, 220, 0.7));
    game.texts.push(createFloatText(380, 190, '+400', '#ffd94a', 24));
    game.texts.push(createFloatText(900, 210, '+100', '#ffd94a', 20));
  } else if (mode === 'boss') {
    // Wave 5: the Bulwark, hurt to just over half, minions around it, a
    // radial burst the player is slipping between.
    game.director.wave = 5;
    game.score = 9120;
    game.chain = 6;
    game.multiplier = 6;
    game.chainTimer = CONFIG.chainWindowSeconds * 0.8;
    game.player.x = 640;
    game.player.y = 580;
    game.player.angle = -Math.PI / 2;
    const boss = createEnemy('bulwark', 640, 210, 5, rng);
    boss.hp = 34;
    boss.fireTimer = 2.2;
    game.enemies.push(boss);
    game.director.boss = boss;
    placeEnemies(game, rng, [
      ['dart', 300, 300],
      ['dart', 980, 300],
      ['weaver', 460, 180],
      ['weaver', 820, 180],
    ]);
    scatterCores(game, rng, [[560, 480], [720, 480], [640, 420]]);
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 + 0.3;
      game.enemyBullets.push(createBullet(
        640 + Math.cos(angle) * 130,
        210 + Math.sin(angle) * 130,
        angle,
        false,
      ));
    }
    game.bullets.push(
      createBullet(640, 540, -Math.PI / 2, true),
      createBullet(630, 550, -Math.PI / 2 - 0.12, true),
      createBullet(650, 550, -Math.PI / 2 + 0.12, true),
    );
    game.particles.push(...createParticle(640, 210, '#ff4d6d', 10, 150, 0.8));
    game.announce('WAVE 5', 'THE BULWARK APPROACHES');
    game.announcement.timer = 0.5;
  } else if (mode === 'gameover') {
    // The end screen with a real run behind it: final score, wave reached,
    // best combo ×8, cores collected, and the death banner naming the killer.
    game.state = 'gameover';
    game.finalScore = 12480;
    game.score = 12480;
    game.best = 12480;
    game.deathReason = 'SHREDDED BY A DART';
    game.deathWave = 6;
    game.waveReached = 6;
    game.bestCombo = 8;
    game.coresCollected = 37;
    game.director.wave = 6;
    game.player.lives = 0;
    game.player.x = 640;
    game.player.y = 480;
    placeEnemies(game, rng, [
      ['drifter', 300, 220],
      ['dart', 900, 300],
      ['weaver', 1080, 480],
    ]);
    game.particles.push(...createParticle(640, 480, '#7dffce', 26, 300, 1.0));
    game.particles.push(...createParticle(640, 480, '#ff4d6d', 14, 200, 0.9));
  }

  // A couple of fixed frames so particles and bullets sit mid-flight, then
  // the scene is painted and ready. (main.js freezes updates in shot mode.)
  game.advanceShotFrames(3);
  game.shotFrames = 0;
}

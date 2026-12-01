// NEON SWARM — bootstrap: canvas, input, audio, the fixed-step loop, and the
// deterministic `?shot=` scenes the screenshots are taken from.
//   ?shot=menu&seed=1337   title screen
//   ?shot=play&seed=1337   wave 3 mid-fight (360 fixed steps of scripted play)
//   ?shot=boss&seed=1337   wave 4 boss fight (600 fixed steps)
//   ?shot=over&seed=1337   game-over screen with a fixed final score
// In shot mode the game is driven by scripted input and a fixed 1/60 step, so the
// same seed always renders the same frame. In live play the same fixed seed is
// used, so every run is reproducible from the same start.

import { ARENA, FIXED_SEED } from './config.js';
import { Rng } from './rng.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { draw, makeStars } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = ARENA.width;
canvas.height = ARENA.height;

const audio = new AudioEngine();
const input = new Input(canvas);
input.attach();
const game = new Game(audio);
const stars = makeStars(new Rng(FIXED_SEED + 7), 110);
window.__game = game;

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const seed = Number.parseInt(params.get('seed') || String(FIXED_SEED), 10) || FIXED_SEED;

// Scripted pilot for shot mode: circles the arena, always firing, aiming at the
// nearest enemy — deterministic, so the captured frame is rich and repeatable.
function scriptedInput(step) {
  const t = step / 60;
  const cx = ARENA.width / 2;
  const cy = ARENA.height / 2;
  const px = cx + Math.cos(t * 0.9) * 220;
  const py = cy + Math.sin(t * 1.3) * 150;
  // Teleport-free steering: fake the keys by moving the player toward the target.
  const p = game.player;
  const dx = px - p.x;
  const dy = py - p.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = 305;
  p.x = Math.max(14, Math.min(ARENA.width - 14, p.x + (dx / dist) * Math.min(speed / 60, dist)));
  p.y = Math.max(14, Math.min(ARENA.height - 14, p.y + (dy / dist) * Math.min(speed / 60, dist)));
  let aimX = px + 200;
  let aimY = py - 100;
  let best = null;
  let bestD = Infinity;
  for (const e of game.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  if (best) {
    aimX = best.x;
    aimY = best.y;
  }
  // Deterministic aim wobble: the scripted pilot is good, not perfect, so the
  // captured frame keeps enemies, bullets and shards on screen instead of a
  // cleared wave.
  aimX += Math.sin(step * 0.7) * 70;
  aimY += Math.cos(step * 0.5) * 70;
  input.mouse.x = aimX;
  input.mouse.y = aimY;
  input.mouse.down = true;
  return input;
}

function setupShot(mode) {
  if (mode === 'menu') {
    game.state = 'menu';
    game.time = 1.2;
  } else {
    game.rng = new Rng(seed);
    game.reset();
    game.state = 'playing';
    game.waveStartTime = 0;
    if (mode === 'play') {
    game.startWave(6);
    // Shot-only pacing: the whole wave arrives in half the time, so the
    // captured frame shows the swarm at full strength. Gameplay is untouched.
    for (const s of game.spawnQueue) s.at *= 0.5;
    for (let i = 0; i < 480; i++) {
      scriptedInput(i);
      game.updatePlaying(1 / 60, input);
      if (game.state !== 'playing') break;
    }
    game.banner = { text: '', timer: 0 };
  } else if (mode === 'boss') {
    game.startWave(4);
    for (let i = 0; i < 480; i++) {
      scriptedInput(i);
      game.updatePlaying(1 / 60, input);
      if (game.state !== 'playing') break;
    }
    game.banner = { text: '', timer: 0 };
    game.time = Math.max(game.time, 12);
  } else if (mode === 'over') {
    game.startWave(5);
    for (let i = 0; i < 240; i++) {
      scriptedInput(i);
      game.updatePlaying(1 / 60, input);
      if (game.state !== 'playing') break;
    }
    // Force the game-over screen with fixed numbers for the screenshot.
    game.score = 12450;
    game.wave = 5;
    game.kills = 87;
    game.shotsFired = 412;
    game.shotsHit = 268;
    game.lives = 0;
    game.player.alive = false;
    game.best = 12450;
    game.state = 'over';
    game.time = 2.5;
    }
  }
  draw(ctx, game, stars);
  window.__shotReady = true;
}

if (shotMode) {
  setupShot(shotMode);
} else {
  let last = performance.now();
  window.__shotReady = false;
  const loop = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    game.update(dt, input);
    draw(ctx, game, stars);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}


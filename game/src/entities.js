// NEON SWARM — entities: plain data objects plus the functions that move them.
// The game owns the arrays; this file only knows how one thing of each kind behaves.

import { ARENA, ENEMIES, PLAYER } from './config.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fireTimer: 0,
    invuln: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashX: 0,
    dashY: 0,
    shieldUntil: 0,
    rapidUntil: 0,
    spreadUntil: 0,
    magnetUntil: 0,
    alive: true,
  };
}

export function createBullet(x, y, vx, vy, friendly) {
  return { x, y, vx, vy, friendly, radius: friendly ? PLAYER.bulletRadius : 6, dead: false };
}

export function createEnemy(type, x, y, loop, rng) {
  const def = ENEMIES[type];
  const hpBonus = loop > 0 && type !== 'boss' ? loop : 0;
  return {
    type,
    kind: def.kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: def.hp + hpBonus,
    maxHp: def.hp + hpBonus,
    speed: def.speed * (1 + loop * 0.08),
    radius: def.radius,
    color: def.color,
    scoreKey: def.score,
    t: rng.range(0, Math.PI * 2), // behaviour phase (sine wobble, strafe)
    fireTimer: rng.range(1.2, 2.2),
    spawnTimer: 0,
    flash: 0,
    dead: false,
  };
}

export function createShard(x, y, rng) {
  const a = rng.range(0, Math.PI * 2);
  const sp = rng.range(40, 130);
  return {
    x,
    y,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    radius: 6,
    value: 25,
    life: 9,
    dead: false,
  };
}

export function createPowerup(kind, x, y) {
  return { kind, x, y, vx: 0, vy: 26, radius: 13, life: 12, bob: 0, dead: false };
}

export function createParticle(x, y, color, speed, life, size, rng) {
  const a = rng.next() * Math.PI * 2;
  return {
    x,
    y,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    color,
    life,
    maxLife: life,
    size,
  };
}

// Burst of glowing sparks. Takes the game's seeded RNG, so even the particles
// are reproducible: the same seed always renders the same frame.
export function burst(particles, x, y, color, count, speed, rng) {
  for (let i = 0; i < count; i++) {
    particles.push(
      createParticle(x, y, color, speed * (0.3 + rng.next() * 0.7), 0.4 + rng.next() * 0.4, 2 + rng.next() * 3, rng),
    );
  }
}

export function updateBullet(b, dt) {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.x < -20 || b.x > ARENA.width + 20 || b.y < -20 || b.y > ARENA.height + 20) b.dead = true;
}

// One enemy's movement + firing. `fire` is called with (x, y, vx, vy) for enemy shots.
export function updateEnemy(e, dt, player, time, fire) {
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt * 6);
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  if (e.kind === 'chase') {
    e.vx = nx * e.speed;
    e.vy = ny * e.speed;
  } else if (e.kind === 'sine') {
    // Weaves side to side while drifting toward the player.
    const px = -ny;
    const py = nx;
    const wobble = Math.sin(e.t * 5) * e.speed * 0.9;
    e.vx = nx * e.speed * 0.6 + px * wobble;
    e.vy = ny * e.speed * 0.6 + py * wobble;
  } else if (e.kind === 'shooter') {
    // Keeps its distance, strafes, and fires aimed shots.
    const want = 260;
    const toward = dist > want + 30 ? 1 : dist < want - 30 ? -0.6 : 0;
    e.vx = nx * e.speed * toward + -ny * Math.sin(e.t * 1.7) * e.speed * 0.7;
    e.vy = ny * e.speed * toward + nx * Math.sin(e.t * 1.7) * e.speed * 0.7;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0 && dist < 520) {
      e.fireTimer = 1.7;
      fire(e.x, e.y, nx * 230, ny * 230);
    }
  } else if (e.kind === 'split') {
    e.vx = nx * e.speed;
    e.vy = ny * e.speed;
  } else if (e.kind === 'tank') {
    e.vx = nx * e.speed;
    e.vy = ny * e.speed;
  } else if (e.kind === 'boss') {
    // Hovers near the top, strafes, fires radial bursts, and births drones.
    const targetY = 120 + Math.sin(e.t * 0.7) * 40;
    e.vx = Math.sin(e.t * 0.9) * e.speed * 1.4;
    e.vy = (targetY - e.y) * 0.8;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer = 2.1;
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + e.t;
        fire(e.x, e.y, Math.cos(a) * 170, Math.sin(a) * 170);
      }
    }
    e.spawnTimer -= dt;
    if (e.spawnTimer <= 0) {
      e.spawnTimer = 4.5;
      e.queuedDrone = true;
    }
  }

  e.x += e.vx * dt;
  e.y += e.vy * dt;
  // Soft arena bounds: enemies slide along the walls instead of leaving.
  const m = e.radius + 4;
  if (e.x < m) e.x = m;
  if (e.x > ARENA.width - m) e.x = ARENA.width - m;
  if (e.y < m) e.y = m;
  if (e.y > ARENA.height - m) e.y = ARENA.height - m;
}

export function updateShard(s, dt, player, magnet) {
  s.life -= dt;
  if (s.life <= 0) {
    s.dead = true;
    return;
  }
  const dx = player.x - s.x;
  const dy = player.y - s.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (magnet && dist < 260) {
    s.vx += (dx / dist) * 900 * dt;
    s.vy += (dy / dist) * 900 * dt;
  } else {
    s.vx *= 1 - 2.2 * dt;
    s.vy *= 1 - 2.2 * dt;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
}

export function updatePowerup(p, dt) {
  p.life -= dt;
  p.bob += dt;
  p.y += p.vy * dt;
  if (p.y > ARENA.height - p.radius - 6) p.y = ARENA.height - p.radius - 6;
  if (p.life <= 0) p.dead = true;
}

export function updateParticle(p, dt) {
  p.life -= dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.vx *= 1 - 2.5 * dt;
  p.vy *= 1 - 2.5 * dt;
}


// NEON SWARM — the game itself: state machine, scoring, collisions, waves, power-ups.
// Owns every array; entities.js knows how one thing moves, this file knows the rules.

import {
  ARENA,
  COMBO,
  ENEMIES,
  FIXED_SEED,
  PLAYER,
  POWERUP_DROP_CHANCE,
  POWERUPS,
  SCORE,
} from './config.js';
import { Rng } from './rng.js';
import {
  burst,
  createBullet,
  createEnemy,
  createPlayer,
  createPowerup,
  createShard,
  updateBullet,
  updateEnemy,
  updateParticle,
  updatePowerup,
  updateShard,
} from './entities.js';
import { buildSpawnQueue, edgePoint, isBossWave, wavePlan } from './waves.js';

export class Game {
  constructor(audio) {
    this.audio = audio;
    this.rng = new Rng(FIXED_SEED);
    this.best = 0;
    this.reset();
    this.state = 'menu';
  }

  reset() {
    this.score = 0;
    this.lives = PLAYER.maxLives;
    this.wave = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.time = 0;
    this.nextExtraAt = SCORE.extraLifeAt;
    this.player = createPlayer(ARENA.width / 2, ARENA.height / 2 + 80);
    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.shards = [];
    this.powerups = [];
    this.particles = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.banner = { text: '', timer: 0 };
    this.waveclearTimer = 0;
    this.shake = 0;
    this.flash = 0;
    this.pauseCooldown = 0;
    this.muteCooldown = 0;
    this.muted = false;
    this.overArmed = false; // game-over restart needs a fresh click, not a held trigger
    this.boss = null;
  }

  get multiplier() {
    return Math.min(COMBO.maxMultiplier, 1 + Math.floor(this.combo / COMBO.perStep));
  }

  get waveLoop() {
    return wavePlan(this.wave).loop;
  }

  start() {
    this.rng = new Rng(FIXED_SEED);
    this.reset();
    this.state = 'playing';
    this.audio.ensure();
    this.audio.startMusic();
    this.startWave(1);
  }

  startWave(n) {
    this.wave = n;
    this.spawnQueue = buildSpawnQueue(n, this.rng);
    this.spawnTimer = 0;
    this.boss = null;
    this.banner = { text: isBossWave(n) ? `WAVE ${n} — HIVE CARRIER` : `WAVE ${n}`, timer: 2.2 };
    this.audio.waveHorn();
  }

  addScore(base) {
    const pts = base * this.multiplier;
    this.score += pts;
    while (this.score >= this.nextExtraAt) {
      this.nextExtraAt += SCORE.extraLifeAt;
      if (this.lives < 5) {
        this.lives += 1;
        this.banner = { text: 'EXTRA LIFE!', timer: 1.6 };
        this.audio.powerup();
      }
    }
  }

  bumpCombo() {
    this.combo += 1;
    this.comboTimer = COMBO.window;
  }

  dropShards(x, y, count) {
    for (let i = 0; i < count; i++) this.shards.push(createShard(x, y, this.rng));
  }

  dropPowerup(x, y) {
    const kinds = Object.keys(POWERUPS).filter((k) => {
      const def = POWERUPS[k];
      return !def.minWave || this.wave >= def.minWave;
    });
    const total = kinds.reduce((s, k) => s + POWERUPS[k].weight, 0);
    let roll = this.rng.next() * total;
    for (const kind of kinds) {
      roll -= POWERUPS[kind].weight;
      if (roll <= 0) {
        this.powerups.push(createPowerup(kind, x, y));
        return;
      }
    }
  }

  applyPowerup(kind) {
    const def = POWERUPS[kind];
    const p = this.player;
    if (kind === 'bomb') {
      this.useBomb();
      return;
    }
    if (kind === 'life') {
      if (this.lives < 5) this.lives += 1;
      return;
    }
    if (kind === 'rapid') p.rapidUntil = this.time + def.duration;
    if (kind === 'spread') p.spreadUntil = this.time + def.duration;
    if (kind === 'shield') p.shieldUntil = this.time + def.duration;
    if (kind === 'magnet') p.magnetUntil = this.time + def.duration;
    this.audio.powerup();
  }

  useBomb() {
    this.flash = 0.5;
    this.shake = 14;
    this.audio.explode(true);
    for (const e of this.enemies) {
      if (e.type === 'boss') {
        e.hp -= 10;
        e.flash = 0.4;
        if (e.hp <= 0) this.killEnemy(e);
      } else {
        this.killEnemy(e, true);
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  fireWeapons() {
    const p = this.player;
    const interval = p.rapidUntil > this.time ? PLAYER.fireInterval * 0.5 : PLAYER.fireInterval;
    if (p.fireTimer > 0) return;
    p.fireTimer = interval;
    const spread = p.spreadUntil > this.time;
    const angles = spread ? [-0.16, 0, 0.16] : [0];
    for (const off of angles) {
      const a = p.angle + off;
      this.bullets.push(
        createBullet(
          p.x + Math.cos(a) * (PLAYER.radius + 6),
          p.y + Math.sin(a) * (PLAYER.radius + 6),
          Math.cos(a) * PLAYER.bulletSpeed,
          Math.sin(a) * PLAYER.bulletSpeed,
          true,
        ),
      );
    }
    this.shotsFired += angles.length;
    this.audio.shoot();
  }

  killEnemy(e, byBomb) {
    if (e.dead) return;
    e.dead = true;
    this.kills += 1;
    this.bumpCombo();
    this.addScore(SCORE[e.scoreKey] || 100);
    const big = e.type === 'boss';
    burst(this.particles, e.x, e.y, e.color, big ? 60 : 16, big ? 260 : 170, this.rng);
    this.audio.explode(e.type === 'boss' || e.type === 'bulwark');
    if (e.type === 'boss') {
      this.dropShards(e.x, e.y, 10);
      this.dropPowerup(e.x, e.y);
      this.boss = null;
      this.shake = 18;
    } else {
      this.dropShards(e.x, e.y, e.type === 'bulwark' ? 4 : e.type === 'splitter' ? 2 : 1);
      if (!byBomb && this.rng.chance(POWERUP_DROP_CHANCE)) this.dropPowerup(e.x, e.y);
    }
    if (e.type === 'splitter') {
      for (const side of [-1, 1]) {
        const mini = createEnemy('mini', e.x + side * 14, e.y, this.waveLoop, this.rng);
        mini.t = side > 0 ? 0 : Math.PI;
        this.enemies.push(mini);
      }
    }
  }

  damagePlayer() {
    const p = this.player;
    if (p.invuln > 0 || p.dashTimer > 0) return;
    if (p.shieldUntil > this.time) {
      p.shieldUntil = 0;
      p.invuln = 1.0;
      this.audio.hurt();
      burst(this.particles, p.x, p.y, '#4dc3ff', 18, 200,
        this.rng);
      return;
    }
    this.lives -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    p.invuln = PLAYER.invulnTime;
    this.shake = 16;
    this.flash = 0.35;
    burst(this.particles, p.x, p.y, '#00f0ff', 40, 260,
      this.rng);
    this.audio.hurt();
    if (this.lives <= 0) {
      p.alive = false;
      this.state = 'over';
      this.overArmed = false;
      this.audio.stopMusic();
      this.audio.gameOver();
      if (this.score > this.best) this.best = this.score;
    }
  }

  updatePlaying(dt, input) {
    this.time += dt;
    const p = this.player;

    // Pause / mute are edge-triggered with a small cooldown so one press = one toggle.
    this.pauseCooldown = Math.max(0, this.pauseCooldown - dt);
    this.muteCooldown = Math.max(0, this.muteCooldown - dt);
    if (input.consumePause() && this.pauseCooldown <= 0) {
      this.pauseCooldown = 0.3;
      this.state = 'paused';
      return;
    }
    if (input.consumeMute() && this.muteCooldown <= 0) {
      this.muteCooldown = 0.3;
      this.muted = !this.muted;
      this.audio.setMuted(this.muted);
    }

    // --- player movement + dash ---
    const ax = input.axis();
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.fireTimer = Math.max(0, p.fireTimer - dt);
    if (input.consumeDash() && p.dashCooldown <= 0) {
      let dx = ax.x;
      let dy = ax.y;
      if (dx === 0 && dy === 0) {
        dx = Math.cos(p.angle);
        dy = Math.sin(p.angle);
      }
      const len = Math.hypot(dx, dy) || 1;
      p.dashX = dx / len;
      p.dashY = dy / len;
      p.dashTimer = PLAYER.dashTime;
      p.dashCooldown = PLAYER.dashCooldown;
      burst(this.particles, p.x, p.y, '#00f0ff', 10, 120,
        this.rng);
    }
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashX * PLAYER.dashSpeed;
      p.vy = p.dashY * PLAYER.dashSpeed;
    } else {
      p.vx = ax.x * PLAYER.speed;
      p.vy = ax.y * PLAYER.speed;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = Math.max(PLAYER.radius, Math.min(ARENA.width - PLAYER.radius, p.x));
    p.y = Math.max(PLAYER.radius, Math.min(ARENA.height - PLAYER.radius, p.y));

    // Aim at the mouse; fire while held.
    p.angle = Math.atan2(input.mouse.y - p.y, input.mouse.x - p.x);
    if (input.firing) this.fireWeapons();

    // --- spawning ---
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      const alive = this.enemies.length;
      if (this.spawnTimer <= 0 && alive < 26) {
        const next = this.spawnQueue[0];
        // Spawn on the queue's own schedule: `at` is seconds from wave start.
        if (this.time - this.waveStartTime >= next.at) {
          this.spawnQueue.shift();
          this.spawnTimer = 0.12;
          if (next.type === 'boss') {
            const boss = createEnemy('boss', next.x, next.y, this.waveLoop, this.rng);
            this.enemies.push(boss);
            this.boss = boss;
          } else {
            const pt = edgePoint(this.rng);
            this.enemies.push(createEnemy(next.type, pt.x, pt.y, this.waveLoop, this.rng));
          }
        }
      }
    }

    // --- enemies ---
    const fireEnemy = (x, y, vx, vy) => {
      this.enemyBullets.push(createBullet(x, y, vx, vy, false));
      this.audio.enemyShoot();
    };
    for (const e of this.enemies) {
      updateEnemy(e, dt, p, this.time, fireEnemy);
      if (e.queuedDrone) {
        e.queuedDrone = false;
        this.enemies.push(createEnemy('drone', e.x, e.y + 30, this.waveLoop, this.rng));
      }
      if (e.hp <= 0) this.killEnemy(e);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    // --- bullets ---
    for (const b of this.bullets) updateBullet(b, dt);
    for (const b of this.enemyBullets) updateBullet(b, dt);

    // Player bullets vs enemies.
    for (const b of this.bullets) {
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const rr = b.radius + e.radius;
        if (dx * dx + dy * dy < rr * rr) {
          b.dead = true;
          e.hp -= 1;
          e.flash = 0.25;
          this.shotsHit += 1;
          burst(this.particles, b.x, b.y, e.color, 4, 90,
            this.rng);
          if (e.hp <= 0) this.killEnemy(e);
          break;
        }
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead);

    // Enemy bullets vs player.
    for (const b of this.enemyBullets) {
      if (b.dead) continue;
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const rr = b.radius + PLAYER.radius - 2;
      if (dx * dx + dy * dy < rr * rr) {
        b.dead = true;
        this.damagePlayer();
        break;
      }
    }
    this.enemyBullets = this.enemyBullets.filter((b) => !b.dead);

    // Enemies vs player (contact).
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const rr = e.radius + PLAYER.radius - 2;
      if (dx * dx + dy * dy < rr * rr) {
        if (e.type !== 'boss') this.killEnemy(e);
        this.damagePlayer();
        break;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    // --- shards + power-ups ---
    const magnet = p.magnetUntil > this.time;
    for (const s of this.shards) {
      updateShard(s, dt, p, magnet);
      if (s.dead) continue;
      const dx = s.x - p.x;
      const dy = s.y - p.y;
      const rr = PLAYER.pickupRadius + s.radius;
      if (dx * dx + dy * dy < rr * rr) {
        s.dead = true;
        this.addScore(SCORE.shard);
        this.audio.shard();
      }
    }
    this.shards = this.shards.filter((s) => !s.dead);
    for (const pu of this.powerups) {
      updatePowerup(pu, dt);
      if (pu.dead) continue;
      const dx = pu.x - p.x;
      const dy = pu.y - p.y;
      const rr = PLAYER.pickupRadius + pu.radius;
      if (dx * dx + dy * dy < rr * rr) {
        pu.dead = true;
        this.applyPowerup(pu.kind);
      }
    }
    this.powerups = this.powerups.filter((pu) => !pu.dead);

    // --- particles, timers, wave end ---
    for (const pt of this.particles) updateParticle(pt, dt);
    this.particles = this.particles.filter((pt) => pt.life > 0);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    this.banner.timer = Math.max(0, this.banner.timer - dt);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt * 1.6);

    if (this.spawnQueue.length === 0 && this.enemies.length === 0 && this.state === 'playing') {
      this.state = 'waveclear';
      this.waveclearTimer = 2.0;
      this.banner = { text: `WAVE ${this.wave} CLEAR!`, timer: 2.0 };
      this.audio.waveHorn();
    }
  }

  update(dt, input) {
    if (this.state === 'menu') {
      this.time += dt;
      // Drain queued pause/mute presses so a P tapped on the menu cannot
      // pause the game the instant it starts.
      input.consumePause();
      input.consumeMute();
      if (input.down('Enter') || input.mouse.down || input.consumeAnyKey()) {
        this.audio.ensure();
        this.audio.click();
        this.start();
      }
      return;
    }
    if (this.state === 'playing') {
      if (this.waveStartTime === undefined) this.waveStartTime = this.time;
      this.updatePlaying(dt, input);
      return;
    }
    if (this.state === 'waveclear') {
      this.time += dt;
      this.waveclearTimer -= dt;
      for (const pt of this.particles) updateParticle(pt, dt);
      this.particles = this.particles.filter((pt) => pt.life > 0);
      this.banner.timer = Math.max(0, this.banner.timer - dt);
      if (this.waveclearTimer <= 0) {
        this.state = 'playing';
        this.waveStartTime = this.time;
        this.startWave(this.wave + 1);
      }
      return;
    }
    if (this.state === 'paused') {
      this.pauseCooldown = Math.max(0, this.pauseCooldown - dt);
      if (input.consumePause() && this.pauseCooldown <= 0) {
        this.pauseCooldown = 0.3;
        this.state = 'playing';
      }
      return;
    }
    if (this.state === 'over') {
      this.time += dt;
      for (const pt of this.particles) updateParticle(pt, dt);
      this.particles = this.particles.filter((pt) => pt.life > 0);
      // Only a fresh click restarts: a trigger held down while dying must not
      // skip the game-over screen the instant it appears.
      if (!input.mouse.down) this.overArmed = true;
      if (input.down('KeyR') || (input.mouse.down && this.overArmed)) {
        this.audio.click();
        this.start();
      }
    }
  }
}


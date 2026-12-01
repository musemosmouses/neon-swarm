// NEON SWARM — shared tuning: arena, player, enemies, waves, power-ups, scoring.
// Every number lives here so the balance can be tuned without touching game logic.

export const ARENA = { width: 960, height: 640 };

export const PLAYER = {
  radius: 14,
  speed: 305,
  fireInterval: 0.16,
  bulletSpeed: 660,
  bulletRadius: 4,
  maxLives: 3,
  dashSpeed: 920,
  dashTime: 0.16,
  dashCooldown: 1.6,
  invulnTime: 2.0,
  pickupRadius: 30,
};

export const COMBO = {
  window: 3.0, // seconds without a kill before the chain resets
  perStep: 5, // kills per +1 multiplier step
  maxMultiplier: 8,
};

export const SCORE = {
  drone: 100,
  weaver: 150,
  spitter: 200,
  splitter: 250,
  mini: 50,
  bulwark: 500,
  boss: 5000,
  shard: 25,
  extraLifeAt: 25000, // every 25,000 points grants +1 life
};

// Enemy stat blocks: hp, speed, radius, score key, colour, behaviour tag.
export const ENEMIES = {
  drone: { hp: 1, speed: 96, radius: 13, score: 'drone', color: '#ff4d6d', kind: 'chase' },
  weaver: { hp: 1, speed: 130, radius: 12, score: 'weaver', color: '#ffb020', kind: 'sine' },
  spitter: { hp: 2, speed: 62, radius: 15, score: 'spitter', color: '#b26bff', kind: 'shooter' },
  splitter: { hp: 2, speed: 74, radius: 17, score: 'splitter', color: '#3ae374', kind: 'split' },
  mini: { hp: 1, speed: 170, radius: 8, score: 'mini', color: '#7dff5e', kind: 'chase' },
  bulwark: { hp: 9, speed: 42, radius: 26, score: 'bulwark', color: '#4dc3ff', kind: 'tank' },
  boss: { hp: 46, speed: 46, radius: 44, score: 'boss', color: '#ff2e88', kind: 'boss' },
};

// Wave table: fixed compositions, so a wave can be learned and mastered.
// After wave 12 the table loops with +1 hp tier and +8% speed per loop.
export const WAVES = [
  { drone: 8 },
  { drone: 10, weaver: 4 },
  { drone: 10, weaver: 6, spitter: 2 },
  { boss: 1, drone: 6 }, // boss wave
  { drone: 12, weaver: 8, splitter: 3 },
  { drone: 12, weaver: 8, spitter: 4, splitter: 4 },
  { drone: 14, weaver: 10, spitter: 4, bulwark: 1 },
  { boss: 1, weaver: 8, spitter: 4 }, // boss wave
  { drone: 16, weaver: 10, spitter: 6, splitter: 5, bulwark: 2 },
  { drone: 16, weaver: 12, spitter: 6, splitter: 6, bulwark: 2 },
  { drone: 18, weaver: 12, spitter: 8, splitter: 6, bulwark: 3 },
  { boss: 1, drone: 10, spitter: 6, bulwark: 2 }, // boss wave
];
export const TOTAL_WAVES = 12;

// Power-up definitions: id, label, colour, duration (0 = instant), drop weight.
export const POWERUPS = {
  rapid: { label: 'RAPID FIRE', color: '#ffe14d', duration: 10, weight: 22 },
  spread: { label: 'SPREAD SHOT', color: '#ff9f1c', duration: 12, weight: 20 },
  shield: { label: 'SHIELD', color: '#4dc3ff', duration: 20, weight: 18 },
  bomb: { label: 'NOVA BOMB', color: '#ff2e88', duration: 0, weight: 14 },
  magnet: { label: 'MAGNET', color: '#b26bff', duration: 12, weight: 18 },
  life: { label: 'EXTRA LIFE', color: '#3ae374', duration: 0, weight: 8, minWave: 6 },
};
export const POWERUP_DROP_CHANCE = 0.12;

export const COLORS = {
  bg: '#070a1a',
  grid: '#141b3d',
  star: '#8fa3ff',
  player: '#00f0ff',
  playerCore: '#eafcff',
  bullet: '#ffe14d',
  enemyBullet: '#ff5c8a',
  shard: '#ffd94d',
  text: '#eaf2ff',
  dim: '#8fa3c8',
  danger: '#ff4d6d',
  ok: '#3ae374',
};

export const FIXED_SEED = 1337;


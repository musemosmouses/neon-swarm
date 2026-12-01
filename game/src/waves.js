// NEON SWARM — wave plans: turn a wave number into a timed spawn queue.
// Compositions come from the fixed table in config.js, so waves are learnable;
// past wave 12 the table loops with a harder tier. Spawn points are seeded.

import { ARENA, TOTAL_WAVES, WAVES } from './config.js';

// Wave number -> loop count (0 for waves 1..12, 1 for 13..24, ...) and table row.
export function wavePlan(wave) {
  const loop = Math.floor((wave - 1) / TOTAL_WAVES);
  const row = WAVES[(wave - 1) % TOTAL_WAVES];
  return { loop, row };
}

export function isBossWave(wave) {
  return wavePlan(wave).row.boss > 0;
}

// A spawn point just outside one of the four edges, seeded so it repeats per seed.
export function edgePoint(rng) {
  const side = rng.int(0, 3);
  const m = 24;
  if (side === 0) return { x: rng.range(m, ARENA.width - m), y: -m };
  if (side === 1) return { x: rng.range(m, ARENA.width - m), y: ARENA.height + m };
  if (side === 2) return { x: -m, y: rng.range(m, ARENA.height - m) };
  return { x: ARENA.width + m, y: rng.range(m, ARENA.height - m) };
}

// Build the queue for a wave: [{ type, at }] with `at` in seconds from wave start.
// The boss (if any) enters first, centre-top; the rest trickle in from the edges.
export function buildSpawnQueue(wave, rng) {
  const { row } = wavePlan(wave);
  const queue = [];
  let at = 0.6;
  if (row.boss) {
    queue.push({ type: 'boss', at: 0.8, x: ARENA.width / 2, y: 70 });
    at = 2.0;
  }
  const types = Object.keys(row).filter((t) => t !== 'boss');
  // Interleave the types so the wave mixes as it arrives instead of one blob.
  const bag = [];
  for (const type of types) {
    for (let i = 0; i < row[type]; i++) bag.push(type);
  }
  // Seeded shuffle (Fisher-Yates).
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  for (const type of bag) {
    queue.push({ type, at });
    at += 0.55;
  }
  return queue;
}


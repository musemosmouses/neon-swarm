// NEON SWARM — seeded RNG (mulberry32). Every run with the same seed plays the same.
// No Math.random and no Date in gameplay: the game is fully deterministic.

export class Rng {
  constructor(seed) {
    this.s = seed >>> 0;
  }

  // Next float in [0, 1).
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Float in [min, max).
  range(min, max) {
    return min + this.next() * (max - min);
  }

  // Integer in [min, max] inclusive.
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  // True with probability p (0..1).
  chance(p) {
    return this.next() < p;
  }

  // One element of a non-empty array.
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
}


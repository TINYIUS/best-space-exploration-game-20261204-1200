// A small seeded random number generator: the same seed gives the same map,
// which is what makes the game fair and the screenshot scenes repeatable.
// The generator is a tiny integer hash (mulberry32 style) written here from
// scratch; every random draw in the game comes from one of these streams.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number between min (inclusive) and max (exclusive). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** A random integer between min and max, both inclusive. */
export function rangeInt(random, min, max) {
  return Math.floor(range(random, min, max + 1));
}

/** One random entry from an array. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

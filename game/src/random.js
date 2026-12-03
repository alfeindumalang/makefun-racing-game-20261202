// A tiny seeded random source, so a screenshot scene and a replay can
// always rebuild the same world from the same number. Real play seeds it
// from the clock; the ?shot= scenes seed it from the URL.

export function makeRandom(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick a number in [min, max) from a seeded source.
export function range(random, min, max) {
  return min + random() * (max - min);
}

// Pick one entry of a list from a seeded source.
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

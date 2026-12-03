// The circuit: one closed loop around the rice fields, built from a ring
// of control points smoothed into a dense polyline. Everything about the
// race — where the road is, where the finish line sits, how far along a
// car has driven — is answered from this one sampled line.
//
// The loop is a rounded rectangle with a kink pulled inwards on the lower
// right: a fast top straight, a hairpin-ish left, then a chicane that
// rewards braking early instead of carrying full speed through.

// Control points, clockwise, in board pixels (1280x720).
const CONTROL = [
  { x: 250, y: 150 },
  { x: 560, y: 108 },
  { x: 880, y: 118 },
  { x: 1060, y: 190 },
  { x: 1110, y: 360 },
  { x: 990, y: 540 },
  { x: 780, y: 600 },
  { x: 675, y: 475 },
  { x: 500, y: 596 },
  { x: 260, y: 580 },
  { x: 160, y: 420 },
  { x: 165, y: 280 },
];

const SAMPLES_PER_SPAN = 48;

// One Catmull-Rom step between p1 and p2, eased by its neighbours.
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

// Sample the closed loop into evenly spaced points with a running length.
function buildSamples() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SPAN; k += 1) {
      raw.push(catmull(p0, p1, p2, p3, k / SAMPLES_PER_SPAN));
    }
  }
  // Resample to a fixed count so the index is a fair measure of distance.
  const count = raw.length;
  const cum = [0];
  for (let i = 1; i <= count; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % count];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[count];
  const points = [];
  const spacing = length / count;
  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * spacing;
    while (seg < count - 1 && cum[seg + 1] < target) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % count];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    points.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  return { points, length, count };
}

const TRACK = buildSamples();

// The finish line sits on the top straight, at the first sample.
export const START_INDEX = 0;

export function trackLength() {
  return TRACK.length;
}

export function trackCount() {
  return TRACK.count;
}

export function trackPoints() {
  return TRACK.points;
}

// The point `distance` pixels along the loop from the finish line,
// wrapping around, plus the road's heading there.
export function pointAt(distance) {
  const len = TRACK.length;
  let d = distance % len;
  if (d < 0) d += len;
  const idx = Math.floor((d / len) * TRACK.count) % TRACK.count;
  const p = TRACK.points[idx];
  const q = TRACK.points[(idx + 1) % TRACK.count];
  return { x: p.x, y: p.y, angle: Math.atan2(q.y - p.y, q.x - p.x), index: idx };
}

// The nearest sampled point to (x, y), searching outward from a hint
// index so a car is never snapped to the far side of the loop. Returns
// the sample index, the distance in pixels and the signed sideways offset
// (positive = left of the driving direction).
export function nearestOnTrack(x, y, hint) {
  const pts = TRACK.points;
  const count = TRACK.count;
  let best = hint % count;
  let bestDist = Infinity;
  // A local sweep is enough: a car moves a few pixels per frame, and the
  // hint from last frame is always close by.
  for (let off = -40; off <= 40; off += 1) {
    const idx = (hint + off + count * 2) % count;
    const p = pts[idx];
    const dx = p.x - x;
    const dy = p.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = idx;
    }
  }
  // If the local sweep found nothing close, fall back to a full scan.
  if (bestDist > 120 * 120) {
    for (let idx = 0; idx < count; idx += 1) {
      const p = pts[idx];
      const dx = p.x - x;
      const dy = p.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    }
  }
  const p = pts[best];
  const q = pts[(best + 1) % count];
  const tx = q.x - p.x;
  const ty = q.y - p.y;
  const tl = Math.hypot(tx, ty) || 1;
  // Cross product of heading and (car - point): the sideways offset.
  const side = ((x - p.x) * ty - (y - p.y) * tx) / tl;
  return { index: best, distance: Math.sqrt(bestDist), side, point: p };
}

// How sharply the road bends ahead of `distance`: 0 on a straight, up to
// about 1 in the tightest corner. Rivals (and the autopilot) brake by it.
export function bendAhead(distance, look) {
  const a = pointAt(distance).angle;
  const b = pointAt(distance + look).angle;
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

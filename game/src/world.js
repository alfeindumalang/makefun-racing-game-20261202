// The race itself: car physics, the three rival drivers, collisions,
// laps, the clock, and the dust and sparks. No drawing lives here —
// render.js reads this state and paints it.

import { PLAYER, RACE, RIVAL_DEFS, ROAD, PLAYER_DEF } from './config.js';
import { makeRandom, range } from './random.js';
import { bendAhead, nearestOnTrack, pointAt, trackCount, trackLength } from './track.js';
import { isHeld, pointer } from './input.js';
import { sfx } from './audio.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACE: 'race',
  PAUSED: 'paused',
  OVER: 'over',
};

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// A car on the board. `s` is its distance along the loop from the finish
// line; `lapsDone` counts the line crossings after the start.
function makeCar(def, index, random) {
  const length = trackLength();
  const slot = index % 2;
  const row = Math.floor(index / 2);
  const s = length - 42 - row * 38;
  const spot = pointAt(s);
  const side = slot === 0 ? -20 : 20;
  const nx = Math.cos(spot.angle + Math.PI / 2);
  const ny = Math.sin(spot.angle + Math.PI / 2);
  return {
    name: def.name,
    color: def.color,
    gridSlot: index + 1,
    isPlayer: def === PLAYER_DEF,
    x: spot.x + nx * side,
    y: spot.y + ny * side,
    angle: spot.angle,
    speed: 0,
    topSpeed: def.topSpeed ?? PLAYER.maxSpeed,
    nerve: def.nerve ?? 1,
    lane: range(random, -22, 22),
    s,
    sample: 0,
    lapsDone: 0,
    started: false,
    progress: s - length,
    offTrack: false,
    finished: false,
    finishTime: null,
    bestLap: null,
    lapStart: null,
    crashes: 0,
    scrapeCooldown: 0,
    bumpCooldown: 0,
    dustCooldown: 0,
  };
}

export function createWorld(seed) {
  const random = makeRandom(seed);
  const cars = [];
  // The player starts at the back of the grid, so the race is about
  // overtaking, not about defending a lead handed out for free.
  const defs = [RIVAL_DEFS[0], RIVAL_DEFS[1], RIVAL_DEFS[2], PLAYER_DEF];
  for (let i = 0; i < defs.length; i += 1) cars.push(makeCar(defs[i], i, random));
  return {
    seed,
    random,
    phase: PHASE.MENU,
    countdown: RACE.countdownSec,
    countShown: RACE.countdownSec,
    elapsed: 0,
    timeLeft: RACE.timeLimitSec,
    cars,
    player: cars[3],
    particles: [],
    autopilot: false,
    result: null, // 'win' | 'lose' once the race is over
    placement: null,
    message: '',
    pausedFrom: null,
  };
}

// ---- driving -----------------------------------------------------------

// Steer a car toward a point on the road and pull its speed toward a
// target. The rivals use it every frame; the screenshot autopilot and
// the mouse driver use the same routine, so all three drive alike.
export function driveToward(car, targetX, targetY, targetSpeed, dt, accel) {
  const want = Math.atan2(targetY - car.y, targetX - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  const grip = clamp(Math.abs(car.speed) / 150, 0.3, 1) * Math.sign(car.speed || 1);
  car.angle += steer * PLAYER.turnRate * grip * dt;
  if (car.speed < targetSpeed) {
    car.speed = Math.min(targetSpeed, car.speed + accel * dt);
  } else if (car.speed > targetSpeed) {
    car.speed = Math.max(targetSpeed, car.speed - PLAYER.brake * 0.7 * dt);
  }
}

// The player's keyboard input: gas, brake and steering.
function readPlayerInput(car, dt) {
  const gasKey = isHeld('up');
  const brakeKey = isHeld('down');
  const steerKey = (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0);
  if (gasKey || brakeKey || steerKey !== 0) {
    const accel = car.offTrack ? PLAYER.grassAccel : PLAYER.accel;
    const top = car.offTrack ? PLAYER.grassMaxSpeed : PLAYER.maxSpeed;
    const grip = clamp(Math.abs(car.speed) / 150, 0.3, 1) * Math.sign(car.speed || 1);
    car.angle += steerKey * PLAYER.turnRate * grip * dt;
    if (gasKey) car.speed = Math.min(top, car.speed + accel * dt);
    if (brakeKey) car.speed = Math.max(-PLAYER.reverseMax, car.speed - PLAYER.brake * dt);
    if (!gasKey && !brakeKey) car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 200 * dt);
    return true;
  }
  return false;
}

// The player's mouse input: hold the button for gas, point at the road
// ahead to steer. It only takes over when no drive key is held.
function readMouseInput(car, dt) {
  if (!pointer.down) {
    car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 200 * dt);
    return;
  }
  const accel = car.offTrack ? PLAYER.grassAccel : PLAYER.accel;
  const top = car.offTrack ? PLAYER.grassMaxSpeed : PLAYER.maxSpeed;
  driveToward(car, pointer.x, pointer.y, top, dt, accel);
}

// How far a driver aims to the side of the car ahead when overtaking it:
// far enough to clear it, close enough to stay on the road.
function overtakeOffset(car, world, baseLane) {
  for (const other of world.cars) {
    if (other === car) continue;
    const ahead = other.progress - car.progress;
    if (ahead < 0 || ahead > 170) continue;
    const mySide = nearestOnTrack(car.x, car.y, car.sample).side;
    const theirSide = nearestOnTrack(other.x, other.y, other.sample).side;
    if (Math.abs(theirSide - mySide) > 55) continue;
    return theirSide > 0 ? baseLane - 44 : baseLane + 44;
  }
  return baseLane;
}

// One rival's brain: look ahead down the road, brake for the bend it
// sees coming, and keep a little rubber band to the player so the field
// never strings out into a lonely parade.
function driveRival(car, world, dt) {
  const look = car.offTrack ? 70 : 110 + Math.abs(car.speed) * 0.3;
  const aim = pointAt(car.s + look);
  const nx = Math.cos(aim.angle + Math.PI / 2);
  const ny = Math.sin(aim.angle + Math.PI / 2);
  const lane = overtakeOffset(car, world, car.lane);
  const tx = aim.x + nx * lane;
  const ty = aim.y + ny * lane;
  const bend = bendAhead(car.s, 300);
  let target = car.topSpeed;
  if (bend > 0.55) target = 195;
  else if (bend > 0.3) target = 270;
  else if (bend > 0.12) target = 330;
  const gap = world.player.progress - car.progress;
  if (gap > 500) target *= 1.04;
  else if (gap < -500) target *= 0.96;
  if (car.offTrack) target = Math.min(target, PLAYER.grassMaxSpeed);
  const accel = car.offTrack ? PLAYER.grassAccel : PLAYER.accel * 0.92;
  driveToward(car, tx, ty, target, dt, accel);
}

// ---- particles ---------------------------------------------------------

function spawn(world, kind, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    if (world.particles.length > 220) return;
    const a = world.random() * TWO_PI;
    const v = speed * (0.4 + world.random() * 0.8);
    world.particles.push({
      kind,
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0,
      max: 0.35 + world.random() * 0.45,
      color,
      size: 2 + world.random() * 4,
    });
  }
}

function updateParticles(world, dt) {
  const kept = [];
  for (const p of world.particles) {
    p.life += dt;
    if (p.life >= p.max) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    kept.push(p);
  }
  world.particles = kept;
}

// ---- the step ----------------------------------------------------------

function moveCar(car, world, dt) {
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Where is the car relative to the road?
  const near = nearestOnTrack(car.x, car.y, car.sample);
  car.sample = near.index;
  const length = trackLength();
  car.s = (near.index / trackCount()) * length;
  car.offTrack = near.distance > ROAD.halfWidth;

  // A soft wall beyond the grass: shove the car back onto the verge. The
  // speed cut fires once per scrape, not every frame spent against the
  // wall, so a car that runs wide can still rejoin instead of grinding
  // to a halt against the barrier.
  const wall = ROAD.halfWidth + ROAD.wallExtra;
  if (near.distance > wall) {
    const dx = car.x - near.point.x;
    const dy = car.y - near.point.y;
    const d = Math.hypot(dx, dy) || 1;
    car.x = near.point.x + (dx / d) * wall;
    car.y = near.point.y + (dy / d) * wall;
    if (car.scrapeCooldown <= 0) {
      car.crashes += 1;
      car.speed *= 0.55;
      spawn(world, 'spark', car.x, car.y, '#ffd94d', 8, 160);
      if (car.isPlayer) sfx.scrape();
      car.scrapeCooldown = 0.5;
    }
  }

  // Dust when the car is chewing grass at speed.
  if (car.offTrack && Math.abs(car.speed) > 120 && car.dustCooldown <= 0) {
    spawn(world, 'dust', car.x, car.y, '#cbb98a', 3, 50);
    car.dustCooldown = 0.12;
  }
  car.scrapeCooldown = Math.max(0, car.scrapeCooldown - dt);
  car.bumpCooldown = Math.max(0, car.bumpCooldown - dt);
  car.dustCooldown = Math.max(0, car.dustCooldown - dt);

  // Crossing the finish line: the first crossing starts lap 1; each
  // later one banks a lap, and the third ends the race for that car.
  const count = trackCount();
  if (car._prevSample === undefined) car._prevSample = near.index;
  const prev = car._prevSample;
  car._prevSample = near.index;
  if (prev > count * 0.75 && near.index < count * 0.25) {
    if (!car.started) {
      car.started = true;
      car.lapStart = world.elapsed;
    } else {
      car.lapsDone += 1;
      if (car.lapStart !== null) {
        const lapTime = world.elapsed - car.lapStart;
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = world.elapsed;
      }
      if (car.isPlayer) {
        if (car.lapsDone >= RACE.laps) {
          car.finished = true;
          car.finishTime = world.elapsed;
          spawn(world, 'confetti', car.x, car.y, '#ffd94d', 26, 260);
          spawn(world, 'confetti', car.x, car.y, '#e5484d', 18, 220);
          sfx.win();
        } else {
          sfx.lap();
        }
      } else if (car.lapsDone >= RACE.laps && !car.finished) {
        car.finished = true;
        car.finishTime = world.elapsed;
      }
    }
  } else if (prev < count * 0.25 && near.index > count * 0.75 && car.started) {
    // Drove backwards over the line: un-bank the lap.
    car.lapsDone = Math.max(0, car.lapsDone - 1);
  }
  car.progress = car.lapsDone * length + car.s - (car.started ? 0 : length);
}

// Round cars bumping: push apart, then trade speed along the line
// between them — the car behind loses forward speed, the car ahead gets
// a shove — so two cars never glue together and crawl as one. The speed
// trade is an impulse, not a per-frame multiplier: a rear-end costs the
// follower once, and then it has to brake or steer around.
function collide(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2;
      if (d >= min || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2 + 0.5;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      // Velocity vectors along each car's heading.
      const vax = Math.cos(a.angle) * a.speed;
      const vay = Math.sin(a.angle) * a.speed;
      const vbx = Math.cos(b.angle) * b.speed;
      const vby = Math.sin(b.angle) * b.speed;
      // Closing speed along the line between them; negative = approaching.
      const closing = (vbx - vax) * nx + (vby - vay) * ny;
      if (closing < 0) {
        const impulse = (-closing * (1 + 0.7)) / 2;
        const nax = vax - impulse * nx;
        const nay = vay - impulse * ny;
        const nbx = vbx + impulse * nx;
        const nby = vby + impulse * ny;
        a.speed = clamp(
          nax * Math.cos(a.angle) + nay * Math.sin(a.angle),
          -PLAYER.reverseMax,
          a.isPlayer ? PLAYER.maxSpeed : a.topSpeed * 1.05,
        );
        b.speed = clamp(
          nbx * Math.cos(b.angle) + nby * Math.sin(b.angle),
          0,
          b.isPlayer ? PLAYER.maxSpeed : b.topSpeed * 1.05,
        );
      }
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      spawn(world, 'spark', mx, my, '#ffb347', 6, 140);
      const playerCar = a.isPlayer ? a : b.isPlayer ? b : null;
      if (playerCar && playerCar.bumpCooldown <= 0) {
        playerCar.crashes += 1;
        sfx.bump();
        playerCar.bumpCooldown = 0.4;
      }
    }
  }
}

function rankCars(world) {
  return [...world.cars].sort((a, b) => b.progress - a.progress);
}

export function playerPlacement(world) {
  return rankCars(world).findIndex((c) => c.isPlayer) + 1;
}

// ---- public step --------------------------------------------------------

export function startRace(world) {
  world.phase = PHASE.COUNTDOWN;
  world.countdown = RACE.countdownSec;
  world.countShown = RACE.countdownSec;
  sfx.count();
}

export function updateWorld(world, dt) {
  if (world.phase === PHASE.COUNTDOWN) {
    world.countdown -= dt;
    const shown = Math.ceil(world.countdown);
    if (shown !== world.countShown && shown > 0) {
      world.countShown = shown;
      sfx.count();
    }
    if (world.countdown <= 0) {
      world.phase = PHASE.RACE;
      sfx.go();
    }
    return;
  }
  if (world.phase !== PHASE.RACE) return;

  world.elapsed += dt;
  world.timeLeft = Math.max(0, RACE.timeLimitSec - world.elapsed);

  for (const car of world.cars) {
    if (car.isPlayer) {
      // In a screenshot scene the player drives itself; in a real race
      // the keyboard answers first and the mouse only when no key is held.
      if (world.autopilot) autopilot(world, dt);
      else if (!readPlayerInput(car, dt)) readMouseInput(car, dt);
    } else {
      driveRival(car, world, dt);
    }
  }
  for (const car of world.cars) moveCar(car, world, dt);
  collide(world);
  updateParticles(world, dt);

  const player = world.player;
  if (player.finished) {
    world.phase = PHASE.OVER;
    world.result = 'win';
    world.placement = playerPlacement(world);
    world.message =
      world.placement === 1
        ? 'JUARA SIRKUIT!'
        : `FINIS KE-${world.placement} DARI 4`;
    return;
  }
  if (world.timeLeft <= 0) {
    world.phase = PHASE.OVER;
    world.result = 'lose';
    world.placement = playerPlacement(world);
    world.message = 'WAKTU HABIS';
    sfx.lose();
  }
}

// The autopilot used by the screenshot scenes: the player drives itself
// down the racing line at a sensible pace, braking for corners. Off the
// road it aims close, so it turns back onto the asphalt instead of
// cruising the grass parallel to it.
export function autopilot(world, dt) {
  const car = world.player;
  const look = car.offTrack ? 70 : 100 + Math.abs(car.speed) * 0.25;
  const aim = pointAt(car.s + look);
  const nx = Math.cos(aim.angle + Math.PI / 2);
  const ny = Math.sin(aim.angle + Math.PI / 2);
  const lane = overtakeOffset(car, world, 0);
  const bend = bendAhead(car.s, 300);
  let target = 410;
  if (bend > 0.55) target = 195;
  else if (bend > 0.3) target = 270;
  else if (bend > 0.12) target = 330;
  if (car.offTrack) target = Math.min(target, PLAYER.grassMaxSpeed);
  driveToward(car, aim.x + nx * lane, aim.y + ny * lane, target, dt, PLAYER.accel);
}

// The screenshot scenes behind ?shot=start|play|action|end. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by the same autopilot that drives the rivals' line, so
// the frame is what a short race really looks like and the same seed
// always gives the same frame.
//
//   start  — the title screen, untouched.
//   play   — 14 seconds in: lap 1, the field still bunched on the top straight.
//   action — 30 seconds in: lap 2, the player duelling a rival through the chicane.
//   end    — the race played out to the flag: the win screen with the result.

import { PHASE, autopilot, createWorld, startRace, updateWorld } from './world.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 12;
const ACTION_SECONDS = 30;
const END_LIMIT_SECONDS = 120;

function stepFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) updateWorld(world, STEP);
}

function stepUntilOver(world, limitSeconds) {
  const steps = Math.round(limitSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    updateWorld(world, STEP);
    if (world.phase === PHASE.OVER) return;
  }
}

// Build the world for one scene and return it ready to draw.
export function sceneFor(name, seed) {
  const world = createWorld(seed);
  world.autopilot = true;
  if (name === 'start') return world;
  if (name === 'end') {
    // The closing scene starts the player on the front row, so the shot
    // shows the win from the lead instead of a fight through the pack;
    // a real race always grids the player at the back.
    const front = world.cars[0];
    const player = world.player;
    for (const key of ['s', 'x', 'y', 'angle', 'sample', 'progress', 'gridSlot']) {
      const tmp = front[key];
      front[key] = player[key];
      player[key] = tmp;
    }
  }
  startRace(world);
  if (name === 'play') {
    stepFor(world, PLAY_SECONDS);
  } else if (name === 'action') {
    stepFor(world, ACTION_SECONDS);
  } else if (name === 'end') {
    stepUntilOver(world, END_LIMIT_SECONDS);
  }
  return world;
}

// The scene names the ?shot= parameter accepts.
export const SCENES = ['start', 'play', 'action', 'end'];

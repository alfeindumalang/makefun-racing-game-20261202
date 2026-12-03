// Boot and the game loop for Sirkuit Sawah.
//
// The game is a state machine — menu, countdown, race, paused, over —
// with one update and one draw per frame, driven by requestAnimationFrame
// and a clamped step so a slow frame cannot jump the simulation.
//
// A ?shot=start|play|action|end URL renders one screenshot scene instead
// of the live game: the world is played forward by the autopilot and the
// page sets window.__shotReady when the frame is painted, so a headless
// browser can capture it. The live game exposes its world as
// window.__game for play-testing.

import { VIEW } from './config.js';
import { bindInput, endFrame, isHeld, pointer, wasPressed } from './input.js';
import { createWorld, PHASE, playerPlacement, startRace, updateWorld } from './world.js';
import { buttonsFor, draw, hitButton } from './render.js';
import { sfx, toggleMute, unlockAudio } from './audio.js';
import { sceneFor } from './shots.js';
import { pointAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : (Date.now() % 2147483647) + 1;

let world;
if (shotName) {
  world = sceneFor(shotName, seed);
} else {
  world = createWorld(seed);
}

canvas.width = VIEW.width;
canvas.height = VIEW.height;
bindInput(canvas);

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function backToMenu() {
  world = createWorld((Date.now() % 2147483647) + 1);
  expose();
}

function expose() {
  window.__game = world;
  window.__placement = () => playerPlacement(world);
  // Play-test hook: the road point `s` pixels past the finish line.
  window.__trackAt = (s) => pointAt(s);
}

expose();

// Clicks on the buttons of the current phase; the canvas itself is the
// whole page, so every click lands here first.
function handleClick() {
  if (!pointer.clicked) return;
  unlockAudio();
  const buttons = buttonsFor(world.phase);
  const hit = hitButton(buttons, pointer.clickX, pointer.clickY);
  if (world.phase === PHASE.MENU && hit === 'start') {
    sfx.click();
    startRace(world);
    announce('Balapan dimulai. Tiga, dua, satu, jalan!');
    return;
  }
  if (world.phase === PHASE.OVER && hit === 'restart') {
    sfx.click();
    backToMenu();
    startRace(world);
    return;
  }
  if (world.phase === PHASE.OVER && hit === 'menu') {
    sfx.click();
    backToMenu();
    return;
  }
  if (hit === 'pause' && (world.phase === PHASE.RACE || world.phase === PHASE.COUNTDOWN)) {
    world.pausedFrom = world.phase;
    world.phase = PHASE.PAUSED;
    return;
  }
  if (hit === 'mute') {
    toggleMute();
  }
}

// Keys that act once per press, whatever the phase.
function handleKeys() {
  if (wasPressed('KeyM')) toggleMute();
  if (world.phase === PHASE.MENU && (wasPressed('Space') || wasPressed('Enter'))) {
    unlockAudio();
    sfx.click();
    startRace(world);
    announce('Balapan dimulai. Tiga, dua, satu, jalan!');
  } else if (world.phase === PHASE.OVER && (wasPressed('Space') || wasPressed('Enter') || wasPressed('KeyR'))) {
    unlockAudio();
    sfx.click();
    backToMenu();
    startRace(world);
  } else if (
    (wasPressed('KeyP') || wasPressed('Escape')) &&
    (world.phase === PHASE.RACE || world.phase === PHASE.COUNTDOWN)
  ) {
    world.pausedFrom = world.phase;
    world.phase = PHASE.PAUSED;
  } else if ((wasPressed('KeyP') || wasPressed('Escape')) && world.phase === PHASE.PAUSED) {
    world.phase = world.pausedFrom ?? PHASE.RACE;
  }
}

// The race pauses itself when the window loses focus, so the clock never
// runs while the player looks away.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (world.phase === PHASE.RACE || world.phase === PHASE.COUNTDOWN)) {
    world.pausedFrom = world.phase;
    world.phase = PHASE.PAUSED;
  }
});

let last = performance.now();
let shotPainted = false;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!shotName) {
    handleClick();
    handleKeys();
    updateWorld(world, dt);
  }
  draw(ctx, world);
  endFrame();
  if (shotName && !shotPainted) {
    shotPainted = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Tuning and palette for Sirkuit Sawah, the Nusantara top-down racer.
// One place holds every number a race depends on, so balancing the game
// means editing this file and no other.

export const VIEW = { width: 1280, height: 720 };

// The race itself: three laps around one loop, against the clock.
export const RACE = {
  laps: 3,
  timeLimitSec: 100,
  countdownSec: 3,
  rivals: 3,
};

// The road ribbon: half its width in pixels. Cars whose centre strays
// further than this from the centre line are on the grass.
export const ROAD = { halfWidth: 46, wallExtra: 34 };

// Player car: how fast it can go, how hard it pulls, how sharply it turns.
// Speeds are pixels per second on a 1280x720 board; the HUD shows km/h.
export const PLAYER = {
  maxSpeed: 430,
  accel: 300,
  brake: 620,
  reverseMax: 130,
  turnRate: 3.1,
  radius: 15,
  // On grass the car barely pulls and tops out far below road speed.
  grassAccel: 110,
  grassMaxSpeed: 165,
};

// Rival cars: each one gets its own top speed and cornering nerve, so the
// field does not drive in a neat line and the race stays close.
export const RIVAL_DEFS = [
  { name: 'Garuda', color: '#e5484d', topSpeed: 402, nerve: 0.92 },
  { name: 'Cendrawasih', color: '#3e7bfa', topSpeed: 388, nerve: 0.86 },
  { name: 'Anoa', color: '#12a594', topSpeed: 374, nerve: 0.8 },
];

export const PLAYER_DEF = { name: 'Komodo', color: '#f5a623' };

// Colours for the board: rice-field greens, market reds, asphalt grey.
export const PALETTE = {
  grass: '#5da24a',
  grassDark: '#4c8a3d',
  paddy: '#7fb85e',
  paddyDark: '#6aa84f',
  water: '#5fb3d9',
  asphalt: '#3d4149',
  asphaltEdge: '#f2f0e4',
  centreDash: '#ffd94d',
  kerbRed: '#d94f3d',
  kerbWhite: '#f5f2e6',
  hudBg: 'rgba(12, 18, 12, 0.78)',
  hudText: '#ffffff',
  hudAccent: '#ffd94d',
  gold: '#ffd94d',
};

// Short synthesised sounds: one helper, one flag to mute them all.
export const AUDIO = { enabled: true };

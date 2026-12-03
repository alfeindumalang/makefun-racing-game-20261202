// All drawing for Sirkuit Sawah: the rice-field board, the road ribbon,
// the four cars, the particles, and the HUD and menus. It reads the world
// and paints it; it never changes a rule.
//
// The board is one fixed 1280x720 scene, so the whole circuit is visible
// in a single screenshot: the track's shape, the cars on it, the lap
// counter, the speed and the chequered finish line are all in the frame.

import { PALETTE, RACE, VIEW } from './config.js';
import { makeRandom, range } from './random.js';
import { nearestOnTrack, pointAt, trackLength, trackPoints } from './track.js';
import { PHASE, playerPlacement } from './world.js';

const TWO_PI = Math.PI * 2;

// ---- scenery, laid out once from a fixed seed --------------------------

// Rice paddies, a pond and trees, each kept clear of the road so the
// track always reads cleanly. The same seed every run: the board never
// changes between a play-test and a screenshot.
function buildScenery() {
  const random = makeRandom(20261202);
  const paddies = [];
  for (let i = 0; i < 46; i += 1) {
    const x = range(random, 20, VIEW.width - 170);
    const y = range(random, 20, VIEW.height - 110);
    const w = range(random, 70, 170);
    const h = range(random, 44, 100);
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (nearestOnTrack(cx, cy, 0).distance < 110) continue;
    paddies.push({ x, y, w, h, dark: random() < 0.5 });
  }
  const trees = [];
  for (let i = 0; i < 26; i += 1) {
    const x = range(random, 30, VIEW.width - 30);
    const y = range(random, 30, VIEW.height - 30);
    if (nearestOnTrack(x, y, 0).distance < 95) continue;
    trees.push({ x, y, r: range(random, 9, 16) });
  }
  return { paddies, trees, pond: { x: 640, y: 355, rx: 62, ry: 34 } };
}

const SCENERY = buildScenery();

// ---- buttons ------------------------------------------------------------

// Every clickable button on screen, by phase, in board pixels. main.js
// reads these same rects to answer clicks, so what you see is what you
// can press.
export function buttonsFor(phase) {
  const cx = VIEW.width / 2;
  if (phase === PHASE.MENU) {
    return {
      start: { x: cx - 130, y: 500, w: 260, h: 64, label: 'MULAI BALAPAN' },
    };
  }
  if (phase === PHASE.OVER) {
    return {
      restart: { x: cx - 270, y: 520, w: 250, h: 60, label: 'BALAP LAGI' },
      menu: { x: cx + 20, y: 520, w: 250, h: 60, label: 'MENU UTAMA' },
    };
  }
  return {
    pause: { x: VIEW.width - 58, y: 12, w: 46, h: 40, label: 'II' },
    mute: { x: VIEW.width - 130, y: 12, w: 64, h: 40, label: 'SUARA' },
  };
}

export function hitButton(buttons, x, y) {
  for (const [name, b] of Object.entries(buttons)) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return name;
  }
  return null;
}

// ---- helpers ------------------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawButton(ctx, b, accent) {
  ctx.fillStyle = accent ? PALETTE.gold : 'rgba(255,255,255,0.92)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1d2b16';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

function fmtTime(sec) {
  if (sec === null || sec === undefined) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// ---- the board ----------------------------------------------------------

function drawBoard(ctx) {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  for (const p of SCENERY.paddies) {
    ctx.fillStyle = p.dark ? PALETTE.paddyDark : PALETTE.paddy;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // The pond in the middle of the infield.
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath();
  ctx.ellipse(SCENERY.pond.x, SCENERY.pond.y, SCENERY.pond.rx, SCENERY.pond.ry, 0, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // The road: pale edge, asphalt, then a dashed centre line.
  const pts = trackPoints();
  const trace = (width, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.stroke();
  };
  trace(100, PALETTE.asphaltEdge);
  trace(92, PALETTE.asphalt);
  ctx.setLineDash([26, 30]);
  trace(4, PALETTE.centreDash);
  ctx.setLineDash([]);

  drawFinishLine(ctx);
  drawKerbs(ctx);

  for (const t of SCENERY.trees) {
    ctx.fillStyle = '#2f6b2a';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#3f8a37';
    ctx.beginPath();
    ctx.arc(t.x - 3, t.y - 3, t.r * 0.6, 0, TWO_PI);
    ctx.fill();
  }
}

// Red-and-white kerbs on the two tightest corners, so braking points
// read from the screenshot alone.
function drawKerbs(ctx) {
  const spots = [
    { s: 1080, len: 170 },
    { s: 2050, len: 150 },
  ];
  for (const spot of spots) {
    for (let d = 0; d < spot.len; d += 18) {
      const a = pointAt(spot.s + d);
      const b = pointAt(spot.s + d + 18);
      const nx = Math.cos(a.angle + Math.PI / 2);
      const ny = Math.sin(a.angle + Math.PI / 2);
      ctx.strokeStyle = Math.floor(d / 18) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * 48, a.y + ny * 48);
      ctx.lineTo(b.x + nx * 48, b.y + ny * 48);
      ctx.stroke();
    }
  }
}

// The chequered band across the road at the finish line.
function drawFinishLine(ctx) {
  const p = pointAt(0);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const tx = Math.cos(p.angle);
  const ty = Math.sin(p.angle);
  const cell = 11.5;
  for (let row = -4; row < 4; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
      const cx = p.x + nx * row * cell + tx * (col * cell - cell);
      const cy = p.y + ny * row * cell + ty * (col * cell - cell);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.angle);
      ctx.fillRect(0, 0, cell, cell);
      ctx.restore();
    }
  }
}

// ---- cars and particles -------------------------------------------------

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // A soft shadow so the car sits on the road.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, -17, -11, 36, 24, 8);
  ctx.fill();
  ctx.translate(-2, -1);
  // Body: a long nose, a cabin, a rear wing — one silhouette per car,
  // told apart by colour and by the number on its roof.
  ctx.fillStyle = car.color;
  roundRect(ctx, -18, -11, 36, 22, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, -18, -11, 36, 7, 8);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  roundRect(ctx, -4, -8, 12, 16, 4);
  ctx.fill();
  ctx.fillStyle = car.color;
  ctx.fillRect(-19, -12, 5, 24);
  // Headlights and tail lights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(15, -9, 3, 4);
  ctx.fillRect(15, 5, 3, 4);
  ctx.fillStyle = '#ff4d4d';
  ctx.fillRect(-19, -9, 2, 4);
  ctx.fillRect(-19, 5, 2, 4);
  // The player's car wears a gold ring, so the eye finds it at once.
  if (car.isPlayer) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    roundRect(ctx, -20, -13, 40, 26, 9);
    ctx.stroke();
  }
  // Roof number: 1 for the player, 2-4 for the rivals.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.isPlayer ? '1' : String(car.gridSlot ?? 2), 2, 0);
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const fade = 1 - p.life / p.max;
    ctx.globalAlpha = fade * (p.kind === 'dust' ? 0.55 : 0.95);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? 1 + p.life : 1), 0, TWO_PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ----------------------------------------------------------------

function drawHud(ctx, world) {
  const player = world.player;
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 12, 10, 560, 58, 12);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('LAP', 30, 26);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  const lap = Math.min(player.lapsDone + 1, RACE.laps);
  ctx.fillText(`${lap}/${RACE.laps}`, 28, 50);

  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('KECEPATAN', 150, 26);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  const kmh = Math.round(Math.abs(player.speed) * 0.45);
  ctx.fillText(`${kmh} km/j`, 148, 50);

  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('WAKTU', 330, 26);
  ctx.fillStyle = world.timeLeft < 15 && world.phase === PHASE.RACE ? '#ff6b5e' : PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(fmtTime(world.timeLeft), 328, 50);

  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('POSISI', 470, 26);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${playerPlacement(world)}/4`, 468, 50);

  // A thin time bar under the HUD, draining toward the limit.
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(12, 72, 560, 6);
  ctx.fillStyle = world.timeLeft < 15 ? '#ff6b5e' : PALETTE.gold;
  ctx.fillRect(12, 72, 560 * (world.timeLeft / RACE.timeLimitSec), 6);

  if (player.offTrack && world.phase === PHASE.RACE) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KELUAR TREK — RUMPUT MEMPERLAMBAT!', VIEW.width / 2, 108);
  }

  drawMinimap(ctx, world);
}

// The whole loop, shrunk into the corner, with a dot per car.
function drawMinimap(ctx, world) {
  const x0 = VIEW.width - 218;
  const y0 = VIEW.height - 128;
  const w = 200;
  const h = 110;
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, x0, y0, w, h, 10);
  ctx.fill();
  const pts = trackPoints();
  const sx = w / VIEW.width;
  const sy = h / VIEW.height;
  ctx.strokeStyle = '#f2f0e4';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = x0 + p.x * sx;
    const y = y0 + p.y * sy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car.isPlayer ? 6 : 4, 0, TWO_PI);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SIRKUIT SAWAH', x0 + 8, y0 + 14);
}

// ---- overlays -----------------------------------------------------------

function dim(ctx) {
  ctx.fillStyle = 'rgba(8, 14, 8, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(14, 22, 14, 0.88)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawMenu(ctx, world) {
  dim(ctx);
  panel(ctx, 290, 92, 700, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('SIRKUIT SAWAH', VIEW.width / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Balap Nusantara  ·  3 Lap  ·  4 Mobil', VIEW.width / 2, 212);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#d8e6c8';
  const lines = [
    'Susul 3 rival dan finis 3 lap sebelum waktu 100 detik habis.',
    'Gas: Panah Atas / W, atau tahan klik kiri mouse.',
    'Belok: Panah Kiri-Kanan / A D, atau arahkan mouse ke jalan.',
    'Rem: Panah Bawah / S.  Jeda: P.  Suara: M.',
    'Rumput memperlambat — potong tikungan dengan hati-hati,',
    'dan rem lebih awal sebelum tikungan tajam berkerb merah.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 258 + i * 30));
  drawButton(ctx, buttonsFor(PHASE.MENU).start, true);
  ctx.fillStyle = '#9db892';
  ctx.font = '17px sans-serif';
  ctx.fillText('Klik MULAI BALAPAN atau tekan Spasi', VIEW.width / 2, 612);
}

function drawCountdown(ctx, world) {
  const shown = Math.max(1, Math.ceil(world.countdown));
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8, 14, 8, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 150px sans-serif';
  ctx.fillText(String(shown), VIEW.width / 2, VIEW.height / 2 + 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('SIAP...', VIEW.width / 2, VIEW.height / 2 + 120);
}

function drawPaused(ctx) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('JEDA', VIEW.width / 2, 330);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#d8e6c8';
  ctx.fillText('Tekan P atau klik tombol II untuk lanjut balapan', VIEW.width / 2, 380);
}

function drawOver(ctx, world) {
  dim(ctx);
  const player = world.player;
  panel(ctx, 320, 110, 640, 420);
  ctx.textAlign = 'center';
  if (world.result === 'win') {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(world.message, VIEW.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px sans-serif';
    ctx.fillText(
      `Kamu finis ${fmtTime(player.finishTime)} — ${world.placement === 1 ? 'tercepat di sirkuit!' : 'di depan ' + (4 - world.placement) + ' rival.'}`,
      VIEW.width / 2,
      236,
    );
  } else {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('WAKTU HABIS', VIEW.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px sans-serif';
    ctx.fillText(
      `Kamu menyelesaikan ${Math.min(player.lapsDone, RACE.laps)} dari ${RACE.laps} lap — coba lagi, rem lebih awal di tikungan!`,
      VIEW.width / 2,
      236,
    );
  }
  ctx.fillStyle = '#d8e6c8';
  ctx.font = '21px sans-serif';
  const stats = [
    `Posisi akhir: ${world.placement} dari 4`,
    `Lap tercepat: ${fmtTime(player.bestLap)}`,
    `Tabrakan: ${player.crashes}`,
  ];
  stats.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 292 + i * 32));
  const buttons = buttonsFor(PHASE.OVER);
  drawButton(ctx, buttons.restart, true);
  drawButton(ctx, buttons.menu, false);
}

// ---- the frame ----------------------------------------------------------

export function draw(ctx, world) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBoard(ctx);
  // The cars furthest along the race draw last, so the leader never
  // hides behind a car it just passed.
  const ordered = [...world.cars].sort((a, b) => a.progress - b.progress);
  for (const car of ordered) drawCar(ctx, car);
  drawParticles(ctx, world);

  if (world.phase === PHASE.MENU) {
    drawMenu(ctx, world);
    return;
  }
  drawHud(ctx, world);
  if (world.phase === PHASE.COUNTDOWN) drawCountdown(ctx, world);
  if (world.phase === PHASE.PAUSED) drawPaused(ctx);
  if (world.phase === PHASE.OVER) drawOver(ctx, world);

  // The small pause and mute buttons, top right, during the race.
  if (world.phase === PHASE.RACE || world.phase === PHASE.COUNTDOWN) {
    const buttons = buttonsFor(PHASE.RACE);
    for (const b of Object.values(buttons)) {
      ctx.fillStyle = PALETTE.hudBg;
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    }
  }
}

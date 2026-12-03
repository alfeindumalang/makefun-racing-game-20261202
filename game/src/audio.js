// Every sound the game makes, synthesised with one WebAudio oscillator
// each, so the game ships no audio files and makes no network request.
// One flag mutes everything; the audio context is created lazily on the
// first user gesture, which is also what browsers require.

let ctx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureCtx() {
  if (ctx !== null) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// Unlock audio on a gesture (click or key press) so later beeps play.
export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

// One short tone: a frequency that slides to another over `seconds`.
function tone(fromHz, toHz, seconds, type, gain) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  try {
    const now = c.currentTime;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), now + seconds);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(amp);
    amp.connect(c.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  } catch {
    // Sound is garnish: a failure here must never break the race.
  }
}

export const sfx = {
  click() {
    tone(660, 660, 0.07, 'square', 0.05);
  },
  count() {
    tone(440, 440, 0.14, 'square', 0.09);
  },
  go() {
    tone(660, 990, 0.3, 'square', 0.1);
  },
  scrape() {
    tone(180, 90, 0.16, 'sawtooth', 0.07);
  },
  bump() {
    tone(120, 60, 0.12, 'triangle', 0.12);
  },
  lap() {
    tone(523, 523, 0.1, 'square', 0.08);
    setTimeout(() => tone(784, 784, 0.16, 'square', 0.08), 110);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => tone(f, f, 0.22, 'square', 0.09), i * 140),
    );
  },
  lose() {
    [392, 330, 262].forEach((f, i) =>
      setTimeout(() => tone(f, f * 0.94, 0.24, 'triangle', 0.08), i * 180),
    );
  },
};

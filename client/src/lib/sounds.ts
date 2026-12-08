const MUTE_KEY = 'salad-bowl-muted';

let audioCtx: AudioContext | null = null;
let muted = localStorage.getItem(MUTE_KEY) === 'true';

function getCtx(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  // Not just 'suspended': iPhones also report 'interrupted' after the phone locks or a call
  if (audioCtx.state !== 'running') {
    void audioCtx.resume();
  }
  return audioCtx;
}

// Browsers, iPhones especially, only let a page start its audio during a tap. Most sounds here are
// set off by the game rather than a tap (a guesser never taps during a turn), so a guesser's phone
// would stay silent all game. Instead, start the audio on the player's first tap anywhere, and
// again after the phone was locked, since iPhones pause a page's audio then
const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown'] as const;

function unlockAudio(): void {
  const ctx = getCtx();
  // Playing a silent sound inside the tap is what unlocks audio on older iPhones
  const silence = ctx.createBufferSource();
  silence.buffer = ctx.createBuffer(1, 1, 22050);
  silence.connect(ctx.destination);
  silence.start(0);
  void ctx.resume().then(() => {
    if (ctx.state === 'running') listenForUnlockTap(false);
  });
}

function listenForUnlockTap(on: boolean): void {
  for (const type of UNLOCK_EVENTS) {
    if (on) window.addEventListener(type, unlockAudio, { capture: true, passive: true });
    else window.removeEventListener(type, unlockAudio, { capture: true });
  }
}

listenForUnlockTap(true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && audioCtx && audioCtx.state !== 'running') {
    listenForUnlockTap(true);
  }
});

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType = 'sine',
  gain = 0.15,
  delay = 0
): void {
  if (muted) return;
  const ctx = getCtx();
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  vol.gain.value = gain;
  vol.gain.setTargetAtTime(0, ctx.currentTime + delay + duration * 0.7, duration * 0.15);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration);
}

// A second of white noise, made once and reused: filtered, it becomes chops, claps, whooshes
// and drum hits
let noiseBuffer: AudioBuffer | null = null;

function getNoise(ctx: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

interface NoiseOptions {
  duration: number;
  gain: number;
  delay?: number;
  filter?: BiquadFilterType;
  frequency: number;
  // Glide the filter to this frequency over the sound (a whoosh)
  sweepTo?: number;
  q?: number;
  // Seconds to fade in; short for hits, long for a whoosh
  attack?: number;
}

function playNoise({
  duration,
  gain,
  delay = 0,
  filter = 'bandpass',
  frequency,
  sweepTo,
  q = 1,
  attack = 0.003,
}: NoiseOptions): void {
  if (muted) return;
  const ctx = getCtx();
  const start = ctx.currentTime + delay;
  const source = ctx.createBufferSource();
  source.buffer = getNoise(ctx);
  const shape = ctx.createBiquadFilter();
  shape.type = filter;
  shape.Q.value = q;
  shape.frequency.setValueAtTime(frequency, start);
  if (sweepTo) shape.frequency.exponentialRampToValueAtTime(sweepTo, start + duration);
  const vol = ctx.createGain();
  vol.gain.setValueAtTime(0.0001, start);
  vol.gain.exponentialRampToValueAtTime(gain, start + attack);
  vol.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(shape);
  shape.connect(vol);
  vol.connect(ctx.destination);
  // Start somewhere random in the noise so repeated hits don't sound identical
  source.start(start, Math.random() * 0.5);
  source.stop(start + duration + 0.02);
}

// A tone whose pitch drops (or rises) as it plays, like a drum or a knife hitting the board
function playSweep(from: number, to: number, duration: number, gain: number, delay = 0, type: OscillatorType = 'sine'): void {
  if (muted) return;
  const ctx = getCtx();
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  vol.gain.setValueAtTime(gain, start);
  vol.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const sounds = {
  // A knife chopping through a vegetable onto the board, then a bright little "ding"
  correct() {
    playNoise({ duration: 0.06, gain: 0.32, filter: 'bandpass', frequency: 2600, q: 0.9 });
    playSweep(190, 70, 0.09, 0.35);
    playTone(1047, 0.09, 'sine', 0.07, 0.07);
    playTone(1568, 0.14, 'sine', 0.07, 0.13);
  },

  // A soft whoosh as the slip is tossed aside
  skip() {
    playNoise({ duration: 0.34, gain: 0.8, filter: 'bandpass', frequency: 1800, sweepTo: 320, q: 0.8, attack: 0.1 });
  },

  // A soft, low tick-tock for 10 seconds to 6: felt more than heard
  tick(high: boolean) {
    playTone(high ? 660 : 520, 0.05, 'sine', 0.018);
  },

  // The last 5 seconds: louder, more urgent beeps
  timerBeep() {
    playTone(880, 0.08, 'square', 0.1);
  },

  roundEnd() {
    playTone(523, 0.15, 'sine', 0.1);
    playTone(659, 0.15, 'sine', 0.1, 0.12);
    playTone(784, 0.15, 'sine', 0.1, 0.24);
    playTone(1047, 0.3, 'sine', 0.12, 0.36);
  },

  turnStart() {
    playTone(660, 0.12, 'sine', 0.08);
    playTone(880, 0.15, 'sine', 0.08, 0.1);
  },

  // The clue giver got every word they could this turn (only their skipped ones are left):
  // a happy little rising run, nothing like the time's-up buzzer
  bowlCleared() {
    playTone(659, 0.1, 'sine', 0.1);
    playTone(784, 0.1, 'sine', 0.1, 0.09);
    playTone(988, 0.18, 'sine', 0.1, 0.18);
  },

  timesUp() {
    playTone(600, 0.15, 'square', 0.1);
    playTone(450, 0.15, 'square', 0.1, 0.12);
    playTone(300, 0.25, 'square', 0.08, 0.24);
  },

  // Drum roll, cymbal and fanfare, then applause: about 3 seconds
  gameOver() {
    const rollHits = 24;
    for (let i = 0; i < rollHits; i++) {
      const loudness = 0.04 + 0.14 * (i / rollHits);
      playNoise({ delay: i * 0.045, duration: 0.07, gain: loudness, filter: 'bandpass', frequency: 1700, q: 0.7 });
    }
    const hit = rollHits * 0.045;
    // Bass drum and cymbal crash on the downbeat
    playSweep(120, 45, 0.35, 0.45, hit);
    playNoise({ delay: hit, duration: 1.4, gain: 0.16, filter: 'highpass', frequency: 5000 });
    // Fanfare: a quick pickup, then a big C major chord
    playTone(392, 0.12, 'triangle', 0.1, hit);
    playTone(523, 0.12, 'triangle', 0.1, hit + 0.12);
    for (const note of [523, 659, 784, 1047]) {
      playTone(note, 1.0, 'triangle', 0.07, hit + 0.26);
    }
    // Applause: lots of short claps at random moments, thinning out at the end
    for (let i = 0; i < 90; i++) {
      const at = hit + 0.3 + Math.pow(Math.random(), 1.6) * 2;
      playNoise({
        delay: at,
        duration: 0.03,
        gain: 0.03 + Math.random() * 0.06,
        filter: 'bandpass',
        frequency: 900 + Math.random() * 1500,
        q: 1.5,
      });
    }
  },
};

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem(MUTE_KEY, String(value));
}

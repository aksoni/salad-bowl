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

export const sounds = {
  correct() {
    playTone(523, 0.1, 'sine', 0.12);
    playTone(659, 0.1, 'sine', 0.12, 0.08);
    playTone(784, 0.15, 'sine', 0.12, 0.16);
  },

  skip() {
    playTone(200, 0.2, 'sawtooth', 0.08);
    playTone(160, 0.2, 'sawtooth', 0.06, 0.1);
  },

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

  timesUp() {
    playTone(600, 0.15, 'square', 0.1);
    playTone(450, 0.15, 'square', 0.1, 0.12);
    playTone(300, 0.25, 'square', 0.08, 0.24);
  },
};

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem(MUTE_KEY, String(value));
}

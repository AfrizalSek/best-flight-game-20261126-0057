// Synthesised sound, no audio files: a WebAudio engine hum whose pitch
// follows the throttle, a chime for rings, a thud for crashes and a soft
// wind bed. Created on the first user gesture; silent until then.

let context = null;
let engineOsc = null;
let engineGain = null;
let windGain = null;
let muted = false;

function ensureContext() {
  if (context) return context;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  context = new AudioContext();
  engineOsc = context.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 52;
  const engineFilter = context.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 320;
  engineGain = context.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(context.destination);
  engineOsc.start();

  const noiseLength = context.sampleRate * 2;
  const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
  const wind = context.createBufferSource();
  wind.buffer = noiseBuffer;
  wind.loop = true;
  const windFilter = context.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 480;
  windGain = context.createGain();
  windGain.gain.value = 0;
  wind.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(context.destination);
  wind.start();
  return context;
}

/** Unlock audio from a user gesture; safe to call on every gesture. */
export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

/** Update the engine hum and wind from the plane's speed and throttle. */
export function updateEngine(speed, throttle, flying) {
  if (!context || muted) return;
  const now = context.currentTime;
  engineOsc.frequency.setTargetAtTime(46 + throttle * 58 + speed * 0.22, now, 0.12);
  engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.035 : 0, now, 0.2);
  windGain.gain.setTargetAtTime(flying ? 0.012 + (speed / 132) * 0.03 : 0, now, 0.25);
}

function tone(frequency, duration, type, volume, when = 0) {
  if (!context || muted) return;
  const now = context.currentTime + when;
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

/** Two-note chime when a ring is threaded. */
export function playRing() {
  ensureContext();
  tone(880, 0.16, 'sine', 0.16);
  tone(1318, 0.28, 'sine', 0.14, 0.09);
}

/** Low thud when the flight ends badly. */
export function playCrash() {
  ensureContext();
  tone(70, 0.5, 'triangle', 0.3);
  tone(48, 0.7, 'sine', 0.28, 0.05);
}

/** Bright arpeggio when a sortie is completed. */
export function playLand() {
  ensureContext();
  tone(523, 0.18, 'sine', 0.15);
  tone(659, 0.18, 'sine', 0.15, 0.12);
  tone(784, 0.34, 'sine', 0.16, 0.24);
}

/** Short warning blip for low fuel. */
export function playWarning() {
  ensureContext();
  tone(440, 0.12, 'square', 0.05);
}

/** Toggle mute; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (context) {
    if (muted) {
      engineGain.gain.value = 0;
      windGain.gain.value = 0;
    }
  }
  return muted;
}

export function isMuted() {
  return muted;
}

import fs from 'node:fs';
import { createRng, pickOne, randFloat } from './seedService.js';

const SAMPLE_RATE = 22050; // Fast to synthesize & crisp for AAC trailer audio

/**
 * Musical chord progressions (Hz) mapped by mood/palette so every trailer
 * has a genuinely cinematic, rhythmic, tonal score matching its look.
 */
const SCORE_STYLES = [
  {
    id: 'epic-minor',
    label: 'Epic Orchestral Brass',
    bpm: 96,
    chords: [
      [110.0, 130.81, 164.81, 220.0], // Am
      [87.31, 110.0, 130.81, 174.61], // F
      [98.0, 123.47, 146.83, 196.0],  // G
      [82.41, 123.47, 164.81, 207.65], // E
    ],
    braamFreq: 55.0,
    brightness: 0.72,
    drumIntensity: 0.9,
  },
  {
    id: 'cyber-pulse',
    label: 'Analog Synth Pulse',
    bpm: 118,
    chords: [
      [73.42, 110.0, 146.83, 174.61], // Dm
      [92.5, 116.54, 146.83, 185.0],  // Bbmaj7 feel
      [65.41, 98.0, 130.81, 155.56],  // Cm
      [82.41, 110.0, 130.81, 164.81], // Am
    ],
    braamFreq: 49.0,
    brightness: 0.9,
    drumIntensity: 0.85,
  },
  {
    id: 'noir-tension',
    label: 'Noir Tension Drone',
    bpm: 78,
    chords: [
      [65.41, 77.78, 98.0, 155.56],   // Cm
      [61.74, 73.42, 92.5, 146.83],   // Bdim
      [58.27, 87.31, 116.54, 138.59], // Bbm
      [55.0, 82.41, 110.0, 130.81],   // Am
    ],
    braamFreq: 43.65,
    brightness: 0.45,
    drumIntensity: 0.65,
  },
  {
    id: 'solar-horizon',
    label: 'Warm Cinematic Strings',
    bpm: 88,
    chords: [
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
      [110.0, 130.81, 164.81, 196.0],  // Am7
      [87.31, 110.0, 130.81, 164.81],  // Fmaj7
      [98.0, 123.47, 146.83, 196.0],   // G
    ],
    braamFreq: 65.41,
    brightness: 0.65,
    drumIntensity: 0.58,
  },
  {
    id: 'deep-thriller',
    label: 'Sub-Bass Thriller Score',
    bpm: 108,
    chords: [
      [73.42, 87.31, 110.0, 146.83],  // Dm
      [69.3, 87.31, 103.83, 138.59],  // C#dim-ish
      [65.41, 98.0, 130.81, 155.56],  // Cm
      [61.74, 92.5, 123.47, 146.83],  // Bm
    ],
    braamFreq: 46.25,
    brightness: 0.6,
    drumIntensity: 0.95,
  },
  {
    id: 'cosmic-ambient',
    label: 'Cosmic Atmos Pad',
    bpm: 72,
    chords: [
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 261.63], // Bbmaj7
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
      [110.0, 164.81, 196.0, 246.94],  // Am9
    ],
    braamFreq: 58.27,
    brightness: 0.78,
    drumIntensity: 0.45,
  },
];

export function selectAudioSpec(rng) {
  const style = pickOne(rng, SCORE_STYLES);
  return {
    styleId: style.id,
    label: style.label,
    bpm: style.bpm + Math.round(randFloat(rng, -6, 6)),
    detune: randFloat(rng, 0.0025, 0.006),
    braamMul: pickOne(rng, [1.0, 1.122, 0.891, 1.26]),
    pulseRate: pickOne(rng, [1, 2, 4]),
  };
}

/**
 * Writes a stereo 16-bit PCM WAV file deterministically containing:
 * - Harmonic cinematic pad chords
 * - Rhythmic sub-bass pulse
 * - Taiko / trailer percussion hits
 * - Iconic brass BRAAAM stab on the title drop
 * - Tension risers & impact booms synced to video transition timestamps
 */
export function synthesizeTrailerAudio(outputPath, audioSpec, durationSec, transitionTimes = [], seedKey = 'audio') {
  const style = SCORE_STYLES.find((s) => s.id === audioSpec.styleId) || SCORE_STYLES[0];
  const rng = createRng('audio-pcm', seedKey);
  const numSamples = Math.floor(SAMPLE_RATE * durationSec);
  const left = new Float32Array(numSamples);
  const right = new Float32Array(numSamples);

  const beatDur = 60 / Math.max(60, audioSpec.bpm || style.bpm);
  const chordDur = durationSec / style.chords.length;
  const twoPi = Math.PI * 2;
  const braamBase = style.braamFreq * (audioSpec.braamMul || 1);

  // Subtle deterministic white-noise table for percussion & whooshes
  const noiseBuf = new Float32Array(SAMPLE_RATE * 2);
  for (let i = 0; i < noiseBuf.length; i++) {
    noiseBuf[i] = rng() * 2 - 1;
  }

  let lpStateL = 0;
  let lpStateR = 0;
  const titleDropTime = transitionTimes[transitionTimes.length - 1] ?? durationSec * 0.66;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;

    // 1. Pad chord synthesis with stereo detune + warm envelope
    const chordIdx = Math.min(style.chords.length - 1, Math.floor(t / chordDur));
    const localT = t - chordIdx * chordDur;
    const chordEnv = Math.min(1, localT / 0.35) * Math.min(1, (chordDur - localT + 0.15) / 0.4);
    const chord = style.chords[chordIdx];

    let padL = 0;
    let padR = 0;
    for (let v = 0; v < chord.length; v++) {
      const f = chord[v];
      const d = 1 + (audioSpec.detune || 0.004) * (v % 2 === 0 ? 1 : -1);
      // Soft saw-triangle hybrid for warm orchestral feel
      const sL = Math.sin(twoPi * f * t) * 0.65 + Math.sin(twoPi * f * 2 * t) * 0.2 * style.brightness;
      const sR = Math.sin(twoPi * f * d * t) * 0.65 + Math.sin(twoPi * f * d * 2 * t) * 0.2 * style.brightness;
      padL += sL;
      padR += sR;
    }
    padL = (padL / chord.length) * chordEnv * 0.32;
    padR = (padR / chord.length) * chordEnv * 0.32;

    // 2. Rhythmic trailer bass pulse
    const pulseStep = (t % (beatDur / (audioSpec.pulseRate === 4 ? 2 : 1))) / (beatDur / (audioSpec.pulseRate === 4 ? 2 : 1));
    const pulseEnv = Math.exp(-pulseStep * 4.5);
    const pulseFreq = chord[0] * 0.5;
    const bassPulse = Math.sin(twoPi * pulseFreq * t) * pulseEnv * 0.22 * (0.4 + 0.6 * (t / durationSec));

    // 3. Trailer taiko / kick drum on beats
    const beatPhase = (t % beatDur) / beatDur;
    const beatIndex = Math.floor(t / beatDur);
    let drum = 0;
    if (beatIndex % 2 === 0 || t > durationSec * 0.48) {
      const kickTime = beatPhase * beatDur;
      if (kickTime < 0.35) {
        const pitch = 95 * Math.exp(-kickTime * 16) + 34;
        const env = Math.exp(-kickTime * 9.5);
        const body = Math.sin(twoPi * pitch * kickTime) * env;
        const crack = noiseBuf[i % noiseBuf.length] * Math.exp(-kickTime * 45) * 0.28;
        drum = (body * 0.85 + crack) * style.drumIntensity * 0.34;
      }
    }

    // 4. Transition whoosh + boom impacts synced with video xfade points
    let sfxL = 0;
    let sfxR = 0;
    for (let ti = 0; ti < transitionTimes.length; ti++) {
      const tt = transitionTimes[ti];
      const dt = t - tt;
      // Rising whoosh right before cut
      if (dt > -0.65 && dt < 0.05) {
        const p = (dt + 0.65) / 0.7;
        const n = noiseBuf[(i + ti * 4001) % noiseBuf.length];
        const sweep = Math.sin(twoPi * (120 + p * 680) * t) * 0.25;
        const env = Math.pow(p, 2.2) * 0.26;
        sfxL += (n * 0.7 + sweep) * env * (0.6 + 0.4 * p);
        sfxR += (n * 0.7 - sweep * 0.5) * env * (0.9 - 0.3 * p);
      }
      // Sub-boom right after cut
      if (dt >= 0 && dt < 1.1) {
        const boomFreq = 85 * Math.exp(-dt * 4.5) + 28;
        const boomEnv = Math.exp(-dt * 3.1) * 0.48;
        const boom = Math.sin(twoPi * boomFreq * dt) * boomEnv;
        const thump = noiseBuf[(i + ti * 919) % noiseBuf.length] * Math.exp(-dt * 18) * 0.22;
        sfxL += boom + thump;
        sfxR += boom + thump * 0.85;
      }
    }

    // 5. Iconic cinematic "BRAAAM" brass drop right on final title reveal
    let braam = 0;
    const bt = t - (titleDropTime + 0.05);
    if (bt >= 0 && bt < 2.2) {
      const bEnv = Math.min(1, bt / 0.08) * Math.exp(-bt * 1.15);
      // Stacked brassy saw harmonics with slight detune
      let stack = 0;
      for (let h = 1; h <= 6; h++) {
        stack += Math.sin(twoPi * braamBase * h * bt + (h * 0.2)) / (h * 0.82);
        stack += Math.sin(twoPi * braamBase * 1.006 * h * bt) / (h * 1.05);
      }
      braam = Math.tanh(stack * 0.55) * bEnv * 0.42;
    }

    // Master mix + gentle 1-pole lowpass warmth
    let mixL = padL + bassPulse + drum + sfxL + braam;
    let mixR = padR + bassPulse + drum + sfxR + braam * 0.96;

    const cutoff = 0.26 + 0.2 * style.brightness;
    lpStateL += cutoff * (mixL - lpStateL);
    lpStateR += cutoff * (mixR - lpStateR);

    // Master fade in / fade out
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = Math.min(1, (durationSec - t) / 0.65);
    const master = fadeIn * Math.max(0, fadeOut) * 0.88;

    left[i] = Math.tanh(lpStateL * master * 1.35);
    right[i] = Math.tanh(lpStateR * master * 1.35);
  }

  writeStereoWav(outputPath, left, right, SAMPLE_RATE);
  return outputPath;
}

function writeStereoWav(filePath, left, right, sampleRate) {
  const numSamples = left.length;
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = numSamples * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20);  // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    const sR = Math.max(-1, Math.min(1, right[i]));
    buffer.writeInt16LE(Math.round(sL * 32767), offset);
    buffer.writeInt16LE(Math.round(sR * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, buffer);
}

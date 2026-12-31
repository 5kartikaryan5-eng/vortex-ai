/**
 * Flagship zero-latency Web Audio API tactile UI sound engine.
 * Pure procedural synthesis — zero external MP3 files, natural pitch micro-variation,
 * and strict respect for the global Sound Mute/Unmute toggle across the entire app.
 */

export type UiSoundKind = 'tap' | 'primary' | 'success';

export const UI_SOUNDS_MUTED_STORAGE_KEY = 'vortex_ui_sounds_muted_v1';

export const TAP_SOUND_CONFIG = {
  waveform: 'triangle' as OscillatorType,
  secondaryWaveform: 'sine' as OscillatorType,
  startFreqHz: 220,
  endFreqHz: 65,
  durationSec: 0.045,
  clickFilterCutoffHz: 1200,
  clickDurationSec: 0.015,
  peakGain: 0.14,
  pitchVariationRatio: 0.03,
};

export const PRIMARY_CHIME_CONFIG = {
  waveform: 'sine' as OscillatorType,
  firstFreqHz: 523.25, // C5
  secondFreqHz: 783.99, // G5
  secondDelaySec: 0.055,
  firstDurationSec: 0.09,
  secondDurationSec: 0.09,
  peakGain: 0.11,
};

export const SUCCESS_CHIME_CONFIG = {
  waveform: 'sine' as OscillatorType,
  notesHz: [659.25, 783.99, 987.77] as readonly number[], // E5 -> G5 -> B5
  stepDelaySec: 0.065,
  noteDurationSec: 0.24,
  peakGain: 0.115,
};

export interface SoundTargetDescriptor {
  dataSound?: string | null;
  testId?: string | null;
  ariaLabel?: string | null;
  textContent?: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadUiSoundsMuted(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(UI_SOUNDS_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveUiSoundsMuted(
  muted: boolean,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(UI_SOUNDS_MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Classifies an interactive button/tab into:
 * - 'tap': soft tactile glass-pop for all standard buttons & tabs
 * - 'primary': uplifting C5 -> G5 harmonic swell for Send / Generate / Build / Live
 * - 'success': crystal-clear E5 -> G5 -> B5 glass chime for Published / Completed
 */
export function classifyUiSoundKind(target: SoundTargetDescriptor): UiSoundKind {
  const explicit = target.dataSound?.trim().toLowerCase();
  if (explicit === 'success') return 'success';
  if (explicit === 'primary') return 'primary';
  if (explicit === 'tap') return 'tap';

  const testId = (target.testId || '').toLowerCase();
  const label = (target.ariaLabel || '').toLowerCase();
  const text = (target.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();

  if (
    testId === 'vortex-live-button' ||
    testId === 'pomodoro-start-button' ||
    testId === 'app-builder-send-btn' ||
    testId === 'app-enhance-prompt-btn' ||
    testId === 'app-autofix-btn' ||
    label === 'send message' ||
    label === 'vortex live conversation' ||
    label.includes('start focus') ||
    label === 'build app' ||
    text === 'send' ||
    text === 'build' ||
    text === 'update' ||
    text === 'generate' ||
    text === 'start focus'
  ) {
    return 'primary';
  }

  return 'tap';
}

let sharedAudioCtx: AudioContext | null = null;
let cachedClickBuffer: AudioBuffer | null = null;
let runtimeMuted = false;

export function setUiSoundsMutedRuntime(muted: boolean): void {
  runtimeMuted = Boolean(muted);
}

export function isUiSoundsMutedRuntime(): boolean {
  return runtimeMuted;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx) return sharedAudioCtx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getOrCreateMicroClickBuffer(ctx: AudioContext): AudioBuffer | null {
  if (cachedClickBuffer && cachedClickBuffer.sampleRate === ctx.sampleRate) {
    return cachedClickBuffer;
  }
  try {
    const length = Math.max(64, Math.floor(ctx.sampleRate * TAP_SOUND_CONFIG.clickDurationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // Smoothly tapered warm transient impulse for organic glass/wood feel
      const progress = i / length;
      const env = Math.pow(1 - progress, 2.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    cachedClickBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
}

/**
 * Safely creates and resumes the shared AudioContext on the very first user gesture
 * so subsequent button taps play with zero latency and zero autoplay warnings.
 */
export function unlockUiAudioContext(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  getOrCreateMicroClickBuffer(ctx);
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Ignore autoplay resume rejections silently
    });
  }
}

export function computePitchMultiplier(
  randomUnit = Math.random(),
  variationRatio = TAP_SOUND_CONFIG.pitchVariationRatio,
): number {
  const clamped = Math.max(0, Math.min(1, randomUnit));
  return 1 + (clamped * 2 - 1) * variationRatio;
}

/**
 * Soft tactile wooden/glass pop:
 * - Sine + triangle pitch drop (220Hz -> 65Hz over 45ms, smooth exponential decay)
 * - Soft low-pass filtered micro-click (1200Hz cutoff, 15ms duration)
 * - Slight ±3% pitch variation per consecutive tap
 */
function scheduleTapSound(ctx: AudioContext, now: number): void {
  const pitchFactor = computePitchMultiplier();
  const startFreq = TAP_SOUND_CONFIG.startFreqHz * pitchFactor;
  const endFreq = TAP_SOUND_CONFIG.endFreqHz * pitchFactor;
  const dur = TAP_SOUND_CONFIG.durationSec;
  const masterPeak = TAP_SOUND_CONFIG.peakGain;

  // Body layer 1: Warm sine low-end pop
  const sineOsc = ctx.createOscillator();
  const sineGain = ctx.createGain();
  sineOsc.type = TAP_SOUND_CONFIG.secondaryWaveform;
  sineOsc.frequency.setValueAtTime(startFreq, now);
  sineOsc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

  sineGain.gain.setValueAtTime(0.0001, now);
  sineGain.gain.linearRampToValueAtTime(masterPeak * 0.72, now + 0.003);
  sineGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  sineOsc.connect(sineGain);
  sineGain.connect(ctx.destination);
  sineOsc.start(now);
  sineOsc.stop(now + dur + 0.008);

  // Body layer 2: Subtle triangle harmonic warmth
  const triOsc = ctx.createOscillator();
  const triGain = ctx.createGain();
  triOsc.type = TAP_SOUND_CONFIG.waveform;
  triOsc.frequency.setValueAtTime(startFreq * 1.02, now);
  triOsc.frequency.exponentialRampToValueAtTime(endFreq, now + dur * 0.9);

  triGain.gain.setValueAtTime(0.0001, now);
  triGain.gain.linearRampToValueAtTime(masterPeak * 0.28, now + 0.0025);
  triGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.9);

  triOsc.connect(triGain);
  triGain.connect(ctx.destination);
  triOsc.start(now);
  triOsc.stop(now + dur + 0.006);

  // Layer 3: Soft warm low-pass filtered micro-click (1200Hz cutoff, 15ms)
  const clickBuf = getOrCreateMicroClickBuffer(ctx);
  if (clickBuf) {
    const noise = ctx.createBufferSource();
    noise.buffer = clickBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(TAP_SOUND_CONFIG.clickFilterCutoffHz, now);
    filter.Q.setValueAtTime(0.8, now);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(masterPeak * 0.42, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + TAP_SOUND_CONFIG.clickDurationSec);

    noise.connect(filter);
    filter.connect(clickGain);
    clickGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + TAP_SOUND_CONFIG.clickDurationSec + 0.004);
  }
}

/**
 * Clean, uplifting two-note soft harmonic swell (C5 -> G5, 90ms fade-out, warm sine).
 */
function schedulePrimaryChime(ctx: AudioContext, now: number): void {
  const playTone = (freq: number, startOffset: number, duration: number, peak: number) => {
    const start = now + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = PRIMARY_CHIME_CONFIG.waveform;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.015);
  };

  playTone(
    PRIMARY_CHIME_CONFIG.firstFreqHz,
    0,
    PRIMARY_CHIME_CONFIG.firstDurationSec,
    PRIMARY_CHIME_CONFIG.peakGain * 0.85,
  );
  playTone(
    PRIMARY_CHIME_CONFIG.secondFreqHz,
    PRIMARY_CHIME_CONFIG.secondDelaySec,
    PRIMARY_CHIME_CONFIG.secondDurationSec,
    PRIMARY_CHIME_CONFIG.peakGain,
  );
}

/**
 * Gentle, crystal-clear 3-note ascending glass chime (E5 -> G5 -> B5)
 * for Publish, Build Complete, and Success moments.
 */
function scheduleSuccessChime(ctx: AudioContext, now: number): void {
  SUCCESS_CHIME_CONFIG.notesHz.forEach((freq, idx) => {
    const start = now + idx * SUCCESS_CHIME_CONFIG.stepDelaySec;
    const dur = SUCCESS_CHIME_CONFIG.noteDurationSec + idx * 0.04;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = SUCCESS_CHIME_CONFIG.waveform;
    osc.frequency.setValueAtTime(freq, start);

    const peak = SUCCESS_CHIME_CONFIG.peakGain * (idx === 2 ? 1 : 0.78);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + dur + 0.015);
  });
}

/**
 * Plays a crisp, tactile UI sound immediately via the shared Web Audio API context.
 */
export function playUiSound(
  kind: UiSoundKind = 'tap',
  options: { ignoreMute?: boolean } = {},
): void {
  if (runtimeMuted && !options.ignoreMute) return;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      const now = ctx.currentTime;
      if (kind === 'success') {
        scheduleSuccessChime(ctx, now);
      } else if (kind === 'primary') {
        schedulePrimaryChime(ctx, now);
      } else {
        scheduleTapSound(ctx, now);
      }
    } catch {
      // Ignore synthesis edge cases silently
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(trigger)
      .catch(() => {
        // Ignore blocked autoplay gracefully
      });
  } else {
    trigger();
  }
}
